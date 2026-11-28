import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Profile} from '../../src/shared/contracts';
import {isBinding,legacyBindingFormat,readBinding,writeBinding} from './keybindings';
import {zipEntries,zipRead} from './zip';

type ControlMap=Record<string,string>;
interface ControlState {schema:2;values:ControlMap;profiles:Record<string,string>;profileValues?:Record<string,ControlMap>;linkedDigest?:string;linkedValues?:ControlMap;linkedOptionsVersion?:string}
interface KeybindBackup {schema:1;created:string;source:string;values:ControlMap}
// Minecraft stores keybinds, resource-pack selection, chat, audio, video,
// accessibility, and gameplay preferences together in options.txt. Carry all
// valid option names for linked profiles. Private profiles share keybinds
// while retaining their local graphics, audio, packs and other settings.
const keyName=(value:string)=>/^[\w.-]{1,160}$/.test(value);
function parse(text:string):ControlMap {
  const values:ControlMap=Object.create(null);
  for(const line of text.split(/\r?\n/)){
    const colon=line.indexOf(':');if(colon<1)continue;
    const name=line.slice(0,colon),raw=line.slice(colon+1);
    if(!keyName(name)||name==='version')continue;
    const value=isBinding(name)?readBinding(raw):raw;
    if(value!==undefined)values[name]=value;
  }
  return values;
}
function normalize(values:ControlMap):ControlMap {
  return parse(Object.entries(values).filter(([,value])=>typeof value==='string'&&!/[\r\n]/.test(value)).map(([key,value])=>`${key}:${value}`).join('\n'));
}
function keysOnly(values:ControlMap):ControlMap {return Object.fromEntries(Object.entries(values).filter(([key])=>isBinding(key)));}
function digest(values:ControlMap){return createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(values).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');}
function changedValues(previous:ControlMap,current:ControlMap){
  const changed:ControlMap={};
  for(const [name,value] of Object.entries(current))if(previous[name]!==value)changed[name]=value;
  return changed;
}
function portableChanges(previous:ControlMap,current:ControlMap,shared:ControlMap){
  const changes=changedValues(previous,current);
  for(const [name,value] of Object.entries(changes)){
    if(!isBinding(name))continue;
    const binding=shared[name];
    // Modifiers can be stripped by a loader that doesn't support them.
    if(binding?.includes(':')&&binding.split(':')[0]===value)delete changes[name];
  }
  return changes;
}
const optionsVersion=(text:string)=>/^version:(\d+)\r?$/m.exec(text)?.[1];
function overlay(text:string,values:ControlMap,legacy:boolean,modifiers:boolean){
  const lineEnding=text.includes('\r\n')?'\r\n':'\n',lines=text?text.split(/\r?\n/):[],seen=new Set<string>();
  let changed=false;
  const writable=Object.fromEntries(Object.entries(values).flatMap(([name,value])=>{
    const encoded=isBinding(name)?writeBinding(value,legacy,modifiers):value;
    return encoded===undefined?[]:[[name,encoded]];
  }));
  for(let i=0;i<lines.length;i++){
    const colon=lines[i].indexOf(':');if(colon<1)continue;
    const name=lines[i].slice(0,colon);if(!Object.hasOwn(writable,name))continue;
    const line=`${name}:${writable[name]}`;changed||=line!==lines[i];lines[i]=line;seen.add(name);
  }
  if(lines.at(-1)==='')lines.pop();
  for(const [name,value] of Object.entries(writable))if(!seen.has(name)){lines.push(`${name}:${value}`);changed=true;}
  return changed?lines.join(lineEnding)+lineEnding:text;
}
const portableOptionNames=new Set([
  'mouseSensitivity','invertYMouse','rawMouseInput','discrete_mouse_scroll','mouseWheelSensitivity',
  'fov','fovEffectScale','screenEffectScale','darknessEffectScale','damageTiltStrength','gamma',
  'guiScale','bobView','fullscreen','fullscreenResolution','enableVsync','entityShadows','particles',
  'renderDistance','simulationDistance','maxFps','mipmapLevels','biomeBlendRadius','entityDistanceScaling',
  'renderClouds','prioritizeChunkUpdates',
  'lang','autoJump','toggleCrouch','toggleSprint','pauseOnLostFocus','touchscreen',
  'chatVisibility','chatColors','chatLinks','chatLinksPrompt','chatOpacity','chatScale',
  'chatWidth','chatHeightFocused','chatHeightUnfocused','chatLineSpacing','chatDelay',
  'textBackgroundOpacity','backgroundForChatOnly','showSubtitles','directionalAudio',
  'hideServerAddress','advancedItemTooltips','reducedDebugInfo','heldItemTooltips',
  'useNativeTransport','allowServerListing','realmsNotifications','tutorialStep',
]);
function portableOptions(values:ControlMap,sourceVersion:string,targetVersion:string):ControlMap {
  const selected=Object.fromEntries(Object.entries(values).filter(([name])=>
    isBinding(name)||portableOptionNames.has(name)||name.startsWith('soundCategory_')||name.startsWith('modelPart_')));
  const oldDistance=(version:string)=>/^1\.[0-6](?:\.|$)|^[abc]\d|^(?:inf|rd)-/i.test(version);
  if(values.renderDistance!==undefined&&oldDistance(sourceVersion)!==oldDistance(targetVersion)){
    const distances=[16,8,4,2],distance=Number(values.renderDistance);
    if(oldDistance(sourceVersion)){
      if(Number.isInteger(distance)&&distances[distance]!==undefined)selected.renderDistance=String(distances[distance]);
      else delete selected.renderDistance;
    }else selected.renderDistance=String(distance>=16?0:distance>=8?1:distance>=4?2:3);
  }
  const oldGraphics=/^1\.(?:[0-9]|1[0-5])(?:\.|$)|^[abc]\d|^(?:inf|rd)-/i.test(targetVersion);
  const graphics=values.graphicsMode??(values.fancyGraphics==='true'?'1':values.fancyGraphics==='false'?'0':undefined);
  if(graphics!==undefined)selected[oldGraphics?'fancyGraphics':'graphicsMode']=oldGraphics?String(graphics!=='0'):graphics;
  return selected;
}
export function inheritedMinecraftOptions(source:Pick<Profile,'version'|'loader'>,target:Pick<Profile,'version'|'loader'>,text:string,settings:boolean,includeControls=true){
  const values=parse(text);
  // Resource pack selection refers to files in the original profile.
  delete values.resourcePacks;
  delete values.incompatibleResourcePacks;
  const sameVersion=source.version===target.version;
  const selected=settings?(sameVersion?values:portableOptions(values,source.version,target.version)):keysOnly(values);
  if(!includeControls)for(const name of Object.keys(selected))if(isBinding(name))delete selected[name];
  const legacy=legacyBindingFormat(target.version,'');
  const modifiers=target.loader==='forge'||target.loader==='neoforge';
  const sourceHeader=/^version:(\d{1,8})\r?$/m.exec(text)?.[1];
  const initial=source.version===target.version&&sourceHeader?`version:${sourceHeader}\n`:'';
  const result=overlay(initial,selected,legacy,modifiers);
  return result===initial?'':result;
}
async function readOptions(file:string){
  try{const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Minecraft options.txt is not a normal file; shared controls were left untouched.');return await fs.readFile(file,'utf8');}
  catch(error:any){if(error?.code==='ENOENT')return '';throw error;}
}
async function modifiedAt(file:string){
  try{const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Minecraft settings file is not a normal file; shared settings were left untouched.');return stat.mtimeMs;}
  catch(error:any){if(error?.code==='ENOENT')return 0;throw error;}
}
async function preserveOriginal(file:string,value:string){
  if(!value)return;
  const backup=`${file}.raichi-original.bak`;
  try{await fs.writeFile(backup,value,{flag:'wx'});}
  catch(error:any){if(error?.code!=='EEXIST')throw error;}
}
async function atomicWrite(file:string,value:string){
  const temp=`${file}.${randomUUID()}.tmp`;
  try{
    const handle=await fs.open(temp,'wx');
    try{await handle.writeFile(value);await handle.sync();}finally{await handle.close();}
    await fs.rename(temp,file);
  }finally{await fs.rm(temp,{force:true});}
}

/** Named keybinds in a newly seeded options file must skip vanilla's numeric migration. */
export async function stampNamedOptionsVersion(profile:Profile,verifiedClient:string){
  const file=path.join(profile.gameDirectory,'options.txt');
  const text=await readOptions(file);
  if(!text||legacyBindingFormat(profile.version,'')||/^version:/m.test(text))return;
  const bindings=text.split(/\r?\n/).filter(line=>line.startsWith('key_'));
  if(!bindings.length||bindings.some(line=>!/^key_[^:]+:(?:key\.(?:keyboard|mouse)\.|scancode\.)/.test(line)))return;
  const entry=(await zipEntries(verifiedClient)).find(entry=>entry.name==='version.json');
  // Mojang began embedding version.json in 1.14. Earlier release values cover
  // the original named-key options files shipped with the 1.13 releases.
  const release113=new Map([['1.13',1519],['1.13.1',1628],['1.13.2',1631]]);
  const version=entry?JSON.parse((await zipRead(verifiedClient,entry,65536)).toString('utf8')).world_version:release113.get(profile.version);
  if(!Number.isInteger(version)||version<1||version>99_999_999)return;
  if(await readOptions(file)!==text)throw Error('Minecraft options changed while preparing keybinds. Close other launchers and retry.');
  const ending=text.includes('\r\n')?'\r\n':'\n';
  await atomicWrite(file,`version:${version}${ending}${text}`);
}

/** Shares Java keybinds across profiles without touching mods or worlds. */
export class SharedControls {
  private serial:Promise<unknown>=Promise.resolve();
  private stateFile:string;private legacyStateFile:string;
  private launchSnapshots=new Map<string,{profile:ControlMap;version?:string}>();
  constructor(private readonly directory:string,private readonly linkedDirectory:()=>string){this.stateFile=path.join(directory,'shared-controls-v2.json');this.legacyStateFile=path.join(directory,'shared-controls-v1.json');}
  private enqueue<T>(operation:()=>Promise<T>):Promise<T>{const next=this.serial.then(operation);this.serial=next.catch(()=>{});return next;}
  private async load():Promise<ControlState>{
    try{const value=JSON.parse(await fs.readFile(this.stateFile,'utf8'));if(value?.schema!==2||!value.values||typeof value.values!=='object'||!value.profiles||typeof value.profiles!=='object')throw new Error('Shared settings storage is damaged; it was preserved.');value.values=normalize(value.values);return value as ControlState;}
    catch(error:any){if(error?.code!=='ENOENT')throw error;}
    // Migrate the previous keybind-only snapshot. Keep its known-good values,
    // then add settings from the linked Minecraft folder on first launch.
    try{const old=JSON.parse(await fs.readFile(this.legacyStateFile,'utf8'));if(old?.schema===1&&old.values&&typeof old.values==='object')return {schema:2,values:normalize(old.values),profiles:{}};}
    catch(error:any){if(error?.code!=='ENOENT')throw error;}
    return {schema:2,values:{},profiles:{}};
  }
  private async save(state:ControlState){await fs.mkdir(this.directory,{recursive:true});await atomicWrite(this.stateFile,JSON.stringify(state,null,2));}
  private backupPath(kind:'manual'|'previous'){return path.join(this.directory,`shared-controls-${kind}-backup-v1.json`);}
  private async storeBackup(kind:'manual'|'previous',source:string,values:ControlMap){
    const keys=keysOnly(values);
    if(!Object.keys(keys).length)return;
    const backup:KeybindBackup={schema:1,created:new Date().toISOString(),source,values:keys};
    await fs.mkdir(this.directory,{recursive:true});
    await atomicWrite(this.backupPath(kind),JSON.stringify(backup,null,2));
  }
  private async readBackup(kind:'manual'|'previous'){
    const text=await readOptions(this.backupPath(kind));
    if(!text)return undefined;
    const backup:KeybindBackup=JSON.parse(text);
    if(backup?.schema!==1||!backup.values||typeof backup.values!=='object'||Array.isArray(backup.values)||typeof backup.source!=='string'||Number.isNaN(Date.parse(backup.created)))throw Error('A keybind backup is damaged. Its original file was preserved.');
    backup.values=keysOnly(normalize(backup.values));
    if(!Object.keys(backup.values).length)throw Error('The backup contains no readable keybinds.');
    return backup;
  }
  backups(){return this.enqueue(async()=>{
    const backups=[];
    for(const kind of ['manual','previous'] as const){
      const backup=await this.readBackup(kind);
      if(backup)backups.push({kind,source:backup.source,created:backup.created,count:Object.keys(backup.values).length});
    }
    return backups;
  });}

  /** Choose an existing profile's saved keys as the shared baseline. */
  seedFromProfile(source:Profile,profiles:readonly Profile[]){return this.enqueue(async()=>{
    const state=await this.load();
    const bindings=keysOnly(parse(await readOptions(path.join(source.gameDirectory,'options.txt'))));
    if(!Object.keys(bindings).length)throw Error('This profile has no saved Minecraft keybinds yet.');
    await this.storeBackup('previous','Previous shared keybinds',state.values);
    await this.storeBackup('manual',source.name,bindings);
    await this.applyBaseline(state,bindings,profiles);
    return Object.keys(bindings).length;
  });}

  restoreBackup(kind:'manual'|'previous',profiles:readonly Profile[]){return this.enqueue(async()=>{
    const backup=await this.readBackup(kind);
    if(!backup)throw Error('There is no saved backup to restore.');
    const state=await this.load();
    await this.storeBackup('previous','Before restoring keybinds',state.values);
    await this.applyBaseline(state,backup.values,profiles);
    return Object.keys(backup.values).length;
  });}

  private async applyBaseline(state:ControlState,bindings:ControlMap,profiles:readonly Profile[]){
    const linkedFile=path.join(this.linkedDirectory(),'options.txt');
    const linkedText=await readOptions(linkedFile),linked=parse(linkedText);
    state.values={...state.values,...bindings};
    state.linkedValues=linked;
    state.linkedDigest=digest(linked);
    state.linkedOptionsVersion=optionsVersion(linkedText);
    state.profileValues??={};
    // Existing local files become the baseline, so a stale binding in another
    // profile cannot immediately undo the chosen source on its next launch.
    for(const profile of profiles){
      if(profile.independentControls)continue;
      const current=parse(await readOptions(path.join(profile.gameDirectory,'options.txt')));
      const previous=state.profileValues[profile.id]??current;
      const baseline={...Object.fromEntries(Object.entries(previous).filter(([name])=>!isBinding(name))),...keysOnly(current)};
      state.profileValues[profile.id]=baseline;
      state.profiles[profile.id]=digest(baseline);
    }
    await this.save(state);
  }

  private async readLinkedOptions(file:string){
    try{return {text:await readOptions(file),modified:await modifiedAt(file)};}
    catch(error){return {warning:error instanceof Error?error.message:String(error)};}
  }

  async beforeLaunch(profile:Profile,linkedAvailable=()=>true){return this.enqueue(async()=>{
    if(profile.independentControls===true)return;
    const state=await this.load(),file=path.join(profile.gameDirectory,'options.txt'),linkedFile=path.join(this.linkedDirectory(),'options.txt'),currentText=await readOptions(file),current=parse(currentText);
    const sameAsLinked=path.resolve(file).toLowerCase()===path.resolve(linkedFile).toLowerCase();
    const linkedOptions=!sameAsLinked&&linkedAvailable()?await this.readLinkedOptions(linkedFile):undefined;
    const readLinked=sameAsLinked||linkedOptions?.text!==undefined;
    const linkedText=sameAsLinked?currentText:linkedOptions?.text??'',linked=parse(linkedText),linkedHash=digest(linked);
    const oldKeys=keysOnly(state.values);
    const localOnly=profile.independentSettings===true,selected=localOnly?keysOnly(current):current;
    const currentAt=await modifiedAt(file),linkedAt=sameAsLinked?currentAt:linkedOptions?.modified??0,existingOptions=currentAt>=linkedAt?{...linked,...selected}:{...selected,...linked};
    if(!Object.keys(state.values).length){
      // Merge both files, giving the more recently edited copy precedence.
      // This recovers current profile settings instead of blindly replacing
      // them with an older linked-folder snapshot.
      state.values=existingOptions;
    }else if(readLinked&&!state.linkedDigest){
      // Migrate old snapshots, but use whichever settings file was edited most
      // recently as the source of truth. Preserve snapshot-only keys as fallback.
      const legacyAt=await modifiedAt(this.legacyStateFile);
      state.values=legacyAt>=Math.max(currentAt,linkedAt)?{...existingOptions,...state.values}:{...state.values,...existingOptions};
    }else if(readLinked&&linkedHash!==state.linkedDigest&&Object.keys(linked).length){
      // A change made outside Raichi in the selected .minecraft folder is the
      // latest shared input state, even when launching an isolated profile.
      // Merge so bindings introduced by a different loader or mod are retained.
      const linkedChanges=this.linkedChanges(state,linked,linkedText);
      state.values={...state.values,...linkedChanges};
    }else if(state.profileValues?.[profile.id]){
      // Only promote options that actually changed in this profile since the
      // last synchronized snapshot. A digest mismatch alone cannot identify
      // which entries changed, and copying the whole stale file here used to
      // restore old keybinds when switching profiles or loaders.
      state.values={...state.values,...portableChanges(normalize(state.profileValues[profile.id]),selected,state.values)};
    }
    // New controls found in a modded profile are useful to the shared store,
    // but its existing local defaults must not overwrite a remembered binding.
    state.values={...keysOnly(current),...state.values};
    if(digest(oldKeys)!==digest(keysOnly(state.values)))await this.storeBackup('previous','Before launch synchronization',oldKeys);
    const legacy=legacyBindingFormat(profile.version,currentText),modifiers=profile.loader==='forge'||profile.loader==='neoforge';
    const values=localOnly?keysOnly(state.values):state.values;
    const next=overlay(currentText,values,legacy,modifiers);if(next!==currentText){await fs.mkdir(profile.gameDirectory,{recursive:true});await preserveOriginal(file,currentText);await atomicWrite(file,next);}
    const nextValues=parse(next);
    state.profiles[profile.id]=digest(nextValues);
    state.profileValues??={};state.profileValues[profile.id]=nextValues;
    // Keep the chosen .minecraft options file as the shared, portable copy so
    // controls edited in a per-profile game are visible to other launchers too.
    if(sameAsLinked)this.recordLinked(state,next);
    const mirrorWarning=!sameAsLinked&&readLinked&&linkedAvailable()
      ?await this.tryWriteLinked(state,linkedFile,linkedText,values):linkedOptions?.warning;
    await this.save(state);
    this.launchSnapshots.set(profile.id,{profile:nextValues,version:optionsVersion(next)});
    return mirrorWarning;
  });}
  private linkedChanges(state:ControlState,values:ControlMap,text:string){
    const changes=state.linkedValues?portableChanges(normalize(state.linkedValues),values,state.values):values;
    return state.linkedOptionsVersion&&state.linkedOptionsVersion!==optionsVersion(text)
      ?Object.fromEntries(Object.entries(changes).filter(([name])=>!isBinding(name)))
      :changes;
  }
  private recordLinked(state:ControlState,text:string){
    state.linkedValues=parse(text);
    state.linkedDigest=digest(state.linkedValues);
    state.linkedOptionsVersion=optionsVersion(text);
  }
  private async tryWriteLinked(state:ControlState,file:string,text:string,values:ControlMap){
    const next=overlay(text,values,legacyBindingFormat(undefined,text),/^key_[^\r\n]+:(?:SHIFT|CONTROL|ALT)\r?$/m.test(text));
    try{
      if(await readOptions(file)!==text)throw Error('The linked options changed during synchronization.');
      if(next!==text){
        await fs.mkdir(path.dirname(file),{recursive:true});
        await preserveOriginal(file,text);
        await atomicWrite(file,next);
      }
      this.recordLinked(state,next);
    }catch(error){
      return error instanceof Error?error.message:String(error);
    }
  }
  async afterExit(profile:Profile,clean=true,linkedAvailable=()=>true){return this.enqueue(async()=>{
    if(profile.independentControls===true)return;
    const state=await this.load(),file=path.join(profile.gameDirectory,'options.txt'),text=await readOptions(file),current=parse(text),linkedFile=path.join(this.linkedDirectory(),'options.txt');
    const localOnly=profile.independentSettings===true,sameAsLinked=path.resolve(file).toLowerCase()===path.resolve(linkedFile).toLowerCase();
    const linkedOptions=!sameAsLinked&&linkedAvailable()?await this.readLinkedOptions(linkedFile):undefined;
    const linkedText=linkedOptions?.text;
    const snapshot=this.launchSnapshots.get(profile.id);
    this.launchSnapshots.delete(profile.id);
    if(snapshot){
      // Only propagate edits made during this game session. Merging the whole
      // file here lets a profile opened with default settings erase the shared
      // keybinds and options that were already saved by another profile.
      // An older game can rewrite options with its own data version. Its
      // rewritten rows must never become edits to the shared keybind bank.
      if(clean&&(!snapshot.version||snapshot.version===optionsVersion(text))){
        const profileChanges=portableChanges(snapshot.profile,localOnly?keysOnly(current):current,state.values);
        for(const name of Object.keys(profileChanges)){
          // A game can add default rows for missing keybinds as it saves.
          // If another session already saved that binding, a newly written
          // row without a launch baseline cannot replace it.
          if(isBinding(name)&&!Object.hasOwn(snapshot.profile,name)&&Object.hasOwn(state.values,name))delete profileChanges[name];
        }
        const linkedChanges=linkedText===undefined?{}:this.linkedChanges(state,parse(linkedText),linkedText);
        const values={...state.values,...profileChanges,...linkedChanges};
        if(digest(keysOnly(state.values))!==digest(keysOnly(values)))await this.storeBackup('previous','Before saving game keybinds',state.values);
        state.values=values;
      }
    }
    state.profiles[profile.id]=digest(current);
    state.profileValues??={};state.profileValues[profile.id]=current;
    if(sameAsLinked)this.recordLinked(state,text);
    const mirrorWarning=linkedText!==undefined&&linkedAvailable()
      ?await this.tryWriteLinked(state,linkedFile,linkedText,localOnly?keysOnly(state.values):state.values):linkedOptions?.warning;
    await this.save(state);
    return mirrorWarning;
  });}
}
