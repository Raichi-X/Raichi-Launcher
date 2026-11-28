import {promises as fs,type Stats} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {StorageCandidate,StorageCategory,StorageCleanupInput,StorageCleanupResult,StorageReview} from '../src/shared/storage';
import {safeDirectory} from './game/files';
import {acquireStorageFileLease} from './storage-lease';

const DAY=24*60*60*1000,MAX_AGE=7*DAY,MAX_SCAN_ENTRIES=75000,MAX_CANDIDATES=64,MAX_HASH_BYTES=1024**3,MAX_FILE_BYTES=512000000;
const UUID='[a-f\\d]{8}-[a-f\\d]{4}-4[a-f\\d]{3}-[89ab][a-f\\d]{3}-[a-f\\d]{12}';
const part=new RegExp('^(.+)\\.'+UUID+'\\.part$','i'),temporary=new RegExp('^(.+\\.json)\\.'+UUID+'\\.tmp$','i');
const categories=[['assets','Minecraft assets'],['libraries','Game libraries'],['versions','Minecraft versions'],['runtimes','Java runtimes'],['installers','Loader installers'],['loader-cache','Loader metadata'],['runtime-cache','Runtime metadata'],['runtime-manifests','Runtime manifests'],['natives','Native libraries']] as const;
const excluded=new Set(['profiles','saves','worlds','mods','resourcepacks','shaderpacks','skins','accounts','config','node_modules','.gradle','build','src']);
const note='Kept for installed versions and offline play. Completed files are not cleanup candidates.';
type Identity={dev:number;ino:number;size:number;mtimeMs:number;ctimeMs:number;birthtimeMs:number;nlink:number};
type Candidate={view:StorageCandidate;file:string;relative:string;identity:Identity;sha256:string};
type Ticket={expires:number;files:Map<string,Candidate>;busy:boolean};
interface Options {anyBusy:()=>boolean;withSafeStorage:<T>(run:()=>Promise<T>)=>Promise<T>;now?:()=>number}
const missing=(error:unknown)=>(error as NodeJS.ErrnoException)?.code==='ENOENT';
const identity=(stat:Stats):Identity=>({dev:stat.dev,ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs,birthtimeMs:stat.birthtimeMs,nlink:stat.nlink});
const same=(left:Identity,right:Identity)=>Object.keys(left).every(key=>left[key as keyof Identity]===right[key as keyof Identity]);
function relativeName(value:string){if(!value||value.length>400||value.split('/').length>24||/[\\\x00-\x1f\x7f:<>"|?*]/.test(value)||value.split('/').some(part=>!part||part==='.'||part==='..'||/[. ]$/.test(part)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)))throw new Error('An unsupported cache path was skipped.');return value;}
function regenerable(category:string,relative:string){
  const pieces=relative.split('/');if(pieces.some(piece=>excluded.has(piece.toLowerCase())||piece.startsWith('.')))return false;
  const match=part.exec(relative),metadata=['loader-cache','runtime-cache'].includes(category)?temporary.exec(relative):null,target=match?.[1]??metadata?.[1];if(!target)return false;
  if(metadata)return !target.includes('/')&&/^[\w.+-]{1,160}\.json$/.test(target);
  if(category==='assets'){const object=/^objects\/([a-f\d]{2})\/([a-f\d]{40})$/i.exec(target);return !!object&&object[1].toLowerCase()===object[2].slice(0,2).toLowerCase()||/^(?:indexes|log_configs)\/[\w.+-]{1,160}\.(?:json|xml)$/.test(target);}
  if(category==='libraries')return target.includes('/')&&/^[\w.+\-/]{1,350}\.(?:jar|pom|json|txt|zip)$/.test(target);
  if(category==='versions'){const parts=target.split('/');return parts.length===2&&['.jar','.json'].some(extension=>parts[1]===parts[0]+extension);}
  if(category==='runtimes')return /^[-a-z\d]{1,80}\/[a-f\d]{40}\/[\w.+\-/]{1,250}$/i.test(target);
  if(category==='installers')return /^(?:forge|neoforge)\/[\w.+-]{1,160}\/[\w.+-]{1,160}\.jar$/.test(target);
  if(category==='runtime-manifests')return /^[a-f\d]{40}\.json$/i.test(target);
  return false;
}
async function plain(file:string,optional=false):Promise<Stats|undefined>{
  const absolute=path.resolve(file),base=path.parse(absolute).root;let current=base,last=await fs.lstat(base);
  for(const component of absolute.slice(base.length).split(path.sep).filter(Boolean)){current=path.join(current,component);try{last=await fs.lstat(current);}catch(error){if(optional&&missing(error))return;throw error;}if(last.isSymbolicLink())throw new Error('Storage inspection does not follow links or junctions.');if(current!==absolute&&!last.isDirectory())throw new Error('A cache ancestor is not a regular folder.');}
  return last;
}
async function digest(file:string,expected:Identity){
  const before=await plain(file);if(!before?.isFile()||before.nlink!==1||!same(identity(before),expected))throw new Error('A temporary file changed after the scan. Scan storage again.');
  const handle=await fs.open(file,'r'),hash=createHash('sha256');let bytes=0;
  try{const opened=await handle.stat();if(!same(identity(opened),expected))throw new Error('A temporary file changed after the scan.');for await(const chunk of handle.createReadStream({autoClose:false})){bytes+=(chunk as Buffer).length;if(bytes>expected.size)throw new Error('A temporary file grew during inspection.');hash.update(chunk as Buffer);}const after=await plain(file),final=await handle.stat();if(bytes!==expected.size||!after||!same(identity(after),expected)||!same(identity(final),expected))throw new Error('A temporary file changed during inspection.');return hash.digest('hex');}finally{await handle.close();}
}
export class StorageMaintenance {
  private root:string;private tickets=new Map<string,Ticket>();
  constructor(directory:string,private options:Options){if(typeof directory!=='string'||!path.isAbsolute(directory)||directory.length>3500||/[\x00-\x1f]/.test(directory))throw new Error('Storage maintenance requires the launcher workspace folder.');this.root=path.join(path.resolve(directory),'minecraft');}
  private now(){return this.options.now?.()??Date.now();}
  async scan():Promise<StorageReview>{
    const now=this.now(),cutoff=now-MAX_AGE,warnings:string[]=[],summary:StorageCategory[]=[],files=new Map<string,Candidate>();let entries=0,hashed=0,totalBytes=0,reclaimableBytes=0,limited=false;
    const rootStat=await plain(this.root,true);if(rootStat&&!rootStat.isDirectory())throw new Error('The launcher Minecraft cache is not a regular folder.');
    for(const [category,label]of categories){
      const row:StorageCategory={id:category,label,bytes:0,files:0,cleanup:false,note:category==='natives'?'Kept intact, including while Minecraft is running. Native folders are never cleaned here.':note};summary.push(row);
      if(limited)continue;const folder=path.join(this.root,category),stat=await plain(folder,true);if(!stat)continue;if(!stat.isDirectory()){warnings.push(label+' is not a regular folder and was skipped.');continue;}
      const visit=async(directory:string,prefix:string,depth:number):Promise<void>=>{
        if(depth>24){warnings.push(label+' contains an excessively deep folder; that branch was skipped.');return;}
        let directoryInfo;try{directoryInfo=await plain(directory);}catch{warnings.push('A linked or changed '+label.toLowerCase()+' branch was skipped.');return;}if(!directoryInfo?.isDirectory())return;
        for await(const entry of await fs.opendir(directory)){
          if(++entries>MAX_SCAN_ENTRIES){limited=true;return;}const relative=prefix?prefix+'/'+entry.name:entry.name;try{relativeName(relative);}catch{warnings.push('An unsupported '+label.toLowerCase()+' path was skipped.');continue;}
          if(relative.split('/').some(name=>excluded.has(name.toLowerCase())))continue;const file=path.join(directory,entry.name);let info;try{info=await fs.lstat(file);}catch(error){if(missing(error))continue;throw error;}
          if(info.isSymbolicLink()){warnings.push('A linked '+label.toLowerCase()+' item was skipped.');continue;}if(info.isDirectory()){await visit(file,relative,depth+1);if(limited)return;continue;}if(!info.isFile())continue;
          row.files++;row.bytes+=info.size;totalBytes+=info.size;
          if(info.nlink!==1||Math.max(info.mtimeMs,info.ctimeMs,info.birthtimeMs)>cutoff||!regenerable(category,relative)||info.size>MAX_FILE_BYTES)continue;
          if(files.size>=MAX_CANDIDATES||hashed+info.size>MAX_HASH_BYTES){warnings.push('Additional old temporary files were left for another scan because the review limit was reached.');continue;}
          const expected=identity(info);let sha256;try{sha256=await digest(file,expected);}catch{warnings.push('A changing temporary file was excluded from cleanup.');continue;}
          hashed+=info.size;const id=randomUUID(),view:StorageCandidate={id,label:relative,category,bytes:info.size,modified:new Date(info.mtimeMs).toISOString(),reason:'Abandoned download or metadata temporary file, unchanged for at least seven days.'};files.set(id,{view,file,relative:category+'/'+relative,identity:expected,sha256});reclaimableBytes+=info.size;
        }
      };
      await visit(folder,'',0);
    }
    if(limited)warnings.push('The scan reached its 75,000-entry limit. Reported storage is a partial total.');
    for(const [key,ticket]of this.tickets)if(!ticket.busy&&ticket.expires<now)this.tickets.delete(key);if(this.tickets.size>=8){const removable=[...this.tickets].find(([,ticket])=>!ticket.busy);if(removable)this.tickets.delete(removable[0]);else throw new Error('Finish the current cleanup before scanning again.');}
    const ticket=randomUUID(),expires=now+10*60*1000;this.tickets.set(ticket,{expires,files,busy:false});const busy=this.options.anyBusy();
    return {ticket,created:new Date(now).toISOString(),expires:new Date(expires).toISOString(),totalBytes,reclaimableBytes,categories:summary,candidates:[...files.values()].map(file=>({...file.view})),warnings:[...new Set(warnings)].slice(0,12),cleanupAllowed:!busy,...(busy?{blockedReason:'Finish Minecraft, downloads and file changes before cleaning temporary files.'}:{})};
  }
  async cleanup(input:unknown):Promise<StorageCleanupResult>{
    const value=input as StorageCleanupInput;if(!value||typeof value.ticket!=='string'||value.ticket.length>80||!Array.isArray(value.ids)||!value.ids.length||value.ids.length>MAX_CANDIDATES||value.ids.some(id=>typeof id!=='string'||id.length>80)||new Set(value.ids).size!==value.ids.length)throw new Error('Choose specific files from a current storage review.');
    const ticket=this.tickets.get(value.ticket);if(!ticket||ticket.expires<this.now())throw new Error('This storage review expired. Scan storage again.');if(ticket.busy)throw new Error('This cleanup is already running.');const selected=value.ids.map(id=>{const file=ticket.files.get(id);if(!file)throw new Error('Choose only files from this storage review.');return file;});ticket.busy=true;
    try{return await this.options.withSafeStorage(async()=>{
      const idle=()=>{if(this.options.anyBusy())throw new Error('Finish Minecraft, downloads and file changes before cleaning temporary files.');};idle();
      const held=await acquireStorageFileLease(selected.map(file=>file.file));
      try{
      // Validate the whole selection before removing anything; paths are backend authority only.
      for(const file of selected){if(!regenerable(file.view.category,file.relative.slice(file.view.category.length+1))||await digest(file.file,file.identity)!==file.sha256)throw new Error('A reviewed temporary file changed. No files were removed; scan again.');}
      idle();const result:StorageCleanupResult={removed:0,bytes:0,skipped:[],warnings:[]};
      const quarantineRoot=path.join(this.root,'maintenance'),quarantine=path.join(quarantineRoot,'cleanup-'+randomUUID());await safeDirectory(quarantineRoot);await fs.mkdir(quarantine);
      try{for(const file of selected){
        let staged:string|undefined;
        try{
          idle();const stat=await plain(file.file);if(!stat?.isFile()||!same(identity(stat),file.identity)){result.skipped.push({id:file.view.id,reason:'The file changed; it was kept.'});continue;}
          held.assertHeld();if(await digest(file.file,file.identity)!==file.sha256){result.skipped.push({id:file.view.id,reason:'The file changed; it was kept.'});continue;}idle();
          staged=path.join(quarantine,file.view.id+'.partial');await plain(quarantine);await fs.rename(file.file,staged);const moved=await plain(staged);
          // Rename can change ctime on Windows. Device, inode, size, mtime and birth identity stay fixed.
          const renamed=moved?identity(moved):undefined,expected={...file.identity,ctimeMs:renamed?.ctimeMs??file.identity.ctimeMs};
          if(!moved?.isFile()||!renamed||!same(renamed,expected)||await digest(staged,expected)!==file.sha256){result.skipped.push({id:file.view.id,reason:'A changed file was preserved in the maintenance recovery folder.'});result.warnings.push('A file changed during cleanup. Its preserved copy is in '+quarantine+'.');staged=undefined;break;}
          held.assertHeld();idle();await fs.unlink(staged);staged=undefined;result.removed++;result.bytes+=file.view.bytes;ticket.files.delete(file.view.id);
        }catch(error){
          result.skipped.push({id:file.view.id,reason:error instanceof Error?error.message:'This file was kept.'});
          if(staged){result.warnings.push('The temporary file was preserved in '+quarantine+'.');staged=undefined;break;}
        }
      }}finally{await fs.rmdir(quarantine).catch((error:NodeJS.ErrnoException)=>{if(!['ENOTEMPTY','ENOENT','EEXIST'].includes(error.code??''))result.warnings.push('An empty maintenance staging folder could not be removed. Reviewed file results are shown below.');});}
      const accounted=new Set(result.skipped.map(file=>file.id));
      for(const file of selected)if(ticket.files.has(file.view.id)&&!accounted.has(file.view.id))result.skipped.push({id:file.view.id,reason:'Kept because cleanup stopped after another file changed.'});
      return result;
      }finally{await held.release();}
    });}finally{ticket.busy=false;}
  }
}
