import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import type {Repository} from './repository';
import type {ResourcePackOrderItem,ResourcePackOrderList} from '../src/shared/resource-pack-order';
import {zipEntries,zipRead} from './game/zip';
import {safeDirectory} from './game/files';
import {readLocalContentIcon} from './content/local-icons';

const run=promisify(execFile),hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const LIMITS={options:2_000_000,packs:2000,selections:4000,metadata:256_000};
type Identity={dev:number;ino:number;size:number;mtimeMs:number;ctimeMs:number};
const identity=(stat:Identity):Identity=>({dev:stat.dev,ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs});
const equal=(a:Identity|undefined,b:Identity|undefined)=>a===undefined?b===undefined:b!==undefined&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const key=(directory:string)=>path.resolve(directory).normalize('NFC').toLowerCase();
const queues=new Map<string,Promise<unknown>>();
const message='Close every Minecraft session and finish preparing games before saving resource-pack order.';
function validName(name:string){return !!name&&name!=='.'&&name!=='..'&&name.length<240&&!/[\\/:\x00-\x1f\x7f]/.test(name);}

/** Read only JVM metadata, never return or log process arguments. A query failure blocks writes. */
export async function externalMinecraftRunning():Promise<boolean>{
  if(process.platform!=='win32')throw new Error('External Minecraft activity cannot be checked on this operating system.');
  const script="$ErrorActionPreference='Stop';$active=$false;Get-CimInstance Win32_Process -Filter \"Name='java.exe' OR Name='javaw.exe'\" | ForEach-Object { if([string]::IsNullOrWhiteSpace($_.CommandLine)){throw 'JVM activity could not be confirmed.'};if($_.CommandLine -match '(?i)(net\\.minecraft\\.client\\.main\\.Main|net\\.minecraft\\.launchwrapper\\.Launch|net\\.fabricmc\\.loader\\..*(KnotClient|Knot)|org\\.quiltmc\\.loader\\..*KnotClient|cpw\\.mods\\.(modlauncher|bootstraplauncher)|--gameDir(?:\\s|=)|-Dminecraft\\.client\\.jar=)'){$active=$true} };if($active){'active'}else{'idle'}";
  try{const {stdout}=await run('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12_000,maxBuffer:1024,encoding:'utf8'});const result=stdout.trim();if(result!=='active'&&result!=='idle')throw new Error('Unexpected process state.');return result==='active';}
  catch{throw new Error('Windows could not check whether Minecraft is running. Close Minecraft and try again before saving.');}
}

async function plain(target:string){
  if(!path.isAbsolute(target)||target.length>4096||/[\x00-\x1f]/.test(target))throw new Error('Choose a regular Minecraft folder.');
  const absolute=path.resolve(target),root=path.parse(absolute).root;let current=root,last=await fs.lstat(root);
  for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){current=path.join(current,part);last=await fs.lstat(current);if(last.isSymbolicLink()||current!==absolute&&!last.isDirectory())throw new Error('Resource-pack settings do not follow links or junctions.');}
  return last;
}
async function optional(target:string){try{return await plain(target);}catch(error:any){if(error?.code==='ENOENT')return undefined;throw error;}}
async function bounded(target:string,limit:number){const stat=await plain(target);if(!stat.isFile()||stat.size>limit)throw new Error(path.basename(target)+' is not a regular file within its size limit.');const handle=await fs.open(target,'r');try{const opened=await handle.stat();if(!equal(identity(stat),identity(opened)))throw new Error('A settings or pack file changed while it was opened.');const bytes=await handle.readFile();if(bytes.length>limit||!equal(identity(opened),identity(await handle.stat()))||!equal(identity(opened),identity(await plain(target))))throw new Error('A settings or pack file changed while it was read.');return {bytes,identity:identity(opened)};}finally{await handle.close();}}
function utf8(bytes:Buffer){try{const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);if(text.includes('\0'))throw new Error('NUL');return text;}catch{throw new Error('options.txt or pack metadata contains unsupported text encoding. The original file was preserved.');}}
type Line={text:string;ending:string};
function lines(text:string):Line[]{const result:Line[]=[];const pattern=/([^\r\n]*)(\r\n|\n|\r|$)/g;for(const match of text.matchAll(pattern)){if(!match[0])break;result.push({text:match[1],ending:match[2]});}return result;}
function parseOptions(bytes:Buffer){
  const text=utf8(bytes),bom=text.startsWith('\ufeff'),rows=lines(bom?text.slice(1):text),locations:number[]=[];
  rows.forEach((row,index)=>{if(row.text.startsWith('resourcePacks:'))locations.push(index);});
  if(locations.length>1)throw new Error('options.txt has duplicate resourcePacks entries. Resolve them in Minecraft before saving.');
  let selected:string[]=[];if(locations.length){let parsed:unknown;try{parsed=JSON.parse(rows[locations[0]].text.slice('resourcePacks:'.length));}catch{throw new Error('The resourcePacks selection in options.txt is not valid JSON. The original file was preserved.');}if(!Array.isArray(parsed)||parsed.length>LIMITS.selections||parsed.some(item=>typeof item!=='string'||item.length>4096||/[\x00-\x1f]/.test(item)))throw new Error('options.txt has an unsupported resource-pack selection. The original file was preserved.');selected=parsed;}
  return {rows,bom,location:locations[0],selected};
}
function replaceSelection(parsed:ReturnType<typeof parseOptions>,selected:string[]){
  const rows=parsed.rows.map(row=>({...row})),line='resourcePacks:'+JSON.stringify(selected);
  if(parsed.location!==undefined)rows[parsed.location].text=line;
  else{const ending=rows.find(row=>row.ending)?.ending??'\n';if(rows.length&&!rows[rows.length-1].ending)rows[rows.length-1].ending=ending;rows.push({text:line,ending});}
  return Buffer.from((parsed.bom?'\ufeff':'')+rows.map(row=>row.text+row.ending).join(''),'utf8');
}
function metadata(bytes:Buffer){const value=JSON.parse(utf8(bytes).replace(/^\ufeff/,''));if(!value?.pack||typeof value.pack!=='object'||Array.isArray(value.pack)||!Object.hasOwn(value.pack,'description')||(!Object.hasOwn(value.pack,'pack_format')&&!Object.hasOwn(value.pack,'min_format')))throw new Error('pack.mcmeta needs pack metadata with a format and description.');const format=value.pack.min_format??value.pack.pack_format,parts=Array.isArray(format)?format:[format];if(parts.length<1||parts.length>2||parts.some(part=>!Number.isSafeInteger(part)||part<0||part>1_000_000))throw new Error('pack.mcmeta has an invalid resource-pack format.');if(typeof value.pack.description!=='string'&&(!value.pack.description||typeof value.pack.description!=='object'))throw new Error('pack.mcmeta has an invalid description.');return hash(bytes);}
type Installed={name:string;identity:Identity;fingerprint:string;valid:boolean;issue?:string};

