import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {safeDirectory,type Fetcher} from './game/files';
import type {Profile} from '../src/shared/contracts';
import type {ModpackFormat,ModpackReviewFile,ModpackContentKind,ImportedModpack} from '../src/shared/modpacks';
import {MODPACK_LIMITS,Names,below,contentPath,extract,fingerprint,folded,inspectZip,plain,readJson,relative,scanPrivate,stageImport,writeModpack,type SafeZip} from './modpacks-io';
import {acquireWorldSnapshotLeases,type WorldLease} from './world-lock';

type Metadata={name:string;version:string;loader:string;loaderVersion:string;summary:string};
export type PackFile={path:string;bytes:number;mode:ModpackReviewFile['mode'];kind:string;downloads?:string[];sha1?:string;sha512?:string;archiveName?:string;source?:string;digest?:string};
export interface PackInspection extends Metadata {format:ModpackFormat;files:PackFile[];bytes:number;warnings:string[];blockedReason?:string;zip?:SafeZip;folder?:string;fingerprint:string}
export type PackProgress=(stage:string,completed:number,total:number,downloadedBytes:number,totalBytes:number)=>void;
const sourceHosts=new Set(['cdn.modrinth.com','github.com','raw.githubusercontent.com','gitlab.com']);
const redirectHosts=new Set([...sourceHosts,'release-assets.githubusercontent.com','objects.githubusercontent.com','codeload.github.com']);
const curseHosts=new Set(['edge.forgecdn.net','mediafilez.forgecdn.net','media.forgecdn.net']);
const obj=(value:unknown):value is Record<string,any>=>!!value&&typeof value==='object'&&!Array.isArray(value);
function label(value:unknown,fallback?:string){if(typeof value!=='string'||!value.trim()||value.length>80||/[\x00-\x1f\x7f]/.test(value)){if(fallback)return fallback;throw new Error('The modpack has an invalid name.');}return value.trim();}
function version(value:unknown){if(typeof value!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{0,79}$/.test(value))throw new Error('The modpack has an invalid Minecraft or loader version.');return value;}
function size(value:unknown){if(!Number.isSafeInteger(value)||Number(value)<0||Number(value)>MODPACK_LIMITS.fileBytes)throw new Error('The modpack has an invalid or oversized file.');return Number(value);}
export function downloadURL(value:unknown,redirect=false,curse=false){
  if(typeof value!=='string'||value.length>4096||/[^\x21-\x7e]|[\\<>"`{}|^]/.test(value)||/%(?![a-f\d]{2})|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value))throw new Error('The modpack has an invalid download address.');let url:URL;try{url=new URL(value);}catch{throw new Error('The modpack has an invalid download address.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||!(curse?curseHosts:redirect?redirectHosts:sourceHosts).has(url.hostname))throw new Error('The modpack download host is not approved. Allowed hosts are Modrinth, GitHub and GitLab.');return url.href;
}
function dependencies(input:unknown):Pick<Metadata,'version'|'loader'|'loaderVersion'>{
  if(!obj(input)||typeof input.minecraft!=='string')throw new Error('The modpack is missing a Minecraft dependency.');const known=new Map([['fabric-loader','fabric'],['quilt-loader','quilt'],['forge','forge'],['neoforge','neoforge']]),unknown=Object.keys(input).filter(key=>key!=='minecraft'&&!known.has(key));if(unknown.length)throw new Error('Unsupported modpack dependencies: '+unknown.join(', ')+'.');const loaders=Object.keys(input).filter(key=>known.has(key));if(loaders.length>1)throw new Error('This pack requires multiple loaders, which cannot be represented safely.');return {version:version(input.minecraft),loader:loaders.length?known.get(loaders[0])!:'vanilla',loaderVersion:loaders.length?version(input[loaders[0]]):''};
}
function baseMetadata(value:any):Metadata{return {name:label(value.name),summary:typeof value.summary==='string'?value.summary.slice(0,2000):'',...dependencies(value.dependencies)};}
function totals(files:PackFile[]){let total=0;if(files.length>MODPACK_LIMITS.files)throw new Error('The modpack contains too many content files.');for(const row of files){total+=row.bytes;if(total>MODPACK_LIMITS.totalBytes)throw new Error('The modpack exceeds its total content limit.');}return total;}
function overrides(zip:SafeZip,files:PackFile[],prefix='overrides',mrpack=true){
  const layers=new Map<string,PackFile>(),names=new Names();for(const file of files){names.add(file.path);layers.set(folded(file.path),file);}
  // Layer order is specified by Modrinth: common overrides first, then client overrides.
  for(const layer of mrpack?[prefix,'client-overrides']:[prefix]){
    const layerNames=new Names();for(const row of zip.entries){if(row.name.endsWith('/')||!row.name.startsWith(layer+'/'))continue;const name=row.name.slice(layer.length+1);contentPath(name);layerNames.add(name);const existing=layers.get(folded(name));if(existing&&existing.path!==name)throw new Error('Override layers contain case-colliding paths.');if(!existing)names.add(name);layers.set(folded(name),{path:name,bytes:row.size,mode:'override',kind:name.split('/')[0],archiveName:row.name});}
  }return [...layers.values()];
}
export async function inspectModrinth(file:string,signal?:AbortSignal):Promise<PackInspection>{
  const zip=await inspectZip(file,signal),value=await readJson(zip,'modrinth.index.json');if(!obj(value)||value.formatVersion!==1||value.game!=='minecraft'||typeof value.versionId!=='string'||!value.versionId||value.versionId.length>200||!Array.isArray(value.files)||value.files.length>MODPACK_LIMITS.files)throw new Error('This is not a supported Modrinth format 1 Minecraft pack.');
  const metadata=baseMetadata(value),names=new Names(),files:PackFile[]=[];let serverOverrides=0;
  for(const row of value.files){
    if(!obj(row))throw new Error('The modpack contains an invalid file record.');contentPath(row.path);names.add(row.path);if(!obj(row.hashes)||typeof row.hashes.sha1!=='string'||!/^[a-fA-F0-9]{40}$/.test(row.hashes.sha1)||typeof row.hashes.sha512!=='string'||!/^[a-fA-F0-9]{128}$/.test(row.hashes.sha512)||!Array.isArray(row.downloads)||!row.downloads.length||row.downloads.length>16)throw new Error('Every Modrinth file needs SHA-1, SHA-512 and approved HTTPS downloads.');
    let mode:PackFile['mode']='required';if(row.env!==undefined){if(!obj(row.env)||!['required','optional','unsupported'].includes(row.env.client)||!['required','optional','unsupported'].includes(row.env.server))throw new Error('A modpack file has invalid client/server environment rules.');mode=row.env.client;}
    files.push({path:row.path,bytes:size(row.fileSize),mode,kind:row.path.split('/')[0],downloads:row.downloads.map((url:unknown)=>downloadURL(url)),sha1:row.hashes.sha1.toLowerCase(),sha512:row.hashes.sha512.toLowerCase()});
  }
  for(const entry of zip.entries){if(entry.name==='modrinth.index.json'||entry.name==='overrides/'||entry.name==='client-overrides/'||entry.name==='server-overrides/'||entry.name.startsWith('overrides/')||entry.name.startsWith('client-overrides/'))continue;if(entry.name.startsWith('server-overrides/')){if(!entry.name.endsWith('/'))serverOverrides++;continue;}throw new Error('The Modrinth pack contains an unexpected root entry.');}
  const resolved=overrides(zip,files),warnings:string[]=[];if(serverOverrides)warnings.push(serverOverrides+' dedicated-server override files will be skipped.');const unsupported=resolved.filter(row=>row.mode==='unsupported').length;if(unsupported)warnings.push(unsupported+' files marked unsupported on the client will be skipped.');warnings.push('Minecraft and the exact loader build are prepared by normal launch checks.');
  return {...metadata,format:'modrinth',zip,files:resolved,bytes:totals(resolved),warnings,fingerprint:zip.digest};
}
async function boundedJson(response:Response){if(!response.ok||!response.body)throw new Error('The CurseForge API could not resolve this pack ('+response.status+').');const reader=response.body.getReader(),chunks:Buffer[]=[];let bytes=0;try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>MODPACK_LIMITS.manifestBytes)throw new Error('The provider response is too large.');chunks.push(Buffer.from(next.value));}}finally{await reader.cancel().catch(()=>{});}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Error('The provider response is invalid JSON.');}}
export async function inspectCurseForge(file:string,apiKey:string|undefined,fetcher:Fetcher=fetch,signal?:AbortSignal):Promise<PackInspection>{
  const zip=await inspectZip(file,signal),value=await readJson(zip,'manifest.json');if(!obj(value)||value.manifestType!=='minecraftModpack'||value.manifestVersion!==1||!obj(value.minecraft)||!Array.isArray(value.minecraft.modLoaders)||!Array.isArray(value.files)||value.files.length>MODPACK_LIMITS.files)throw new Error('This is not a supported CurseForge Minecraft manifest.');
  const primary=value.minecraft.modLoaders.filter((row:any)=>obj(row)&&row.primary===true);if(primary.length>1||!primary.length&&value.minecraft.modLoaders.length>1)throw new Error('Choose a pack with one explicit primary loader.');const selected=primary[0]??value.minecraft.modLoaders[0];let dep:any={minecraft:version(value.minecraft.version)};if(selected){if(!obj(selected)||typeof selected.id!=='string')throw new Error('Invalid CurseForge loader.');const match=/^(forge|neoforge|fabric|quilt)-(.+)$/.exec(selected.id);if(!match)throw new Error('This CurseForge loader is unsupported.');dep[match[1]==='fabric'?'fabric-loader':match[1]==='quilt'?'quilt-loader':match[1]]=match[2];}
  const metadata:Metadata={name:label(value.name),summary:'CurseForge manifest import',...dependencies(dep)},files:PackFile[]=[],ids=new Set<string>();let overrideRoot='overrides';if(value.overrides!==undefined){relative(value.overrides);if(value.overrides.includes('/'))throw new Error('The CurseForge override folder must be at the archive root.');overrideRoot=value.overrides;}
  for(const entry of zip.entries)if(entry.name!=='manifest.json'&&entry.name!=='modlist.html'&&entry.name!==overrideRoot+'/'&&!entry.name.startsWith(overrideRoot+'/'))throw new Error('The CurseForge archive contains an unexpected root entry.');
  for(const row of value.files){
    signal?.throwIfAborted();
    if(!obj(row)||!Number.isSafeInteger(row.projectID)||row.projectID<1||!Number.isSafeInteger(row.fileID)||row.fileID<1||typeof row.required!=='boolean')throw new Error('Invalid CurseForge project/file record.');const id=row.projectID+':'+row.fileID;if(ids.has(id))throw new Error('Duplicate CurseForge project/file record.');ids.add(id);
    if(!apiKey){files.push({path:'mods/curseforge-'+row.projectID+'-'+row.fileID+'.jar',bytes:0,mode:row.required?'required':'optional',kind:'mods'});continue;}
    const timeout=AbortSignal.timeout(30000),data=await boundedJson(await fetcher('https://api.curseforge.com/v1/mods/'+row.projectID+'/files/'+row.fileID,{headers:{'x-api-key':apiKey,Accept:'application/json'},redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout})),resolved=data?.data;
    if(!obj(resolved)||resolved.id!==row.fileID||resolved.modId!==row.projectID||resolved.isAvailable!==true||typeof resolved.fileName!=='string'||!Array.isArray(resolved.hashes))throw new Error('CurseForge did not return an available matching file.');if(!/^[^/\\]+\.jar$/i.test(resolved.fileName))throw new Error('This CurseForge manifest includes a non-JAR provider file. This importer currently supports CurseForge Java mod JARs and bundled overrides. Export a Modrinth pack for other content.');const name='mods/'+resolved.fileName;contentPath(name);const hash=resolved.hashes.find((hash:any)=>obj(hash)&&hash.algo===1&&typeof hash.value==='string'&&/^[a-fA-F0-9]{40}$/.test(hash.value));if(!hash||!resolved.downloadUrl)throw new Error('A CurseForge file is unavailable to third-party launchers or lacks its SHA-1. Use its author-approved manual download.');files.push({path:name,bytes:size(resolved.fileLength),mode:row.required?'required':'optional',kind:'mods',downloads:[downloadURL(resolved.downloadUrl,false,true)],sha1:hash.value.toLowerCase()});
  }
  const resolved=overrides(zip,files,overrideRoot,false),names=new Names();for(const row of resolved)names.add(row.path);
  return {...metadata,format:'curseforge',zip,files:resolved,bytes:totals(resolved),warnings:['Downloads require a developer API key and provider permission. Account and launcher settings are excluded.'],blockedReason:!apiKey&&value.files.length?'CurseForge downloads need your own authorized API key. Set RAICHI_CURSEFORGE_API_KEY for the launcher, restart, and review this archive again. No files have been imported.':undefined,fingerprint:zip.digest};
}
const prismLoaders=new Map([['net.fabricmc.fabric-loader','fabric'],['org.quiltmc.quilt-loader','quilt'],['net.minecraftforge','forge'],['net.neoforged','neoforge']]);
const prismInfrastructure=new Set(['net.minecraft','org.lwjgl','org.lwjgl3','org.lwjgl2','net.fabricmc.intermediary']);
const choices:ModpackContentKind[]=['mods','resourcepacks','shaderpacks','config','saves'];
async function smallFile(file:string,max=MODPACK_LIMITS.manifestBytes){const stat=await plain(file);if(!stat.isFile()||stat.size>max)throw new Error('An instance metadata file exceeds its limit.');const bytes=await fs.readFile(file);if(bytes.length!==stat.size||bytes.toString('utf8').includes('\ufffd'))throw new Error('Instance metadata must be a stable UTF-8 file.');return bytes;}
export async function inspectPrism(folder:string,signal?:AbortSignal):Promise<PackInspection>{
  signal?.throwIfAborted();
  if(!(await plain(folder)).isDirectory())throw new Error('Choose a Prism or MultiMC instance folder.');const packBytes=await smallFile(path.join(folder,'mmc-pack.json')),cfg=await smallFile(path.join(folder,'instance.cfg'));let value:any;try{value=JSON.parse(packBytes.toString('utf8'));}catch{throw new Error('The instance component list is invalid.');}if(!obj(value)||value.formatVersion!==1||!Array.isArray(value.components)||value.components.length>32)throw new Error('This instance component format is unsupported.');const enabled=value.components.filter((row:any)=>obj(row)&&row.disabled!==true),ids=new Set<string>();for(const row of enabled){if(typeof row.uid!=='string'||ids.has(row.uid)||!prismLoaders.has(row.uid)&&!prismInfrastructure.has(row.uid))throw new Error('Custom, duplicate or unsupported instance components cannot be translated.');ids.add(row.uid);}
  const game=enabled.find((row:any)=>row.uid==='net.minecraft'),loaders=enabled.filter((row:any)=>prismLoaders.has(row.uid));if(!game||loaders.length>1)throw new Error('The instance needs Minecraft and at most one supported loader.');const metadata:Metadata={name:label(/^name=(.*)$/m.exec(cfg.toString('utf8').replaceAll('\r',''))?.[1],path.basename(folder).slice(0,80)),version:version(game.version),loader:loaders.length?prismLoaders.get(loaders[0].uid)!:'vanilla',loaderVersion:loaders.length?version(loaders[0].version):'',summary:'Local Prism / MultiMC instance copy'};
  if(await fs.lstat(path.join(folder,'patches')).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;}))throw new Error('This instance contains custom launch patches. Export a standard Modrinth pack instead.');
  const games:string[]=[];for(const name of ['.minecraft','minecraft'])if(await fs.lstat(path.join(folder,name)).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;}))games.push(path.join(folder,name));if(games.length!==1)throw new Error('The instance must contain exactly one minecraft or .minecraft game folder.');const gameFolder=games[0];await plain(gameFolder);const files:PackFile[]=[],names=new Names();let visited=0;
  async function visit(name:string){signal?.throwIfAborted();relative(name);if(++visited>MODPACK_LIMITS.files*2)throw new Error('The instance contains too many files or folders.');const source=below(gameFolder,name),stat=await plain(source);if(stat.isDirectory()){for await(const entry of await fs.opendir(source))await visit(name+'/'+entry.name);return;}if(name.startsWith('saves/')&&path.posix.basename(name)==='session.lock')return;if(!stat.isFile())throw new Error('Special instance files cannot be imported.');contentPath(name,true);names.add(name);files.push({path:name,bytes:size(stat.size),mode:'optional',kind:name.split('/')[0],source,digest:await fingerprint(source,signal)});if(files.length>MODPACK_LIMITS.files)throw new Error('The instance contains too many files.');totals(files);}
  for(const kind of choices)if(await fs.lstat(path.join(gameFolder,kind)).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;}))await visit(kind);
  return {...metadata,format:'prism',folder,files,bytes:totals(files),warnings:['Choose each content category to copy. Worlds start unchecked. Accounts, Java settings, commands, binaries and launcher settings are excluded.','Close the source launcher and Minecraft before copying. World copies require an existing session.lock for a protected, read-only snapshot; open and close the source world once if its lock is missing.'],fingerprint:createHash('sha256').update(packBytes).update(cfg).update(JSON.stringify(files)).digest('hex')};
}
export function inspectPack(format:ModpackFormat,source:string,options:{apiKey?:string;fetcher?:Fetcher;signal?:AbortSignal}={}){return format==='modrinth'?inspectModrinth(source,options.signal):format==='curseforge'?inspectCurseForge(source,options.apiKey,options.fetcher,options.signal):inspectPrism(source,options.signal);}
async function download(row:PackFile,target:string,format:ModpackFormat,signal:AbortSignal,fetcher:Fetcher,progress:(bytes:number)=>void){
  let failed=false;for(const source of row.downloads??[]){signal.throwIfAborted();let downloaded=0;const handle=await fs.open(target,'wx');try{
    let url=downloadURL(source,false,format==='curseforge'),response:Response|undefined;for(let n=0;n<=5;n++){response=await fetcher(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(180000)]),headers:{'User-Agent':'Raichi-Launcher/2 modpack-import'}});if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await response.body?.cancel().catch(()=>{});if(!location||n===5)throw new Error('Too many modpack download redirects.');url=downloadURL(new URL(location,url).href,true,format==='curseforge');continue;}break;}
    if(!response?.ok||!response.body)throw new Error('A modpack file could not be downloaded.');const declared=response.headers.get('content-length');if(declared&&Number(declared)!==row.bytes)throw new Error('A modpack download has an unexpected size.');const sha1=createHash('sha1'),sha512=createHash('sha512'),reader=response.body.getReader(),abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});try{while(true){signal.throwIfAborted();const next=await reader.read();signal.throwIfAborted();if(next.done)break;downloaded+=next.value.byteLength;if(downloaded>row.bytes)throw new Error('A modpack download exceeded its declared size.');const bytes=Buffer.from(next.value);sha1.update(bytes);sha512.update(bytes);await handle.writeFile(bytes);progress(bytes.length);}}finally{signal.removeEventListener('abort',abort);await reader.cancel().catch(()=>{});}
    if(downloaded!==row.bytes||row.sha1&&sha1.digest('hex')!==row.sha1||row.sha512&&sha512.digest('hex')!==row.sha512)throw new Error('A modpack download failed its size or hash checks.');await handle.sync();return;
  }catch(error){failed=true;if(signal.aborted)throw error;}finally{await handle.close();if(failed){await fs.rm(target,{force:true});progress(-downloaded);failed=false;}}}
  throw new Error('No approved download passed the size and hash checks for '+row.path+'.');
}
export async function importPack(inspection:PackInspection,source:string,root:string,name:string,optionalPaths:string[],contentKinds:ModpackContentKind[],signal:AbortSignal,progress:PackProgress,fetcher:Fetcher=fetch,apiKey?:string):Promise<ImportedModpack>{
  signal.throwIfAborted();
  const optional=new Set(optionalPaths),kinds=new Set(contentKinds),leases:WorldLease[]=[];
  for(const kind of kinds)if(!choices.includes(kind))throw new Error('Choose only reviewed content categories.');
  try{
    // Hold read-only source leases through verification and the final folder commit.
    // A per-file checksum alone cannot make a multi-file world snapshot consistent.
    if(inspection.format==='prism'&&kinds.has('saves')){
      const worlds=new Set<string>();
      for(const row of inspection.files.filter(file=>file.kind==='saves'&&file.source)){
        const parts=row.path.split('/');let world=row.source!;
        for(const _part of parts.slice(2))world=path.dirname(world);
        worlds.add(world);
      }
      for(const world of worlds){signal.throwIfAborted();await plain(world);}
      leases.push(await acquireWorldSnapshotLeases([...worlds]));
    }
    const fresh=await inspectPack(inspection.format,source,{apiKey,fetcher,signal});
    if(fresh.fingerprint!==inspection.fingerprint||JSON.stringify(fresh.files)!==JSON.stringify(inspection.files))throw new Error('The selected pack changed after review. Choose it again.');
    if(fresh.blockedReason)throw new Error(fresh.blockedReason);
    for(const name of optional)if(!fresh.files.some(row=>row.path===name&&row.mode==='optional'))throw new Error('Choose only reviewed optional files.');
    const selected=fresh.files.filter(row=>row.mode!=='unsupported'&&(fresh.format==='prism'?kinds.has(row.kind as ModpackContentKind):row.mode!=='optional'||optional.has(row.path))),totalBytes=selected.reduce((sum,row)=>sum+row.bytes,0);
    let completed=0,downloadedBytes=0;progress('Preparing a private game folder',0,selected.length,0,totalBytes);
    const result=await stageImport(root,name,async stage=>{
      for(const row of selected){
        signal.throwIfAborted();for(const lease of leases)lease.assertHeld();
        const target=below(stage,row.path);await safeDirectory(path.dirname(target));progress('Copying '+row.path,completed,selected.length,downloadedBytes,totalBytes);
        if(row.archiveName)await extract(fresh.zip!,fresh.zip!.entries.find(entry=>entry.name===row.archiveName)!,target,row.path,signal);
        else if(row.source){if(await fingerprint(row.source,signal)!==row.digest)throw new Error('A selected source file changed. Review the instance again.');await fs.copyFile(row.source,target,1);if(await fingerprint(target,signal)!==row.digest||await fingerprint(row.source,signal)!==row.digest)throw new Error('A selected source file changed during copying.');if(/^(?:config|defaultconfigs|kubejs|scripts)\//.test(row.path))scanPrivate(await fs.readFile(target),row.path);}
        else {progress('Downloading '+row.path,completed,selected.length,downloadedBytes,totalBytes);await download(row,target,fresh.format,signal,fetcher,bytes=>{downloadedBytes+=bytes;progress('Downloading '+row.path,completed,selected.length,downloadedBytes,totalBytes);});}
        completed++;progress('Verified '+row.path,completed,selected.length,downloadedBytes,totalBytes);
      }
      if(fresh.zip&&await fingerprint(source,signal)!==fresh.fingerprint)throw new Error('The pack changed during import.');
      if(fresh.format==='prism'){
        const final=await inspectPrism(source,signal);
        if(final.fingerprint!==fresh.fingerprint)throw new Error('The source instance changed during copying. Review it again.');
      }
      for(const lease of leases)lease.assertHeld();
    },signal);
    return {name,version:fresh.version,loader:fresh.loader,loaderVersion:fresh.loaderVersion,...result};
  }finally{for(const lease of leases.reverse())await lease.release();}
}
export async function exportModrinthPack(profile:Profile,destination:string,selectedPaths:string[]){
  const name=label(profile.name),deps:Record<string,string>={minecraft:version(profile.version)},loader=profile.loader.toLowerCase();if(loader!=='vanilla'){const key=loader==='fabric'?'fabric-loader':loader==='quilt'?'quilt-loader':loader;if(!['forge','neoforge','fabric-loader','quilt-loader'].includes(key))throw new Error('This loader cannot be exported as a Modrinth pack.');if(!profile.launch?.loaderVersion)throw new Error('Choose the exact loader build in profile settings before exporting a Modrinth pack.');deps[key]=version(profile.launch.loaderVersion);}
  if(selectedPaths.length>MODPACK_LIMITS.files)throw new Error('Too many selected files.');const names=new Names(),sources:{path:string;source:string;digest:string}[]=[];let bytes=0;for(const name of selectedPaths){contentPath(name);names.add(name);const source=below(profile.gameDirectory,name),stat=await plain(source);if(!stat.isFile())throw new Error('Select regular content files only.');bytes+=size(stat.size);if(bytes>MODPACK_LIMITS.totalBytes)throw new Error('The selected content exceeds the pack size limit.');sources.push({path:name,source,digest:await fingerprint(source)});}
  // A valid self-contained mrpack: deliberately selected local content is stored as overrides.
  await writeModpack(destination,{formatVersion:1,game:'minecraft',versionId:'local-export-1',name,summary:'Explicitly selected local content exported from Raichi',files:[],dependencies:deps},sources);return {saved:true,files:sources.length};
}
