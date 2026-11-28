import {promises as fs,constants} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Profile,LaunchSettings} from '../src/shared/contracts';
import {externalContentKinds,type ExternalContentKind,type ExternalImportChoice,type ExternalImportProfile,type ExternalImportReview,type ExternalImportInput,type ExternalImportResult,type ExternalLoader} from '../src/shared/external-launcher-import';
import {below,plain,relative,fingerprint,scanPrivate,stageImport,Names,MODPACK_LIMITS} from './modpacks-io';
import {safeDirectory} from './game/files';
import {legacyLaunchSettings} from './legacy-launch-settings';
import {acquireWorldSnapshotLeases} from './world-lock';

interface ImportRepository {directory:string;registerImportedProfile:(input:any)=>Promise<Profile>;updateProfile:(id:string,fields:Partial<Profile>)=>Promise<Profile>}
type SourceFile={name:string;source:string;kind:ExternalContentKind;bytes:number;digest:string};
type Candidate={view:ExternalImportProfile;metadata:string[];files:SourceFile[];digest:string};
type Inspection={profiles:Candidate[];warnings:string[]};
const missing=(error:any)=>error?.code==='ENOENT';
const label=(value:unknown,fallback:string)=>typeof value==='string'&&value.trim()?value.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,80)||fallback:fallback;
const loaders:ExternalLoader[]=['vanilla','fabric','quilt','forge','neoforge'];
function versionId(value:unknown):string {if(typeof value!=='string'||!value.trim()||value.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(value)||value==='.'||value==='..')throw Error('A source profile has an unsupported Minecraft version. Use the game-folder import and select its exact version.');return value;}
function loaderVersion(value:unknown){if(typeof value!=='string'||value.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(value))throw Error('The source loader version is invalid.');return value;}
async function exists(file:string){return fs.lstat(file).then(()=>true,error=>{if(missing(error))return false;throw error;});}
async function json(file:string){const stat=await plain(file);if(!stat.isFile()||stat.size>4*1024**2)throw Error('The source launcher metadata is unsupported or exceeds 4 MB.');const bytes=await fs.readFile(file);if(bytes.toString('utf8').includes('\ufffd'))throw Error('Source metadata must use UTF-8.');return JSON.parse(bytes.toString('utf8').replace(/^\ufeff/,''));}
async function cfg(file:string){const stat=await plain(file);if(!stat.isFile()||stat.size>1024**2)throw Error('The instance configuration is unsupported or too large.');const rows=new Map<string,string>();for(const line of (await fs.readFile(file,'utf8')).split(/\r?\n/)){const match=/^([^#;[=]+)=(.*)$/.exec(line);if(match)rows.set(match[1].trim(),match[2].trim());}return rows;}
function memoryOption(args:unknown,option:'Xmx'|'Xms'){if(typeof args!=='string'||args.length>16000)return;const match=new RegExp('(?:^|\\s)-'+option+'(\\d+)([mg])(?:\\s|$)','i').exec(args);return match?Number(match[1])*(match[2].toLowerCase()==='g'?1024:1):undefined;}
async function settings(value:{max?:unknown;min?:unknown;width?:unknown;height?:unknown;loaderVersion?:string;omitted?:boolean}):Promise<{settings:LaunchSettings;notes:string[]}>{
  const normalized=await legacyLaunchSettings({MaxMemoryMbOverride:value.max,MinMemoryMbOverride:value.min,ResolutionWidthOverride:value.width,ResolutionHeightOverride:value.height,LoaderVersion:value.loaderVersion??''},{});
  normalized.notes.push('Automatic Java selection is used. Source accounts, JVM flags, hooks and custom launch components are not imported.');
  if(value.omitted)normalized.notes.push('This source uses additional launch components. Only its standard Minecraft and loader selection are imported.');
  return normalized;
}

async function readFiles(game:string):Promise<{files:SourceFile[];skipped:number;blocked:Partial<Record<ExternalContentKind,string>>}>{
  if(!(await plain(game)).isDirectory())throw Error('The source game folder is unavailable.');
  const files:SourceFile[]=[],blocked:Partial<Record<ExternalContentKind,string>>={};let names=new Names(),total=0,skipped=0,visited=0;
  async function walk(name:string,kind:ExternalContentKind){
    relative(name);if(++visited>MODPACK_LIMITS.files*2)throw Error('The source contains too many files or directories. Import smaller content groups separately.');
    const parts=name.split('/');
    if(parts.some(part=>part.startsWith('.')||/(?:^|[._ -])(?:accounts?|auth|sessions?|tokens?|credentials?|passwords?|secrets?|private[-_ ]?keys?)(?:[._ -]|$)/i.test(part))||/\.(?:exe|com|cmd|bat|ps1|sh|dll|so|dylib|lnk)$/i.test(name)){skipped++;return;}
    const source=below(game,name),stat=await plain(source);
    if(stat.isDirectory()){for(const child of (await fs.readdir(source)).sort())await walk(name+'/'+child,kind);return;}
    if(kind==='saves'&&path.basename(name)==='session.lock')return;
    if(!stat.isFile()||stat.size>MODPACK_LIMITS.fileBytes)throw Error('A source content file exceeds the supported 256 MB size.');
    if(kind==='mods'&&!/\.jar(?:\.disabled)?$/i.test(name)){skipped++;return;}
    if(kind==='settings'||kind==='config'){
      if(stat.size>4*1024**2&&/\.(?:json5?|toml|ya?ml|properties|txt|cfg|conf|ini|js|zs)$/i.test(name)){skipped++;return;}
      try{scanPrivate(await fs.readFile(source),kind==='settings'?'options.txt':name);}catch{skipped++;return;}
    }
    total+=stat.size;if(visited>=MODPACK_LIMITS.files||total>MODPACK_LIMITS.totalBytes)throw Error('This category exceeds 10,000 entries or 768 MB. Import its content in smaller batches.');
    names.add(name);files.push({name,source,kind,bytes:stat.size,digest:await fingerprint(source)});
  }
  for(const kind of externalContentKinds){
    const roots=kind==='settings'?['options.txt','optionsof.txt','optionsshaders.txt']:kind==='servers'?['servers.dat','servers.dat_old']:[kind];
    const start=files.length;total=0;visited=0;names=new Names();
    try{for(const name of roots)if(await exists(path.join(game,name)))await walk(name,kind);}
    catch(error){files.splice(start);blocked[kind]=error instanceof Error?error.message:'This category could not be inspected.';}
  }
  return {files,skipped,blocked};
}

/** Read selected launcher metadata, then copy only bounded, explicitly chosen game content. */
export class ExternalLauncherImport {
  private reviews=new Map<string,{source:string;choice:ExternalImportChoice;inspection:Inspection;expires:number;controller?:AbortController}>();
  constructor(private repository:ImportRepository,private pick:()=>Promise<string|undefined>,private idle:<T>(run:()=>Promise<T>)=>Promise<T>=run=>run(),private latest?:()=>Promise<{release:string;snapshot:string}>){ }

  private async inspect(source:string,choice:ExternalImportChoice):Promise<Inspection>{
    if(!(await plain(source)).isDirectory())throw Error('Choose a Minecraft game folder, an official launcher folder, or a Prism/MultiMC instance folder.');
    const profiles:Candidate[]=[],warnings:string[]=[],cache=new Map<string,ReturnType<typeof readFiles>>();
    const add=async(input:{id:string;name:string;version:string;loader:ExternalLoader;format:ExternalImportProfile['format'];game:string;metadata:string[];settings:LaunchSettings;notes:string[]})=>{
      const game=path.resolve(input.game),key=game.toLowerCase();let scanned=cache.get(key);if(!scanned){if(cache.size>=16)throw Error('Choose one instance or a folder containing at most 16 game folders.');scanned=readFiles(game);cache.set(key,scanned);}
      const {files,skipped,blocked}=await scanned,notes=[...input.notes];if(skipped)notes.push(`${skipped} private, hidden or unsupported content items were excluded.`);
      const view:ExternalImportProfile={id:input.id,name:input.name,version:versionId(input.version),loader:input.loader,format:input.format,source:game,settings:input.settings,notes,categories:externalContentKinds.map(kind=>({kind,files:files.filter(file=>file.kind===kind).length,bytes:files.filter(file=>file.kind===kind).reduce((sum,file)=>sum+file.bytes,0),...(blocked[kind]?{blocked:blocked[kind]}:{})}))};
      const metadata=[];for(const file of [...new Set(input.metadata)])metadata.push([file,await fingerprint(file)]);
      profiles.push({view,metadata:input.metadata,files,digest:createHash('sha256').update(JSON.stringify({view,metadata,files})).digest('hex')});
    };
    const standardVersion=async(root:string,id:string):Promise<{version:string;loader:ExternalLoader;build:string;metadata:string[];notes:string[]} >=>{
      versionId(id);const metadata:string[]=[],notes:string[]=[];let loader:ExternalLoader='vanilla',build='',current=id;const seen=new Set<string>();
      for(let depth=0;depth<8;depth++){
        if(seen.has(current))throw Error('The source version metadata contains a dependency cycle.');seen.add(current);
        const file=path.join(root,'versions',current,current+'.json');if(!await exists(file))break;
        const data=await json(file);metadata.push(file);
        for(const entry of Array.isArray(data.libraries)?data.libraries:[]){
          const name=entry?.name;if(typeof name!=='string')continue;
          const match=/^(net\.fabricmc:fabric-loader|org\.quiltmc:quilt-loader|net\.minecraftforge:forge|net\.neoforged:neoforge):([^:]+)(?:$|:)/.exec(name);
          if(match){const found:ExternalLoader=match[1].startsWith('net.fabricmc')?'fabric':match[1].startsWith('org.quiltmc')?'quilt':match[1].startsWith('net.neoforged')?'neoforge':'forge';if(loader!=='vanilla'&&loader!==found)throw Error('This installation declares multiple mod loaders. Import its game folder with an explicit loader selection.');loader=found;build=loaderVersion(found==='forge'?match[2].replace(/^\d+\.\d+(?:\.\d+)?-/,''):match[2]);}
        }
        if(typeof data.inheritsFrom==='string'){current=versionId(data.inheritsFrom);continue;}
        if(data.mainClass&&data.mainClass!=='net.minecraft.client.main.Main'&&loader==='vanilla')notes.push('This installation has a custom main class. Its executable components are excluded; the import uses standard Minecraft.');
        break;
      }
      if(!metadata.length){
        const fabric=/^fabric-loader-([\w.+-]+)-(\d+\.\d+(?:\.\d+)?)$/.exec(id),quilt=/^quilt-loader-([\w.+-]+)-(\d+\.\d+(?:\.\d+)?)$/.exec(id),forge=/^(\d+\.\d+(?:\.\d+)?)-forge-?([\w.+-]+)$/i.exec(id);
        if(fabric||quilt){const found=fabric??quilt!;loader=fabric?'fabric':'quilt';build=loaderVersion(found[1]);current=found[2];}else if(forge){loader='forge';current=forge[1];build=loaderVersion(forge[2]);}
        else if(!/^(?:\d|[ab]\d|c\d|inf-|rd-)/i.test(id))throw Error('This custom installation has no readable version metadata. Use the game-folder import with its exact Minecraft version.');
      }
      return {version:current,loader,build,metadata,notes};
    };
    const official=path.join(source,'launcher_profiles.json');
    if(choice.mode==='folder'){
      const version=versionId(choice.version);if(!loaders.includes(choice.loader))throw Error('Choose a supported mod loader.');
      const normalized=await settings({loaderVersion:loaderVersion(choice.loaderVersion)});
      await add({id:'folder',name:label(choice.name,'Imported Minecraft'),version,loader:choice.loader,format:'folder',game:source,metadata:[],...normalized});
    }else if(await exists(official)){
      const data=await json(official);if(!data?.profiles||typeof data.profiles!=='object'||Array.isArray(data.profiles)||Object.keys(data.profiles).length>200)throw Error('The official launcher installation list is invalid or too large.');
      for(const [id,row]of Object.entries(data.profiles) as [string,any][]){try{
        if(!row||typeof row!=='object')continue;let selected=row.lastVersionId;
        if(selected==='latest-release'||selected==='latest-snapshot'){if(!this.latest)throw Error('Connect to Minecraft’s catalog or use the game-folder importer for latest-version aliases.');const latest=await this.latest();selected=selected==='latest-release'?latest.release:latest.snapshot;}
        const resolved=await standardVersion(source,versionId(selected)),game=row.gameDir===undefined?source:row.gameDir;
        if(typeof game!=='string'||!path.isAbsolute(game))throw Error('The installation game folder is unavailable.');
        const normalized=await settings({max:memoryOption(row.javaArgs,'Xmx'),min:memoryOption(row.javaArgs,'Xms'),width:row.resolution?.width,height:row.resolution?.height,loaderVersion:resolved.build});
        await add({id:'official:'+id,name:label(row.name,'Minecraft '+resolved.version),version:resolved.version,loader:resolved.loader,format:'official',game,metadata:[official,...resolved.metadata],settings:normalized.settings,notes:[...normalized.notes,...resolved.notes]});
      }catch(error){warnings.push('Skipped '+label(row?.name,'one installation')+': '+(error instanceof Error?error.message:'Could not inspect the installation.'));}}
    }else{
      let instanceRoots:string[]=[];
      if(await exists(path.join(source,'mmc-pack.json')))instanceRoots=[source];
      else{const root=await exists(path.join(source,'instances'))?path.join(source,'instances'):source;if(!(await plain(root)).isDirectory())throw Error('Choose a supported launcher folder.');const children=await fs.readdir(root,{withFileTypes:true});if(children.length>1000)throw Error('Choose an individual instance from this large folder.');for(const child of children.filter(row=>row.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name))){const candidate=path.join(root,child.name);if(await exists(path.join(candidate,'mmc-pack.json')))instanceRoots.push(candidate);if(instanceRoots.length>16)throw Error('Choose an individual Prism/MultiMC instance or at most 16 instances.');}}
      for(const root of instanceRoots){try{
        const packFile=path.join(root,'mmc-pack.json'),configFile=path.join(root,'instance.cfg'),pack=await json(packFile),config=await cfg(configFile);
        if(pack.formatVersion!==1||!Array.isArray(pack.components)||pack.components.length>80)throw Error('This instance uses an unsupported component manifest.');
        const game=pack.components.find((row:any)=>row?.uid==='net.minecraft');if(!game)throw Error('The instance has no Minecraft version component.');
        const loaderMap:Record<string,ExternalLoader>={'net.fabricmc.fabric-loader':'fabric','org.quiltmc.quilt-loader':'quilt','net.minecraftforge':'forge','net.neoforged':'neoforge'};
        const declared=pack.components.filter((row:any)=>loaderMap[row?.uid]);if(declared.length>1)throw Error('The instance declares multiple mod loaders.');
        const loader:ExternalLoader=declared.length?loaderMap[declared[0].uid]:'vanilla',build=declared.length?loaderVersion(declared[0].version):'';
        const minecraft=await exists(path.join(root,'.minecraft'))?path.join(root,'.minecraft'):path.join(root,'minecraft');
        const normalized=await settings({max:config.get('OverrideMemory')==='true'?config.get('MaxMemAlloc'):undefined,min:config.get('OverrideMemory')==='true'?config.get('MinMemAlloc'):undefined,width:config.get('OverrideWindow')==='true'?config.get('MinecraftWinWidth'):undefined,height:config.get('OverrideWindow')==='true'?config.get('MinecraftWinHeight'):undefined,loaderVersion:build,omitted:pack.components.some((row:any)=>!['net.minecraft','org.lwjgl','org.lwjgl3',...Object.keys(loaderMap)].includes(row?.uid))});
        await add({id:'prism:'+path.relative(source,root).replaceAll('\\','/'),name:label(config.get('name'),path.basename(root)),version:versionId(game.version),loader,format:'prism',game:minecraft,metadata:[packFile,configFile],...normalized});
      }catch(error){warnings.push('Skipped '+label(path.basename(root),'one instance')+': '+(error instanceof Error?error.message:'Could not inspect the instance.'));}}
    }
    if(!profiles.length)throw Error(warnings.length?warnings.slice(0,3).join(' '):'No supported installations were found. Choose an official .minecraft folder or a Prism/MultiMC instance. For Modrinth and other launchers, use Game folder and enter the version and loader shown by that launcher.');
    warnings.push('Each import creates a separate Raichi profile and copies only your selected content. The source launcher and its files remain in place.','Worlds require a readable session.lock; close Minecraft before importing. Accounts, passwords, launcher binaries, command hooks and Java arguments are excluded.','The first launch prepares verified game and loader files. Custom components and per-launcher managed updates must be configured separately.');
    return {profiles,warnings};
  }

  async review(choice:ExternalImportChoice={mode:'detect'}):Promise<ExternalImportReview|undefined>{
    if(!choice||!['detect','folder'].includes(choice.mode))throw Error('Choose a supported import method.');
    if(choice.mode==='folder'){versionId(choice.version);loaderVersion(choice.loaderVersion);if(!loaders.includes(choice.loader)||typeof choice.name!=='string'||!choice.name.trim()||choice.name.length>80)throw Error('Enter an import name, exact Minecraft version and supported loader.');}
    const source=await this.pick();if(!source)return;const inspection=await this.inspect(path.resolve(source),choice),ticket=randomUUID();
    for(const [key,row]of this.reviews)if(!row.controller&&row.expires<Date.now())this.reviews.delete(key);
    if(this.reviews.size>=8)throw Error('Close an earlier import review before choosing another source.');
    this.reviews.set(ticket,{source:path.resolve(source),choice:structuredClone(choice),inspection,expires:Date.now()+15*60_000});
    return {ticket,source:path.resolve(source),profiles:inspection.profiles.map(row=>structuredClone(row.view)),warnings:inspection.warnings};
  }
  async release(input:{ticket:string}){const row=this.reviews.get(input?.ticket);if(row?.controller)row.controller.abort();else this.reviews.delete(input?.ticket);}
  async apply(input:ExternalImportInput):Promise<ExternalImportResult>{
    const review=this.reviews.get(input?.ticket);if(!review||review.expires<Date.now()||review.controller)throw Error('Choose a current launcher import review.');
    if(!Array.isArray(input.kinds)||new Set(input.kinds).size!==input.kinds.length||input.kinds.some(kind=>!externalContentKinds.includes(kind))||typeof input.copyLaunchSettings!=='boolean')throw Error('Choose only the reviewed content categories.');
    const selected=review.inspection.profiles.find(row=>row.view.id===input.profileId);if(!selected)throw Error('Choose one reviewed installation.');
    const controller=new AbortController();review.controller=controller;
    try{return await this.idle(async()=>{
      const fresh=(await this.inspect(review.source,review.choice)).profiles.find(row=>row.view.id===selected.view.id);controller.signal.throwIfAborted();
      if(!fresh||fresh.digest!==selected.digest)throw Error('The source installation changed after review. Review the source again.');
      const files=fresh.files.filter(file=>input.kinds.includes(file.kind)),worlds=[...new Set(files.filter(file=>file.kind==='saves').map(file=>path.join(fresh.view.source,...file.name.split('/').slice(0,2))))];
      if(input.kinds.some(kind=>fresh.view.categories.find(row=>row.kind===kind)?.blocked))throw Error('A selected source category could not be reviewed. Choose available content categories.');
      if(files.length>MODPACK_LIMITS.files||files.reduce((sum,file)=>sum+file.bytes,0)>MODPACK_LIMITS.totalBytes)throw Error('The selected content exceeds 10,000 files or 768 MB. Select fewer categories and import larger content separately.');
      const lease=await acquireWorldSnapshotLeases(worlds);let imported;
      try{imported=await stageImport(path.join(this.repository.directory,'profiles'),fresh.view.name,async stage=>{
        for(const file of files){lease.assertHeld();controller.signal.throwIfAborted();if(await fingerprint(file.source)!==file.digest)throw Error('A selected source file changed after review.');
          const target=below(stage,file.name);await safeDirectory(path.dirname(target));await fs.copyFile(file.source,target,constants.COPYFILE_EXCL);
          if(await fingerprint(target)!==file.digest||await fingerprint(file.source)!==file.digest)throw Error('A source file changed during the import.');}
        lease.assertHeld();controller.signal.throwIfAborted();const after=(await this.inspect(review.source,review.choice)).profiles.find(row=>row.view.id===fresh.view.id);if(after?.digest!==fresh.digest)throw Error('The source installation changed while copying.');
      },controller.signal);}finally{await lease.release();}
      let profile;try{
        profile=await this.repository.registerImportedProfile({name:fresh.view.name,version:fresh.view.version,loader:fresh.view.loader,loaderVersion:fresh.view.settings.loaderVersion,...imported});
        profile=await this.repository.updateProfile(profile.id,{independentSettings:true,importNotes:fresh.view.notes,...(input.copyLaunchSettings?{launch:{...fresh.view.settings,playerName:profile.launch?.playerName??''}}:{})});
      }catch(error){throw Error('Verified imported files are preserved at '+imported.gameDirectory+'. '+(error instanceof Error?error.message:'Profile registration failed.'));}
      this.reviews.delete(input.ticket);return {profile,files:files.length,bytes:files.reduce((sum,file)=>sum+file.bytes,0),notes:fresh.view.notes};
    });}finally{review.controller=undefined;}
  }
  close(){for(const row of this.reviews.values())row.controller?.abort();this.reviews.clear();}
}