/** Changes only options.txt's resourcePacks JSON value. Call saves inside the launcher's file-change guard. */
export class ResourcePackOrder {
  constructor(private readonly repository:Pick<Repository,'directory'|'profile'>,private readonly changed:()=>void=()=>{},private readonly busy:()=>boolean=()=>false,private readonly externalActive:()=>Promise<boolean>=externalMinecraftRunning){}
  private task<T>(directory:string,operation:()=>Promise<T>):Promise<T>{const id=key(directory),current=queues.get(id)??Promise.resolve(),next=current.then(operation);queues.set(id,next);void next.catch(()=>{}).finally(()=>{if(queues.get(id)===next)queues.delete(id);});return next;}
  private async assertIdle(){if(this.busy())throw new Error(message);if(await this.externalActive())throw new Error(message);if(this.busy())throw new Error(message);}
  private async read(profileId:string){
    const profile=this.repository.profile(profileId),directory=path.resolve(profile.gameDirectory),root=await optional(directory);if(root&&!root.isDirectory())throw new Error('Choose a regular Minecraft game folder.');
    const options=path.join(directory,'options.txt'),stat=await optional(options);if(stat&&!stat.isFile())throw new Error('options.txt is not a regular file. The original was preserved.');const original=stat?await bounded(options,LIMITS.options):{bytes:Buffer.alloc(0),identity:undefined},parsed=parseOptions(original.bytes),folder=path.join(directory,'resourcepacks'),folderStat=await optional(folder);if(folderStat&&!folderStat.isDirectory())throw new Error('The resourcepacks location is not a regular folder.');
    const names=folderStat?(await fs.readdir(folder)).sort((a,b)=>a<b?-1:a>b?1:0):[];if(names.length>LIMITS.packs)throw new Error('There are too many resource-pack entries to edit safely.');const installed:Installed[]=[],inventory:string[]=[];
    for(const name of names){if(!validName(name))continue;const file=path.join(folder,name),before=await fs.lstat(file);inventory.push(name+':'+JSON.stringify(identity(before))+':'+before.isSymbolicLink());if(before.isSymbolicLink()||!before.isDirectory()&&(!before.isFile()||!name.toLowerCase().endsWith('.zip')))continue;let valid=true,issue:string|undefined,fingerprint='';try{await plain(file);if(before.isDirectory())fingerprint=metadata((await bounded(path.join(file,'pack.mcmeta'),LIMITS.metadata)).bytes);else{const entries=await zipEntries(file),entry=entries.find(row=>row.name==='pack.mcmeta');if(!entry)throw new Error('The ZIP has no pack.mcmeta at its root.');fingerprint=metadata(await zipRead(file,entry,LIMITS.metadata));}if(!equal(identity(before),identity(await plain(file))))throw new Error('This pack changed during inspection.');}catch(error){valid=false;issue=error instanceof Error?error.message:'Pack metadata could not be read.';fingerprint='invalid:'+issue;}
      installed.push({name,identity:identity(before),fingerprint,valid,issue});inventory.push(name+':'+fingerprint);
    }
    const revision=hash(JSON.stringify({directory,root:root&&[root.dev,root.ino],options:original.identity,bytes:hash(original.bytes),folder:folderStat&&[folderStat.dev,folderStat.ino],inventory}));return {profileId,directory,options,original,parsed,installed,revision};
  }
  private items(state:Awaited<ReturnType<ResourcePackOrder['read']>>){
    const byName=new Map(state.installed.map(row=>[row.name,row])),count=new Map<string,number>();
    const isBuiltin=(reference:string)=>reference==='vanilla'||reference==='programmer_art'||reference==='high_contrast'||reference.startsWith('builtin/')||reference==='fabric'||reference.startsWith('fabric:')||reference.startsWith('mod/')||reference.startsWith('mod:');
    const local=(reference:string)=>isBuiltin(reference)?undefined:byName.get(reference.startsWith('file/')?reference.slice(5):reference);
    for(const reference of state.parsed.selected){const pack=local(reference);if(pack)count.set(pack.name,(count.get(pack.name)??0)+1);}
    const selected=state.parsed.selected.map<ResourcePackOrderItem>((reference,index)=>{const pack=local(reference),duplicate=pack&&(count.get(pack.name)??0)>1,builtin=isBuiltin(reference);return {id:'selected:'+index+':'+hash(reference).slice(0,16),name:pack?.name??reference,reference,kind:pack?'installed':builtin?'builtin':'missing',editable:!!pack&&pack.valid&&!duplicate,selected:true,issue:duplicate?'Duplicate selection preserved. Resolve duplicate entries in Minecraft before editing this pack.':pack?.issue??(!pack?(builtin?'Built-in selection kept unchanged.':'This selection is not an installed local pack and will be kept unchanged.'):undefined)};}).reverse();
    const selectedNames=new Set(state.parsed.selected.flatMap(reference=>{const row=local(reference);return row?[row.name]:[];})),rawStyle=state.parsed.selected.some(reference=>!reference.startsWith('file/')&&!!local(reference))&&!state.parsed.selected.some(reference=>reference.startsWith('file/'));
    const available:ResourcePackOrderItem[]=state.installed.filter(row=>!selectedNames.has(row.name)).map(row=>({id:'installed:'+hash(row.name).slice(0,32),name:row.name,reference:(rawStyle&&!isBuiltin(row.name)?'':'file/')+row.name,kind:'installed',editable:row.valid,selected:false,issue:row.issue}));
    return {selected,available};
  }
  private async view(state:Awaited<ReturnType<ResourcePackOrder['read']>>,artwork=true):Promise<ResourcePackOrderList>{const {selected,available}=this.items(state),packs=[...selected,...available];if(artwork)await Promise.all(packs.filter(row=>row.kind==='installed').map(async row=>{row.preview=await readLocalContentIcon(path.join(state.directory,'resourcepacks',row.name),'resourcepacks');}));const blockedReason=this.busy()?message:undefined;return {revision:state.revision,packs,selectedIds:selected.map(row=>row.id),warnings:['The top pack has highest priority. Changes apply the next time Minecraft opens.','Pack compatibility is checked by Minecraft. Existing incompatible-pack acknowledgements are preserved.'],writable:!blockedReason,blockedReason};}
  list(profileId:string){const directory=this.repository.profile(profileId).gameDirectory;return this.task(directory,async()=>this.view(await this.read(profileId)));}
  private check(actual:string,expected:unknown){if(typeof expected!=='string'||expected!==actual)throw new Error('Minecraft settings or installed packs changed. Refresh the pack list before saving.');}
  async save(input:{profileId:string;revision:string;selectedIds:string[]}){const directory=this.repository.profile(input?.profileId).gameDirectory;return this.task(directory,async()=>{
    if(!Array.isArray(input.selectedIds)||input.selectedIds.length>LIMITS.selections||input.selectedIds.some(id=>typeof id!=='string'||id.length>100)||new Set(input.selectedIds).size!==input.selectedIds.length)throw new Error('Choose each resource-pack entry once.');
    await this.assertIdle();const state=await this.read(input.profileId);this.check(state.revision,input.revision);const {selected,available}=this.items(state),items=new Map([...selected,...available].map(row=>[row.id,row]));
    const preserved=selected.filter(row=>!row.editable).map(row=>row.id),submittedPreserved=input.selectedIds.filter(id=>{const row=items.get(id);if(!row)throw new Error('A selected resource pack is no longer installed. Refresh before saving.');if(!row.selected&&!row.editable)throw new Error('Fix this pack’s metadata before selecting it.');return row.selected&&!row.editable;});if(JSON.stringify(preserved)!==JSON.stringify(submittedPreserved))throw new Error('Built-in, missing and duplicate selections must be kept unchanged.');
    const nextReferences=input.selectedIds.map(id=>items.get(id)!.reference).reverse();if(JSON.stringify(nextReferences)===JSON.stringify(state.parsed.selected))return this.view(state);
    const next=replaceSelection(state.parsed,nextReferences);if(next.length>LIMITS.options)throw new Error('The new options.txt would exceed its size limit.');await safeDirectory(state.directory);await plain(state.directory);
    const backupDirectory=path.join(this.repository.directory,'resource-pack-order','backups',hash(key(state.directory)).slice(0,32));await safeDirectory(backupDirectory);await plain(backupDirectory);
    const backup=await fs.open(path.join(backupDirectory,Date.now()+'-'+randomUUID()+'-options.txt.bak'),'wx');try{await backup.writeFile(state.original.bytes);await backup.sync();}finally{await backup.close();}
    const temporary=path.join(state.directory,'.raichi-resource-packs-'+randomUUID()+'.tmp');try{const handle=await fs.open(temporary,'wx');try{await handle.writeFile(next);await handle.sync();}finally{await handle.close();}
      await this.assertIdle();const current=await this.read(input.profileId);this.check(current.revision,state.revision);if(!equal(state.original.identity,current.original.identity))throw new Error('options.txt was replaced before saving. Refresh before trying again.');await plain(state.directory);await fs.rename(temporary,state.options);
    }finally{await fs.unlink(temporary).catch(()=>{});}
    this.changed();return this.view(await this.read(input.profileId));
  });}
}
