import { VERSION } from './version';
import { promises as fs, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import{worldDisplayName}from'./world-summary';
import { createHash, randomUUID } from 'node:crypto';
import type { Profile, Preferences, Workspace, Note, ContentKind, Entry, RequestMap, LaunchSettings } from '../src/shared/contracts';
import {defaultPlayerIdentity,playerName as validPlayerName} from '../src/shared/player-identity';
import {defaultWindowPolicy,windowPolicyPreferences} from '../src/shared/window-policy';
import {defaultLauncherLifecycle,launcherLifecyclePreferences} from '../src/shared/launcher-lifecycle';
import {notificationPolicy,validateNotificationPolicy} from '../src/shared/notifications';
import {artworkChoice} from '../src/shared/artwork';
import {localePreference,scalePreference,launcherLocales,launcherScales} from '../src/shared/locale';
import {readLocalContentIcon} from './content/local-icons';
import {collapseContentCopies,contentArchive,contentDigest,localModIds} from './content/inventory';
import {importWorlds} from './world-import';
import {importProfileArchive,type ProfileArchiveSummary} from './profile-archives';
import {legacyLaunchSettings} from './legacy-launch-settings';
import {safeDirectory} from './game/files';
import {directoriesOverlap,directoryInside} from './directory-copy';
import {copyNewProfileSettings} from './profile-settings-copy';
import {playstyleId,type PlaystyleCreateInput,type PlaystyleMembership} from '../src/shared/playstyles';
import {recipeFor} from '../src/shared/playstyle-recipes';
import {DEFAULT_PROFILE_GROUP,assignProfileGroup,assertProfileGroupRevision,findProfileGroup,newProfileGroup,profileGroupCatalog,reconcileProfileGroups,uniqueProfileGroupName,type GroupedWorkspace} from './profile-groups';

const kinds = new Set<ContentKind>(['mods','resourcepacks','shaderpacks','saves','schematics','config','screenshots']);
const sharedFolders=['saves','resourcepacks','shaderpacks','screenshots','schematics','server-resource-packs'];
const safeName = (name: string) => typeof name === 'string' && name.length > 0 && name.length < 240 && path.basename(name) === name && !/[\\/:\x00-\x1f]/.test(name) && name !== '.' && name !== '..';
function profilePathSegment(value: string, fallback: string) {
  const segment = value.trim().replace(/[^a-zA-Z0-9._+-]/g, '_').slice(0, 80).replace(/\.+$/, '') || fallback;
  return /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment) ? 'mc-' + segment : segment;
}
export class Repository {
  private state!: GroupedWorkspace;
  private serial: Promise<unknown> = Promise.resolve();
  private watchers = new Map<string, FSWatcher>();
  private notifyTimer?: NodeJS.Timeout;
  readonly media = new Map<string, string>();
  constructor(readonly directory: string, readonly local: string, readonly roaming: string, private changed: () => void) {}
  private file(name: string) { return path.join(this.directory, name); }
  private async json(file: string, fallback: any) {
    try { return JSON.parse(await fs.readFile(file, 'utf8')); }
    catch (error: any) { if (error.code === 'ENOENT') return fallback; throw new Error(`Cannot read ${path.basename(file)}. The original file has been preserved.`); }
  }
  async initialize() {
    await fs.mkdir(this.directory, { recursive: true });
    const preferences: Preferences = { schema: 1, animations: true, reducedMotion: false, density: 'comfortable', startPage: 'home', theme: 'purple', linkedDirectory: path.join(this.roaming, '.minecraft'), useSharedDirectory: true, autoCheckMinecraftUpdates:true, homePlayer:true,homeLife:true,homeGreetings:true,homeVoice:false,homeSkinId:'',homeScene:'dusk',homePose:'float',homeRotation:false,homeProfileId:'',...defaultWindowPolicy,...defaultLauncherLifecycle,notificationPolicy:notificationPolicy(undefined),homeArtwork:null,uiLocale:'en',uiScale:1 };
    const saved = await this.json(this.file('workspace-v1.json'), null);
    if (saved) {
      if (saved.preferences?.schema !== 1 || !Array.isArray(saved.profiles)) throw new Error('Unsupported workspace version. Migration is required before opening it.');
      if(!saved.profileGroups){
        try{await fs.copyFile(this.file('workspace-v1.json'),this.file('workspace-before-profile-groups-v1.json'),1);}
        catch(error:any){if(error.code!=='EEXIST')throw error;}
      }
      const mergedPreferences={ ...preferences, ...saved.preferences, ...windowPolicyPreferences(saved.preferences),...launcherLifecyclePreferences(saved.preferences),notificationPolicy:notificationPolicy(saved.preferences?.notificationPolicy),homeArtwork:artworkChoice(saved.preferences?.homeArtwork)??null,uiLocale:localePreference(saved.preferences?.uiLocale),uiScale:scalePreference(saved.preferences?.uiScale), useSharedDirectory:true };
      mergedPreferences.welcomeTutorial=saved.preferences.welcomeTutorial==='pending'?'pending':'complete';
      const profiles=saved.profiles.map((p:Profile)=>({...p}));
      this.preserveSavedProfileFolders(profiles,mergedPreferences.linkedDirectory);
      this.state = { ...saved, profiles, preferences: mergedPreferences,runtime:{...saved.runtime,version:VERSION,home:this.directory} };
      await this.persist();
      return;
    }
    const root = path.join(this.local, 'RaichiLauncher');
    const rows = await this.json(path.join(root, 'data', 'instances.json'), []);
    const settings = await this.json(path.join(root, 'data', 'settings.json'), {});
    const get = (o: any, key: string) => o[key] ?? o[key[0].toLowerCase()+key.slice(1)];
    const linked = get(settings, 'LinkedMinecraftDataPath');
    if (typeof linked === 'string' && path.isAbsolute(linked)) preferences.linkedDirectory = linked;
    preferences.useSharedDirectory = true;
    if(!Array.isArray(rows)||rows.length>1000)throw new Error('The previous Raichi profile list is invalid or too large. Its source files were preserved.');
    const profiles: Profile[] = await Promise.all(rows.filter((r: any) => !get(r,'IsTrashed')).map(async(r: any) => {
      const own = get(r,'UseOwnGameFolder') || get(r,'IsTemporaryBranch');
      const folder = String(get(r,'FolderName') ?? '').replace(/[^\w-]/g,'');
      const imported=await legacyLaunchSettings(r,settings);
      return { id: String(get(r,'Id')), name: String(get(r,'Name') ?? 'Minecraft Profile'), version: String(get(r,'MinecraftVersion')), loader: String(get(r,'Loader') ?? 'vanilla'), group: String(get(r,'Group') ?? 'Minecraft'), favorite: !!get(r,'IsFavorite'), folderName: folder, shareContent:!own&&preferences.useSharedDirectory,
        ...(own?{privateContent:true,independentSettings:true}:{}),
        gameDirectory: !own && preferences.useSharedDirectory ? preferences.linkedDirectory : path.join(root,'instances',folder), source:'existing', client: !!get(r,'RaichiClientEnabled'), lastPlayed: get(r,'LastPlayedUtc'), playtime: Number(get(r,'PlaytimeMinutes') ?? 0), launch:imported.settings,importNotes:imported.notes };
    }));
    preferences.welcomeTutorial=profiles.length?'complete':'pending';
    this.state = { profiles, preferences, revision: 0, runtime: { version: VERSION, home: this.directory, legacyDetected: profiles.length > 0 } };
    await this.persist();
  }
  private async persist() {
    reconcileProfileGroups(this.state);
    const temporary = this.file(`workspace-${randomUUID()}.tmp`);
    const handle = await fs.open(temporary, 'wx');
    try {
      try {
        await handle.writeFile(JSON.stringify(this.state, null, 2));
        await handle.sync();
      } finally { await handle.close(); }
      await fs.rename(temporary, this.file('workspace-v1.json'));
    } finally { await fs.unlink(temporary).catch(() => {}); }
  }
  private preserveSavedProfileFolders(profiles:Profile[],linkedDirectory:string):void {
    const linked=path.resolve(linkedDirectory).toLowerCase();
    for (const profile of profiles) {
      if (profile.privateContent === true || (profile.shareContent !== true && path.resolve(profile.gameDirectory).toLowerCase() !== linked)) {
        profile.privateContent = true;
        profile.shareContent = false;
        profile.independentSettings ??= true;
      } else if (path.resolve(profile.gameDirectory).toLowerCase() === linked) {
        profile.shareContent = true;
      }
    }
  }
  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    const work = this.serial.then(async () => {
      const before = structuredClone(this.state);
      let result: T;
      try {
        result = await operation();
        this.state.revision++;
        await this.persist();
      } catch (error) {
        this.state = before;
        throw error;
      }
      try { this.changed(); } catch { /* A closed renderer does not roll back saved metadata. */ }
      return result;
    });
    this.serial = work.catch(() => {}); return work;
  }
  snapshot() { return structuredClone(this.state); }
  profileGroups(){return profileGroupCatalog(this.state);}
  async createProfileGroup(name:unknown){
    await this.mutate(async()=>{const label=uniqueProfileGroupName(this.state,name);this.state.profileGroups!.groups.push(newProfileGroup(label));});
    return this.profileGroups();
  }
  async renameProfileGroup(id:unknown,name:unknown){
    await this.mutate(async()=>{const group=findProfileGroup(this.state,id),label=uniqueProfileGroupName(this.state,name,group.id);group.name=label;assignProfileGroup(this.state,this.state.profiles.filter(profile=>this.state.profileGroups!.memberships[profile.id]===group.id),group);});
    return this.profileGroups();
  }
  async deleteProfileGroup(id:unknown){
    await this.mutate(async()=>{const group=findProfileGroup(this.state,id);if(group.id===DEFAULT_PROFILE_GROUP)throw new Error('The default group keeps profiles when another group is removed. It cannot be deleted.');const fallback=findProfileGroup(this.state,DEFAULT_PROFILE_GROUP);assignProfileGroup(this.state,this.state.profiles.filter(profile=>this.state.profileGroups!.memberships[profile.id]===group.id),fallback);this.state.profileGroups!.groups=this.state.profileGroups!.groups.filter(row=>row.id!==group.id);});
    return this.profileGroups();
  }
  async moveProfilesToGroup(profileIds:unknown,groupId:unknown,expectedRevision?:unknown){
    await this.mutate(async()=>{assertProfileGroupRevision(this.state,expectedRevision);const group=findProfileGroup(this.state,groupId);if(!Array.isArray(profileIds)||!profileIds.length||profileIds.length>this.state.profiles.length||profileIds.some(id=>typeof id!=='string')||new Set(profileIds).size!==profileIds.length)throw new Error('Select one or more existing profiles to move.');const profiles=profileIds.map(id=>this.profile(id));assignProfileGroup(this.state,profiles,group);});
    return this.profileGroups();
  }
  async reorderProfileGroups(ids:unknown,expectedRevision?:unknown){
    await this.mutate(async()=>{assertProfileGroupRevision(this.state,expectedRevision);const groups=this.state.profileGroups!.groups;if(!Array.isArray(ids)||ids.length!==groups.length||new Set(ids).size!==ids.length)throw new Error('The profile group order is invalid.');this.state.profileGroups!.groups=ids.map(id=>findProfileGroup(this.state,id));});
    return this.profileGroups();
  }
  profile(id: string) { const row = this.state.profiles.find(p => p.id === id); if (!row) throw new Error('Profile not found.'); return row; }
  privateProfilePath(profile: Pick<Profile, 'id' | 'version' | 'loader'>) {
    const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(profile.id);
    const leaf = uuid ? profile.id.replaceAll('-', '') : createHash('sha256').update(profile.id).digest('hex').slice(0, 32);
    return path.resolve(this.file('profiles'), profilePathSegment(profile.version, 'minecraft'), profilePathSegment(profile.loader, 'vanilla'), leaf);
  }
  async assertPrivateGameDirectoryAvailable(directory:string,exceptId?:string){
    const target=path.resolve(directory);
    const canonical=async(file:string):Promise<string>=>{
      try{return await fs.realpath(file);}
      catch(error:any){if(error?.code!=='ENOENT')throw error;const parent=path.dirname(file);return parent===file?file:path.join(await canonical(parent),path.basename(file));}
    };
    const real=await canonical(target);
    for(const other of [this.state.preferences.linkedDirectory,...this.state.profiles.filter(profile=>profile.id!==exceptId).map(profile=>profile.gameDirectory)]){
      if(directoriesOverlap(target,other)||directoriesOverlap(real,await canonical(path.resolve(other))))throw Error('Choose a game folder that is not used by another instance.');
    }
    if(directoriesOverlap(real,this.directory)&&!directoryInside(this.file('profiles'),real))throw Error('Choose a separate Minecraft folder outside the launcher’s data.');
  }
  assertDuplicationSource(source:Profile){
    const current=this.profile(source.id);
    if(current.gameDirectory!==source.gameDirectory||current.version!==source.version||current.loader!==source.loader||JSON.stringify(current.launch)!==JSON.stringify(source.launch)||current.client!==source.client)throw Error('The source instance changed. Review the copy again.');
  }
  registerSeparatedProfile(source:Profile, directory:string, identity:{dev:bigint;ino:bigint}){
    return this.mutate(async()=>{
      this.assertDuplicationSource(source);
      const profile=this.profile(source.id);
      if(directory!==this.privateProfilePath(profile))throw Error('The profile folder changed before registration.');
      await this.assertPrivateGameDirectoryAvailable(directory,profile.id);
      const actual=await fs.lstat(directory,{bigint:true});
      if(!actual.isDirectory()||actual.isSymbolicLink()||actual.dev!==identity.dev||actual.ino!==identity.ino)throw Error('The separate profile folder changed before registration.');
      Object.assign(profile,{gameDirectory:directory,shareContent:false,privateContent:true,independentSettings:true});
      return profile;
    });
  }
  registerDuplicatedProfile(input:{source:Profile;copyId:string;name:string;copyLaunch:boolean;identity:{dev:bigint;ino:bigint};independentControls?:boolean;playstyleParentId?:string}){
    return this.mutate(async()=>{
      const {source,copyId,name,copyLaunch,identity}=input;
      this.assertDuplicationSource(source);
      const parent=input.playstyleParentId===undefined?undefined:this.playstyleParent(input.playstyleParentId,source);
      if(this.state.profiles.some(row=>row.id===copyId))throw Error('That instance already exists.');
      const gameDirectory=this.privateProfilePath({...source,id:copyId});
      await this.assertPrivateGameDirectoryAvailable(gameDirectory);
      const actual=await fs.lstat(gameDirectory,{bigint:true});
      if(!actual.isDirectory()||actual.isSymbolicLink()||actual.dev!==identity.dev||actual.ino!==identity.ino)throw Error('The new instance folder changed before registration.');
      const baseline={memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:source.launch?.loaderVersion??'',playerName:defaultPlayerIdentity(this.state),jvmArguments:[]};
      const settings=source.launch;
      const launch=copyLaunch&&settings?{...baseline,memoryMb:settings.memoryMb,minMemoryMb:settings.minMemoryMb,width:settings.width,height:settings.height,javaPath:settings.javaPath,playerName:settings.playerName,jvmArguments:[...settings.jvmArguments],fullscreen:settings.fullscreen,garbageCollector:settings.garbageCollector}:baseline;
      const profile:Profile={id:copyId,folderName:copyId.replaceAll('-',''),name,version:source.version,loader:source.loader,group:source.group,favorite:false,client:source.client,source:'new',playtime:0,gameDirectory,shareContent:false,privateContent:true,independentSettings:true,independentControls:input.independentControls??true,launch};
      if(parent){profile.playstyle={parentId:parent.id,category:source.playstyle?.category??'custom'};parent.activePlaystyleId=profile.id;}
      this.state.profiles.push(profile);
      const groupId=this.state.profileGroups?.memberships[source.id]??DEFAULT_PROFILE_GROUP;
      assignProfileGroup(this.state,[profile],findProfileGroup(this.state,groupId));
      return profile;
    });
  }
  private async mountSharedFolders(gameDirectory:string,sharedDirectory:string,replaceFrom?:string){
    await fs.mkdir(gameDirectory,{recursive:true});
    await fs.mkdir(sharedDirectory,{recursive:true});
    for(const name of sharedFolders){
      const source=path.resolve(sharedDirectory,name),target=path.join(gameDirectory,name);
      await fs.mkdir(source,{recursive:true});
      const sourceStat=await fs.lstat(source);if(!sourceStat.isDirectory()||sourceStat.isSymbolicLink())throw new Error(`The shared ${name} folder must be a normal folder.`);
      const targetStat=await fs.lstat(target).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
      if(targetStat){
        if(!targetStat.isSymbolicLink())throw new Error(`The profile already has its own ${name} folder; it was left untouched.`);
        const actual=path.resolve(await fs.realpath(target));
        if(actual.toLowerCase()===source.toLowerCase())continue;
        if(replaceFrom&&actual.toLowerCase()===path.resolve(replaceFrom,name).toLowerCase())await fs.unlink(target);
        else throw new Error(`The profile’s ${name} link points somewhere unexpected; it was left untouched.`);
      }
      await fs.symlink(source,target,process.platform==='win32'?'junction':'dir');
    }
  }
  createAlternate(input:RequestMap['launch:createAlternate']['input']){
    const source=this.profile(input.profileId);
    if(typeof input.shareKeybinds!=='boolean'||!validPlayerName(input.playerName))throw Error('Choose a valid local player name and keybind preference.');
    const playerName=input.playerName.trim();
    const label=` · ${playerName}`;
    const name=source.name.slice(0,80-label.length)+label;
    return this.create({name,version:source.version,loader:source.loader,shared:false,playerName,controls:input.shareKeybinds?'shared':'independent',settings:{profileId:source.id}}, source.launch);
  }
  playstyleParent(id:string,source?:Profile){
    const parent=this.profile(id);
    if(parent.playstyle||source&&(source.version!==parent.version||source.id!==parent.id&&source.playstyle?.parentId!==parent.id||source.playstyle?.recipe?.state==='pending'))throw Error('Choose a setup from this Minecraft profile.');
    return parent;
  }
  createPlaystyle(input:PlaystyleCreateInput){
    const parent=this.playstyleParent(input.parentId);
    if(!playstyleId(input.category)||typeof input.shareKeybinds!=='boolean'||typeof input.useRecipe!=='boolean')throw Error('Choose a valid Playstyle and keybind preference.');
    const loader=input.category==='survival'?'vanilla':parent.loader;
    const recipe=input.useRecipe?recipeFor(input.category,parent.version,loader):undefined;
    if(input.useRecipe&&!recipe)throw Error('This version and loader have no matching preset. You can create a base setup.');
    const membership:PlaystyleMembership={parentId:parent.id,category:input.category,...(recipe?{recipe:{id:recipe.id,revision:recipe.revision,state:'pending'}}:{})};
    return this.create({name:input.name,version:parent.version,loader,shared:false,playerName:input.playerName,controls:input.shareKeybinds?'shared':'independent',settings:{profileId:parent.id}},parent.launch,membership);
  }
  selectPlaystyle(parentId:string,profileId:string){return this.mutate(async()=>{
    const profile=this.profile(profileId),parent=this.playstyleParent(parentId,profile);
    if(profile.playstyle){
      const folder=await fs.lstat(profile.gameDirectory).catch(error=>{if(error.code==='ENOENT')throw Error('The setup folder is missing. Check the drive where it was saved.');throw error;});
      if(!folder.isDirectory()||folder.isSymbolicLink())throw Error('The setup folder must be a normal Minecraft folder.');
      await this.assertPrivateGameDirectoryAvailable(profile.gameDirectory,profile.id);
    }
    if(profile.id===parent.id)delete parent.activePlaystyleId;
    else parent.activePlaystyleId=profile.id;
    return profile;
  });}
  finishPlaystyle(id:string,expected:Profile){return this.mutate(async()=>{
    const profile=this.profile(id),membership=profile.playstyle;
    if(!membership?.recipe||profile.gameDirectory!==expected.gameDirectory||profile.version!==expected.version||profile.loader!==expected.loader||membership.recipe.id!==expected.playstyle?.recipe?.id||membership.recipe.revision!==expected.playstyle?.recipe?.revision)throw Error('The setup changed. Review it again.');
    if(membership.recipe.state==='installed')return profile;
    const parent=this.playstyleParent(membership.parentId);
    if(parent.version!==profile.version)throw Error('The profile version changed. Review it again.');
    membership.recipe.state='installed';
    parent.activePlaystyleId=id;
    return profile;
  });}
  create(input: RequestMap['profiles:create']['input'],runtime?:LaunchSettings,membership?:PlaystyleMembership) {
    const playerName=input?.playerName===undefined?defaultPlayerIdentity(this.state):validPlayerName(input.playerName)??'';
    if (typeof input?.name !== 'string' || !input.name.trim() || input.name.length > 80 || typeof input.version!=='string'||!input.version.trim()||input.version.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(input.version) || !['vanilla','fabric','forge','neoforge','quilt'].includes(input.loader) || typeof input.shared!=='boolean'||typeof playerName!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(playerName)) throw new Error('Choose a valid profile name, local player name, Minecraft version and loader.');
    if(input.controls!==undefined&&!['shared','independent'].includes(input.controls)||input.shared&&(input.inherit!==undefined||input.controls==='independent'))throw Error('Separate controls require a separate profile folder.');
    if(input.inherit!==undefined&&(!input.inherit||typeof input.inherit.profileId!=='string'||!input.inherit.profileId||input.inherit.profileId.length>100||!['controls','settings'].includes(input.inherit.kind)))throw Error('Choose a valid source profile and settings to copy.');
    if(input.settings!==undefined&&input.settings!==false&&(!input.settings||typeof input.settings!=='object'||Array.isArray(input.settings)||input.settings.profileId!==undefined&&(typeof input.settings.profileId!=='string'||!input.settings.profileId||input.settings.profileId.length>100)))throw Error('Choose a valid saved-settings source.');
    if(input.shared&&input.settings&&input.settings.profileId)throw Error('Linked profiles already use the linked Minecraft settings.');
    if(input.inherit&&input.settings!==undefined)throw Error('Choose one settings-copy method.');
    let emptySetupFolder:string|undefined;
    return this.mutate(async () => {
      const source=input.inherit?this.profile(input.inherit.profileId):undefined;
      let savedSettings:Pick<Profile,'gameDirectory'|'version'|'loader'>|undefined;
      if(!input.shared&&!input.inherit&&input.settings!==false&&(input.controls!=='independent'||input.settings)){
        if(input.settings?.profileId)savedSettings=this.profile(input.settings.profileId);
        else{
          const candidates=await Promise.all(this.state.profiles.map(async profile=>{
            const file=path.join(profile.gameDirectory,'options.txt');
            const stat=await fs.lstat(file).catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
            return stat?.isFile()&&!stat.isSymbolicLink()?{profile,modified:stat.mtimeMs}:undefined;
          }));
          savedSettings=candidates.filter((row):row is NonNullable<typeof row>=>Boolean(row)).sort((a,b)=>b.modified-a.modified)[0]?.profile;
          savedSettings??={gameDirectory:this.state.preferences.linkedDirectory,version:'',loader:''};
        }
      }
      const parent=membership?this.playstyleParent(membership.parentId):undefined;
      if(parent&&parent.version!==input.version)throw Error('The profile version changed. Open Playstyles again.');
      const id = randomUUID(); const folderName = id.replaceAll('-','');
      // Creation chooses a fresh version/loader/profile directory unless the
      // caller explicitly opts into the linked Minecraft library.
      let gameDirectory=path.resolve(this.state.preferences.linkedDirectory);
      if (!input.shared) {
        gameDirectory = this.privateProfilePath({id, version: input.version, loader: input.loader});
        await this.assertPrivateGameDirectoryAvailable(gameDirectory);
        await safeDirectory(path.dirname(gameDirectory));
        await fs.mkdir(gameDirectory);
        if(membership)emptySetupFolder=gameDirectory;
      }
      const profile: Profile = { id, folderName, name: input.name.trim(), version: input.version, loader: input.loader, group: 'Minecraft', favorite: false, client: false, source:'new', playtime:0, gameDirectory,shareContent:input.shared,...(!input.shared?{privateContent:true,independentSettings:true}:{}),...(source||input.controls==='independent'?{independentControls:true}:{}),launch:{memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:'',playerName,jvmArguments:[]} };
      if(runtime&&profile.launch){
        const {memoryMb,minMemoryMb,width,height,javaPath,loaderVersion,fullscreen,garbageCollector}=runtime;
        Object.assign(profile.launch,{memoryMb,minMemoryMb,width,height,javaPath,loaderVersion,fullscreen,garbageCollector});
        if(input.loader==='vanilla')profile.launch.loaderVersion='';
      }
      if(source||savedSettings){
        try{
          if(source)await copyNewProfileSettings(source,profile,input.inherit!.kind==='settings');
          else if(savedSettings)await copyNewProfileSettings(savedSettings,profile,true,{allowEmpty:true,includeControls:input.controls!=='independent'});
        }
        catch(error){
          const canonical=await fs.realpath(gameDirectory).catch(()=>undefined);
          if(canonical&&path.relative(gameDirectory,canonical)===''&&directoryInside(this.file('profiles'),canonical))await fs.rm(canonical,{recursive:true,force:true}).catch(()=>{});
          throw error;
        }
      }
      if(membership&&parent){
        profile.playstyle=membership;
        if(!membership.recipe)parent.activePlaystyleId=profile.id;
      }
      // Metadata creation does not install a loader or claim launch readiness.
      this.state.profiles.push(profile);assignProfileGroup(this.state,[profile],findProfileGroup(this.state,parent?this.state.profileGroups?.memberships[parent.id]??DEFAULT_PROFILE_GROUP:DEFAULT_PROFILE_GROUP)); return profile;
    }).catch(async error=>{
      if(emptySetupFolder)await fs.rmdir(emptySetupFolder).catch(()=>{});
      throw error;
    });
  }
  hasPlaystyles(id:string){return Boolean(this.profile(id).playstyle||this.state.profiles.some(row=>row.playstyle?.parentId===id));}
  updateProfile(id: string, fields: Partial<Profile>) { return this.mutate(async () => { const p=this.profile(id);if(fields.version&&fields.version!==p.version&&this.hasPlaystyles(id))throw Error('Create a separate profile to use Playstyles on another Minecraft version.');Object.assign(p,fields); return p; }); }
  /** Commit only the folder binding that was reviewed; original folders are never removed. */
  setProfileDirectory(id:string,expected:string,directory:string,independent:boolean,rememberSharedSource=false){return this.mutate(async()=>{
    const profile=this.profile(id);if(path.resolve(profile.gameDirectory).toLowerCase()!==path.resolve(expected).toLowerCase())throw Error('The profile folder changed. Review it again.');
    if(typeof directory!=='string'||!path.isAbsolute(directory)||typeof independent!=='boolean')throw Error('Choose a valid profile folder.');
    if(independent)await this.assertPrivateGameDirectoryAvailable(directory,id);
    let current=path.resolve(directory);while(true){const stat=await fs.lstat(current);if(stat.isSymbolicLink()||!stat.isDirectory())throw Error('Profile folders cannot follow links or junctions.');const parent=path.dirname(current);if(parent===current)break;current=parent;}
    if (rememberSharedSource && (!independent || profile.privateContent || path.resolve(directory) !== this.privateProfilePath(profile))) throw Error('Review a separate version folder before switching this profile.');
    if (rememberSharedSource) profile.previousSharedDirectory = path.resolve(profile.gameDirectory);
    else delete profile.previousSharedDirectory;
    profile.gameDirectory=path.resolve(directory);profile.privateContent=independent;profile.shareContent=!independent;profile.independentSettings=independent;if(!independent)delete profile.independentControls;return profile;
  });}
  async importArchive(archive:string,name:string,expected:ProfileArchiveSummary){
    let importedDirectory:string|undefined;
    try{return await this.mutate(async()=>{
      const imported=await importProfileArchive({archive,profilesDirectory:this.file('profiles'),name,expected});
      importedDirectory=imported.gameDirectory;
      await this.assertPrivateGameDirectoryAvailable(importedDirectory);
      const portable=imported.profile;
      const profile:Profile={id:randomUUID(),folderName:imported.folderName,name:portable.name,version:portable.version,loader:portable.loader,group:'Imported',favorite:false,client:portable.client,source:'new',playtime:0,gameDirectory:imported.gameDirectory,shareContent:false,privateContent:true,launch:{memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:portable.loaderVersion,playerName:defaultPlayerIdentity(this.state),jvmArguments:[]}};
      this.state.profiles.push(profile);return profile;
    });}catch(error){if(importedDirectory)throw new Error('The profile could not be registered. Imported files were kept at '+importedDirectory+'. '+(error instanceof Error?error.message:'Try importing again.'));throw error;}
  }
  /** Register a verified private import; this operation never moves or removes game files. */
  registerImportedProfile(input:{name:string;version:string;loader:string;loaderVersion:string;gameDirectory:string;folderName:string}){
    return this.mutate(async()=>{
      if(!input||typeof input.name!=='string'||!input.name.trim()||input.name.length>80||/[\x00-\x1f\x7f]/.test(input.name)||typeof input.version!=='string'||!input.version.trim()||input.version.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(input.version)||!['vanilla','fabric','forge','neoforge','quilt'].includes(input.loader)||typeof input.loaderVersion!=='string'||input.loaderVersion.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(input.loaderVersion)||typeof input.folderName!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(input.folderName)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(input.folderName)||typeof input.gameDirectory!=='string'||!path.isAbsolute(input.gameDirectory))throw new Error('The imported profile metadata is invalid. Imported files were kept.');
      const expected=path.resolve(this.file('profiles'),input.folderName),actual=path.resolve(input.gameDirectory),compare=(value:string)=>process.platform==='win32'?value.toLowerCase():value;
      if(compare(expected)!==compare(actual)||this.state.profiles.some(profile=>compare(path.resolve(profile.gameDirectory))===compare(actual)))throw new Error('The imported folder must be a new private profile folder. Imported files were kept.');
      await this.assertPrivateGameDirectoryAvailable(actual);
      let cursor=actual;
      while(true){const info=await fs.lstat(cursor);if(info.isSymbolicLink()||!info.isDirectory())throw new Error('Imported profile folders cannot contain links or junctions. Imported files were kept.');const parent=path.dirname(cursor);if(parent===cursor)break;cursor=parent;}
      const profile:Profile={id:randomUUID(),folderName:input.folderName,name:input.name.trim(),version:input.version,loader:input.loader,group:'Imported',favorite:false,client:false,source:'new',playtime:0,gameDirectory:actual,shareContent:false,privateContent:true,launch:{memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:input.loaderVersion,playerName:defaultPlayerIdentity(this.state),jvmArguments:[]}};
      this.state.profiles.push(profile);return profile;
    });
  }
  reorderProfiles(ids: string[]) {
    if (!Array.isArray(ids) || ids.length !== this.state.profiles.length || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) throw new Error('The profile order is invalid.');
    return this.mutate(async () => {
      ids.forEach((id, priority) => { this.profile(id).priority = priority; });
      return this.state.profiles;
    });
  }
  removeProfile(id: string) {
    return this.mutate(async () => {
      const removed=this.profile(id);
      if(this.state.profiles.some(profile=>profile.playstyle?.parentId===id))throw Error('Remove the associated setups in Manage Playstyles before removing this profile.');
      const parent=this.state.profiles.find(profile=>profile.id===removed.playstyle?.parentId);
      if(parent?.activePlaystyleId===id)delete parent.activePlaystyleId;
      this.state.profiles = this.state.profiles.filter(profile => profile.id !== id);
      const activeProfileId = this.state.preferences.homeProfileId === id ? parent?.id??this.state.profiles.find(profile=>!profile.playstyle)?.id??'' : this.state.preferences.homeProfileId;
      this.state.preferences.homeProfileId = activeProfileId;
      this.state.profiles.forEach((profile, priority) => { profile.priority = priority; });
      return { id, activeProfileId };
    });
  }
  setProfileAvatar(id: string, dataUrl: string) {
    if (typeof dataUrl !== 'string' || dataUrl.length > 300_000 || !/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(dataUrl)) throw new Error('Choose an image smaller than 300 KB.');
    return this.updateProfile(id, { avatarData: dataUrl });
  }
  preferences(fields: Record<string, unknown>) {
    const allowed = new Set(['animations','reducedMotion','density','startPage','useSharedDirectory','autoCheckMinecraftUpdates','homePlayer','homeLife','homeGreetings','homeVoice','uiFont','uiAccent','motionStyle','homeSkinId','homeScene','homePose','homeRotation','homeProfileId','gameWindowBehavior','focusLauncherAfterGame','showTrayIcon','closeToTray','minimizeToTray','loginStartup','notificationPolicy','homeArtwork','uiLocale','uiScale','welcomeTutorial']);
    if (!fields || Object.keys(fields).some(k => !allowed.has(k))) throw new Error('Unsupported preference.');
    if('uiLocale' in fields&&!launcherLocales.some(row=>row[0]===fields.uiLocale))throw Error('Choose an available launcher language.');
    if('uiScale' in fields&&!launcherScales.includes(fields.uiScale as typeof launcherScales[number]))throw Error('Choose an interface size from the available options.');
    if('welcomeTutorial' in fields&&fields.welcomeTutorial!=='complete')throw Error('The first-launch tutorial can only be completed.');
    if('homeArtwork' in fields&&fields.homeArtwork!==null&&!artworkChoice(fields.homeArtwork))throw Error('Choose a valid artwork and focal point.');
    if('notificationPolicy' in fields)fields={...fields,notificationPolicy:validateNotificationPolicy(fields.notificationPolicy)};
    if ('useSharedDirectory' in fields && fields.useSharedDirectory !== true) throw new Error('Raichi keeps all new profiles in the one linked Minecraft folder.');
    for (const key of ['animations','reducedMotion','useSharedDirectory','autoCheckMinecraftUpdates','homePlayer','homeLife','homeGreetings','homeVoice','homeRotation','focusLauncherAfterGame','showTrayIcon','closeToTray','minimizeToTray']) if (key in fields && typeof fields[key] !== 'boolean') throw new Error('Invalid preference value.');
    if('gameWindowBehavior' in fields&&(typeof fields.gameWindowBehavior!=='string'||!['hide','minimize','keep'].includes(fields.gameWindowBehavior)))throw new Error('Choose how the launcher behaves when Minecraft opens.');
    if('uiFont' in fields&&!['inter','dm','poppins','fira','barlow','plex','system'].includes(String(fields.uiFont)))throw new Error('Choose a bundled interface font.');
    if('uiAccent' in fields&&!['violet','blue','cyan','green','amber','rose','coral','silver'].includes(String(fields.uiAccent)))throw new Error('Choose a named accent color.');
    if('motionStyle' in fields&&!['calm','balanced','lively'].includes(String(fields.motionStyle)))throw new Error('Choose an interface movement style.');
    if('homeSkinId' in fields&&(typeof fields.homeSkinId!=='string'||!/^[-\w]{0,80}$/.test(fields.homeSkinId)))throw new Error('Choose a saved skin.');
    if('homeScene' in fields&&!['dusk','aurora','obsidian','meadow','cherry','mountains','nether','end'].includes(String(fields.homeScene)))throw new Error('Choose a home scene.');
    if('homePose' in fields&&!['float','idle','walk','none'].includes(String(fields.homePose)))throw new Error('Choose a player pose.');
    if('homeProfileId' in fields&&(typeof fields.homeProfileId!=='string'||!this.state.profiles.some(p=>p.id===fields.homeProfileId)))throw new Error('Choose an existing home profile.');
    if ('density' in fields && !['comfortable','compact'].includes(String(fields.density))) throw new Error('Invalid density.');
    if ('startPage' in fields && !['home','profiles','accounts','bedrock','discover','servers','skins','screenshots','store','mission','settings'].includes(String(fields.startPage))) throw new Error('Invalid start page.');
    if('loginStartup' in fields&&(typeof fields.loginStartup!=='string'||!['off','open','minimized'].includes(fields.loginStartup)))throw Error('Choose a valid login startup mode.');return this.mutate(async () => {const next={...this.state.preferences,...fields};if(!next.showTrayIcon&&(next.closeToTray||next.minimizeToTray))throw Error('Enable the tray icon before choosing tray window behavior.');Object.assign(this.state.preferences, fields);return this.state.preferences; });
  }
  chooseDirectory(directory: string) { return this.mutate(async () => { const previous=this.state.preferences.linkedDirectory;if(path.resolve(previous).toLowerCase()===path.resolve(directory).toLowerCase())return this.state.preferences;await fs.mkdir(directory,{recursive:true});
    const actual=await fs.realpath(directory);
    if(path.relative(path.resolve(directory),actual)||this.state.profiles.some(profile=>profile.privateContent&&directoriesOverlap(actual,profile.gameDirectory))||directoriesOverlap(actual,this.directory))throw Error('Choose a linked Minecraft folder separate from private instances and launcher data.');
    const direct=this.state.profiles.filter(p=>!p.privateContent&&path.resolve(p.gameDirectory).toLowerCase()===path.resolve(previous).toLowerCase());
    const linked=this.state.profiles.filter(p=>!p.privateContent&&p.shareContent&&path.resolve(p.gameDirectory).toLowerCase()!==path.resolve(previous).toLowerCase());
    for(const p of linked)await this.mountSharedFolders(p.gameDirectory,directory,previous);
    this.state.preferences.linkedDirectory=directory;for(const p of direct){p.gameDirectory=directory;p.shareContent=true;}return this.state.preferences; }); }
  private folder(profileId: string, kind: ContentKind) { if(!kinds.has(kind)) throw new Error('Unsupported content type.'); return path.join(this.profile(profileId).gameDirectory,kind); }
  async assertProfileModsScoped(profileId:string) {
    const profile=this.profile(profileId);
    try{const root=await fs.lstat(profile.gameDirectory);if(root.isSymbolicLink()||!root.isDirectory())throw new Error('This Minecraft game folder must be a normal directory.');}
    catch(error:any){if(error?.code!=='ENOENT')throw error;}
    const folder=path.join(profile.gameDirectory,'mods');
    // A shared .minecraft mods folder is intentional. Refuse linked folders so a content
    // action cannot unexpectedly modify files outside the selected game directory.
    try{const stat=await fs.lstat(folder);if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error('The shared Minecraft mods folder must be a normal directory.');}
    catch(error:any){if(error?.code!=='ENOENT')throw error;}
  }
  private observe(folder: string) {
    if(this.watchers.has(folder)||this.watchers.size>=20)return;
    try { const watcher=watch(folder,()=> { clearTimeout(this.notifyTimer); this.notifyTimer=setTimeout(this.changed,200); }); this.watchers.set(folder,watcher); } catch { /* Absent folders are refreshed when the page is reopened. */ }
  }
  async entries(profileId: string, kind: ContentKind): Promise<Entry[]> {
    const folder=this.folder(profileId,kind); let names: string[];
    try { names=await fs.readdir(folder); } catch(error:any) { if(error.code==='ENOENT'){this.observe(this.profile(profileId).gameDirectory);return [];} throw error; }
    this.observe(folder);
    const entries=await Promise.all(names.slice(0,2000).map(async (name):Promise<Entry|null> => {
      if(!safeName(name))return null;
      const target=path.join(folder,name); const stat=await fs.lstat(target);
      if(stat.isSymbolicLink())return null;
      if(['mods','resourcepacks','shaderpacks'].includes(kind)&&!stat.isDirectory()&&!contentArchive(kind,name))return null;
      let preview: string | undefined;
      if(kind==='screenshots' && /\.(png|jpe?g|webp)$/i.test(name)) {
        if(this.media.size>4000)this.media.clear();
        const token=randomUUID(); this.media.set(token,target); preview=`raichi://media/${token}`;
      }
      if(kind==='saves'&&stat.isDirectory()){
        const icon=path.join(target,'icon.png');
        try{const iconStat=await fs.lstat(icon);if(iconStat.isFile()&&!iconStat.isSymbolicLink()&&iconStat.size>0&&iconStat.size<=1_000_000){const png=await fs.readFile(icon);if(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))preview=`data:image/png;base64,${png.toString('base64')}`;}}catch{/* Worlds without a thumbnail use the Minecraft world icon. */}
      }
      return { id:name, name:kind==='saves'&&stat.isDirectory()?await worldDisplayName(target,name):name, size:stat.size, modified:stat.mtime.toISOString(), directory:stat.isDirectory(), enabled:!name.toLowerCase().endsWith('.disabled'), preview };
    }));
    const rows=await collapseContentCopies(folder,kind,entries.filter((e):e is Entry => e!==null));
    if(['mods','resourcepacks','shaderpacks'].includes(kind)){
      // Read embedded icons before returning the list, without waiting for hashes
      // or an online provider. A small worker pool bounds archive/file handles.
      let cursor=0,previewBytes=0;
      const workers=Array.from({length:Math.min(8,rows.length)},async()=>{
        while(cursor<rows.length){
          const row=rows[cursor++];if(previewBytes>=64_000_000)continue;
          const preview=await readLocalContentIcon(path.join(folder,row.id),kind);
          if(preview&&previewBytes+preview.length<=64_000_000){row.preview=preview;previewBytes+=preview.length;}
        }
      });
      await Promise.all(workers);
    }
    return rows;
  }
  /** Fast launch gate: inspect only directory entries, never open archives or extract icons. */
  async launchContentCheck(profileId:string){
    const profile=this.profile(profileId);await this.assertProfileModsScoped(profileId);
    let hasAnyMods=false,hasActiveMods=false,hasActiveContent=false;
    for(const kind of ['mods','resourcepacks','shaderpacks'] as const){
      const folder=this.folder(profileId,kind);let rows;
      try{rows=await fs.readdir(folder,{withFileTypes:true});}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
      for(const row of rows){
        if(!row.isFile()||!contentArchive(kind,row.name))continue;
        const disabled=row.name.toLowerCase().endsWith('.disabled');
        if(kind==='mods'){hasAnyMods=true;if(!disabled){hasActiveMods=true;hasActiveContent=true;}}
        else if(!disabled)hasActiveContent=true;
      }
    }
    return {hasAnyMods,hasActiveMods,hasActiveContent,vanillaMods:profile.loader.toLowerCase()==='vanilla'&&hasActiveMods};
  }
  contentFolder(profileId:string,kind:ContentKind) { return this.folder(profileId,kind); }
  private async modFiles(profileId:string){
    await this.assertProfileModsScoped(profileId);const folder=this.folder(profileId,'mods');
    const names=await fs.readdir(folder).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
    const files:{name:string;file:string;enabled:boolean;hash:string;ids:string[]}[]=[];
    for(const name of names.sort()){
      if(!safeName(name)||!contentArchive('mods',name))continue;const file=path.join(folder,name),stat=await fs.lstat(file);
      if(!stat.isFile()||stat.isSymbolicLink())continue;
      files.push({name,file,enabled:!name.toLowerCase().endsWith('.disabled'),hash:await contentDigest(file),ids:await localModIds(file)});
    }
    return {folder,files};
  }
  private async changeMods(profileId:string,enabled:boolean,selectedHash?:string){
    const {folder,files}=await this.modFiles(profileId),activeHashes=new Set(files.filter(file=>file.enabled).map(file=>file.hash));
    const activeIds=new Map<string,string>();for(const file of files.filter(file=>file.enabled))for(const id of file.ids)activeIds.set(id,file.hash);
    const candidates=files.filter(file=>file.enabled!==enabled&&(!selectedHash||file.hash===selectedHash));
    const done:{from:string;to:string;backup:string}[]=[],conflicts:string[]=[];let skipped=0;
    await fs.mkdir(this.file('backups'),{recursive:true});
    try{
      for(const file of candidates){
        if(enabled&&activeHashes.has(file.hash)){skipped++;continue;}
        if(enabled&&file.ids.some(id=>activeIds.has(id)&&activeIds.get(id)!==file.hash)){conflicts.push(`${file.name}: another release of this mod is already enabled.`);continue;}
        let target=path.join(folder,enabled?file.name.replace(/\.disabled$/i,''):file.name+'.disabled');
        const existing=await fs.lstat(target).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
        const same=existing?.isFile()&&!existing.isSymbolicLink()&&await contentDigest(target)===file.hash;
        if(existing&&enabled){if(same){skipped++;activeHashes.add(file.hash);}else conflicts.push(`${file.name}: ${path.basename(target)} already exists with different contents.`);continue;}
        // Keep every original copy in mods, including an active file whose exact
        // .disabled counterpart already exists. The inventory groups its copies.
        if(existing)target=path.join(folder,`${file.name.replace(/\.jar$/i,'').slice(0,140)}.raichi-${randomUUID()}.jar.disabled`);
        const backup=this.file(`backups/${randomUUID()}-${file.name.slice(0,140)}`);await fs.copyFile(file.file,backup,1);
        // Exclusive creation cannot overwrite a file that appeared after review,
        // and copying also supports filesystems without hard-link support.
        await fs.copyFile(file.file,target,1);
        try{await fs.unlink(file.file);}catch(error){await fs.unlink(target).catch(()=>{});throw error;}
        done.push({from:file.file,to:target,backup});
        if(enabled){activeHashes.add(file.hash);for(const id of file.ids)activeIds.set(id,file.hash);}
      }
    }catch(error){
      for(const item of done.reverse()){
        await fs.copyFile(item.backup,item.from,1).then(async()=>{await fs.unlink(item.to);}).catch(()=>{});
      }
      throw error;
    }
    this.changed();return {changed:done.length,skipped,conflicts};
  }
  async toggle(profileId: string, id: string, enabled: boolean) {
    if(!safeName(id)||typeof enabled!=='boolean'||!/(?:\.jar|\.jar\.disabled)$/i.test(id))throw new Error('Only a specific mod JAR can be enabled or disabled.');
    await this.assertProfileModsScoped(profileId);
    const result=await this.changeMods(profileId,enabled,await contentDigest(path.join(this.folder(profileId,'mods'),id)));
    if(result.conflicts.length)throw new Error(result.conflicts.join(' '));
  }
  async disableAllMods(profileId:string) {
    const result=await this.changeMods(profileId,false);return {disabled:result.changed};
  }
  async enableAllMods(profileId:string) {
    const result=await this.changeMods(profileId,true);return {enabled:result.changed,skipped:result.skipped,conflicts:result.conflicts};
  }
  async importFiles(profileId:string,kind:ContentKind,files:string[]) {
    if(kind==='saves'){
      const result=await importWorlds({sources:files,savesDirectory:this.folder(profileId,kind),stagingDirectory:this.file('world-import-staging')});
      if(result.imported)this.changed();return result;
    }
    if(!['mods','resourcepacks','shaderpacks','schematics','config'].includes(kind))throw new Error('This content type requires the dedicated import workflow.');
    if(kind==='mods')await this.assertProfileModsScoped(profileId);
    const folder=this.folder(profileId,kind); await fs.mkdir(folder,{recursive:true});let imported=0,skipped=0;
    for(const file of files) { const name=path.basename(file);if(!safeName(name)||!((kind==='mods'&&/\.jar$/i.test(name))||(kind==='schematics'&&/\.(litematic|schematic|schem|nbt)$/i.test(name))||(kind==='config'&&/\.(json5?|toml|ya?ml|properties|txt|cfg|conf|ini)$/i.test(name))||(['resourcepacks','shaderpacks'].includes(kind)&&/\.zip$/i.test(name)))){skipped++;continue;}
      const source=await fs.lstat(file);if(!source.isFile()||source.isSymbolicLink()||(kind==='config'&&source.size>16_000_000)){skipped++;continue;}
      try { await fs.copyFile(file,path.join(folder,name),1);imported++; }catch(error:any){if(error.code==='EEXIST'){skipped++;continue;}throw error;}
    }this.changed();return { imported,skipped };
  }
  async logs(profileId:string,filter:string) {
    const file=path.join(this.profile(profileId).gameDirectory,'logs','latest.log');
    try { const handle=await fs.open(file,'r');try {const stat=await handle.stat();const count=Math.min(stat.size,2_000_000);const buffer=Buffer.alloc(count);await handle.read(buffer,0,count,stat.size-count);return buffer.toString('utf8').split(/\r?\n/).filter(line=>!filter||line.toLowerCase().includes(filter.toLowerCase())).slice(-6000).join('\n');}finally{await handle.close();} } catch(error:any){if(error.code==='ENOENT')return 'No Minecraft log has been created for this profile yet.';throw error;}
  }
  async notes():Promise<Note[]> { return this.json(this.file('notes-v1.json'),[]); }
  saveNote(note:Note) { const task=this.serial.then(async () => {if(!/^[\w-]{1,80}$/.test(note?.id)||typeof note.title!=='string'||typeof note.body!=='string'||note.title.length>160||note.body.length>1_000_000)throw new Error('Invalid note.');const rows=await this.notes();const saved={...note,modified:new Date().toISOString()};const index=rows.findIndex(n=>n.id===note.id);if(index<0)rows.push(saved);else rows[index]=saved;const temp=this.file('notes.tmp');await fs.writeFile(temp,JSON.stringify(rows,null,2));await fs.rename(temp,this.file('notes-v1.json'));this.changed();return saved; });this.serial=task.catch(()=>{});return task; }
  deleteNote(id:string) { const task=this.serial.then(async()=>{const rows=(await this.notes()).filter(n=>n.id!==id);const temp=this.file('notes.tmp');await fs.writeFile(temp,JSON.stringify(rows,null,2));await fs.rename(temp,this.file('notes-v1.json'));this.changed();});this.serial=task.catch(()=>{});return task; }
  close(){for(const watcher of this.watchers.values())watcher.close();clearTimeout(this.notifyTimer);}
}
