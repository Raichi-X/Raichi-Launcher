import path from 'node:path';
import {constants,promises as fs} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import type {Repository} from '../repository';
import type {Profile} from '../../src/shared/contracts';
import type {CurseForgeJob,CurseForgeKind,CurseForgePlan,CurseForgeProject} from '../../src/shared/curseforge-contracts';
import {CurseForgeApi,curseForgeCdn,curseForgeCompatible,type CurseForgePinnedFile} from './curseforge';
import {safeContentFolder} from './installations';
import {safeDirectory,hashFile} from '../game/files';
import {localModIds} from './inventory';
import {zipEntries} from '../game/zip';
import {filename} from './modrinth';

type Folder='mods'|'resourcepacks'|'shaderpacks';
const folders:Folder[]=['mods','resourcepacks','shaderpacks'];
const folderFor:Record<CurseForgeKind,Folder>={mod:'mods',resourcepack:'resourcepacks',shader:'shaderpacks'};
interface LocalFile {path:string;name:string;folder:Folder;sha512:string;ids:string[]}
interface Inventory {signature:string;files:LocalFile[]}
interface Planned {file:CurseForgePinnedFile;project:CurseForgeProject;folder:Folder;present:boolean}
interface Sealed {view:CurseForgePlan;files:Planned[];signature:string;directory:string}
interface Journal {schema:1;id:string;profileId:string;directory:string;state:'committing'|'complete';files:{id:number;name:string;folder:Folder;size:number;hashes:{sha1?:string;md5?:string}}[]}
function missing(error:any){return error?.code==='ENOENT';}
function pin(file:CurseForgePinnedFile){return JSON.stringify([file.id,file.projectId,file.name,file.size,file.hashes,file.gameVersions,file.dependencies]);}
async function matches(target:string,file:Pick<CurseForgePinnedFile,'size'|'hashes'>,ownedLink=false){try{const stat=await fs.lstat(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==(ownedLink?2:1)||stat.size!==file.size)return false;for(const [algorithm,expected]of Object.entries(file.hashes))if(await hashFile(target,algorithm)!==expected)return false;return Object.keys(file.hashes).length>0;}catch(error){if(missing(error))return false;throw error;}}
export class CurseForgeService {
 private plans=new Map<string,Sealed>();private controllers=new Map<string,AbortController>();private jobs=new Map<string,CurseForgeJob>();private recoveryWarnings:string[]=[];
 constructor(private repository:Repository,readonly api:CurseForgeApi,private gameBusy:(directory:string)=>boolean=()=>false,private changed:()=>void=()=>{}){}
 private journalDirectory(){return path.join(this.repository.directory,'curseforge-journals');}
 private journalFile(id:string){return path.join(this.journalDirectory(),id+'.json');}
 private temporary(journal:Journal,file:Journal['files'][number]){return path.join(journal.directory,file.folder,`.raichi-cf-${journal.id}-${file.id}.tmp`);}
 private async saveJournal(journal:Journal){await safeDirectory(this.journalDirectory());const temp=this.journalFile(journal.id)+'.tmp';try{await fs.writeFile(temp,JSON.stringify(journal),{flag:'wx'});await fs.rename(temp,this.journalFile(journal.id));}finally{await fs.unlink(temp).catch(()=>{});}}
 private async recoverJournal(journal:Journal){
  const profile=this.repository.profile(journal.profileId);if(path.resolve(profile.gameDirectory).toLowerCase()!==path.resolve(journal.directory).toLowerCase())throw Error('An interrupted CurseForge installation belongs to a different game folder. Review it before removing its recovery record.');this.guard(profile);
  for(const file of journal.files){await safeContentFolder(journal.directory,file.folder);const target=path.join(journal.directory,file.folder,file.name),temp=this.temporary(journal,file),owned=await fs.lstat(temp).catch(error=>{if(missing(error))return;throw error;});if(!owned)continue;if(!owned.isFile()||owned.isSymbolicLink()||![1,2].includes(owned.nlink))throw Error('An interrupted CurseForge staging file needs manual review.');
   const existing=await fs.lstat(target).catch(error=>{if(missing(error))return;throw error;});if(journal.state==='committing'&&existing?.isFile()&&!existing.isSymbolicLink()&&existing.ino===owned.ino&&existing.dev===owned.dev&&await matches(target,file,true))await fs.unlink(target);
   const after=await fs.lstat(temp);if(after.ino!==owned.ino||after.dev!==owned.dev||!after.isFile()||after.isSymbolicLink())throw Error('A CurseForge staging file changed during recovery.');await fs.unlink(temp);
  }
  await fs.unlink(this.journalFile(journal.id));
 }
 async initialize():Promise<string[]>{
  const warnings:string[]=[],directory=this.journalDirectory();await safeContentFolder(directory);const names=await fs.readdir(directory).catch(error=>{if(missing(error))return[];throw error;});if(names.length>200)throw Error('Too many interrupted CurseForge records need review.');
  for(const name of names.filter(name=>/^[a-f\d-]{36}\.json$/i.test(name))){try{const file=path.join(directory,name),stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>128000)throw Error('Invalid CurseForge recovery record.');const raw=JSON.parse(await fs.readFile(file,'utf8'));if(raw.schema!==1||raw.id+'.json'!==name||typeof raw.profileId!=='string'||typeof raw.directory!=='string'||!path.isAbsolute(raw.directory)||!['committing','complete'].includes(raw.state)||!Array.isArray(raw.files)||raw.files.length>64)throw Error('Invalid CurseForge recovery metadata.');for(const f of raw.files){if(!Number.isSafeInteger(f.id)||f.id<1||!folders.includes(f.folder)||filename(f.name)!==f.name||!Number.isSafeInteger(f.size)||f.size<1||f.size>512000000||!f.hashes||Object.keys(f.hashes).some(k=>!['sha1','md5'].includes(k))||!Object.keys(f.hashes).length||f.hashes.sha1&&!/^[a-f\d]{40}$/i.test(f.hashes.sha1)||f.hashes.md5&&!/^[a-f\d]{32}$/i.test(f.hashes.md5))throw Error('Invalid CurseForge recovery file.');}await this.recoverJournal(raw);}catch(error){warnings.push(error instanceof Error?error.message:'An interrupted CurseForge installation needs review.');}}
  this.recoveryWarnings=warnings;return warnings;
 }
 job(profileId:string){this.repository.profile(profileId);const job=this.jobs.get(profileId);return job?structuredClone(job):undefined;}
 cancel(profileId:string){this.repository.profile(profileId);this.controllers.get(profileId)?.abort(Error('CurseForge installation canceled.'));}
 private guard(profile:Profile){if(this.recoveryWarnings.length)throw Error('An interrupted CurseForge installation needs review before another installation can start.');if(this.gameBusy(profile.gameDirectory))throw Error('Close Minecraft and finish the current launch before changing this profile.');}
 private async inventory(profile:Profile):Promise<Inventory>{
  await safeContentFolder(profile.gameDirectory);const signature=createHash('sha512'),files:LocalFile[]=[];let bytes=0,count=0;
  for(const folder of folders){const directory=this.repository.contentFolder(profile.id,folder);await safeContentFolder(profile.gameDirectory,folder);const names=await fs.readdir(directory).catch(error=>{if(missing(error))return[];throw error;});for(const name of names.sort()){if(++count>3000)throw Error('This profile has too much content for one reviewed installation.');const file=path.join(directory,name),stat=await fs.lstat(file);if(stat.isSymbolicLink())throw Error('Linked content needs a dedicated import workflow.');signature.update(JSON.stringify([folder,name,stat.size,stat.mtimeMs,stat.ctimeMs,stat.ino]));if(!stat.isFile()||!(folder==='mods'?/\.jar(?:\.disabled)?$/i:/\.zip(?:\.disabled)?$/i).test(name))continue;if(stat.nlink!==1||stat.size>512_000_000||(bytes+=stat.size)>1_000_000_000)throw Error('The profile content exceeds this installation review limit.');const sha512=await hashFile(file,'sha512'),after=await fs.lstat(file);if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ino!==stat.ino)throw Error('The profile changed while reviewing its content.');signature.update(sha512);files.push({path:file,name,folder,sha512,ids:folder==='mods'?await localModIds(file):[]});}}
  return{signature:signature.digest('hex'),files};
 }
 async plan(input:{profileId:string;projectId:number;fileId:number}):Promise<CurseForgePlan>{
  const profile=this.repository.profile(input.profileId);this.guard(profile);await this.repository.assertProfileModsScoped(profile.id);const inventory=await this.inventory(profile),blockers:string[]=[],warnings:string[]=[],planned=new Map<number,Planned>(),visiting=new Set<number>();
  const visit=async(projectId:number,fileId?:number,depth=0):Promise<void>=>{
   if(depth>16||planned.size>=64)throw Error('The dependency graph exceeds the supported review limit.');if(visiting.has(projectId))return;if(planned.has(projectId)){if(fileId&&planned.get(projectId)!.file.id!==fileId)blockers.push('Two dependencies require conflicting releases of project '+projectId+'.');return;}
   const project=await this.api.project(projectId);if(project.kind==='unsupported'){blockers.push(project.name+' is not a supported mod, resource pack or shader.');return;}const folder=folderFor[project.kind];
   if(!project.available||project.distribution==='disabled')blockers.push(project.name+': the author does not allow direct installation.');
   const file=fileId?await this.api.file(projectId,fileId):(await this.api.compatibleFiles(projectId,{gameVersion:profile.version,loader:profile.loader.toLowerCase(),kind:folder}))[0];if(!file){blockers.push(project.name+' has no eligible file for '+profile.version+' / '+profile.loader+'.');return;}
   if(!file.downloadable)blockers.push(project.name+': '+file.blockedReason);if(!curseForgeCompatible(file,profile.version,profile.loader.toLowerCase(),project.kind))blockers.push(project.name+' does not declare support for this Minecraft version and loader.');if(!(folder==='mods'?/\.jar$/i:/\.zip$/i).test(file.name))blockers.push(project.name+' has the wrong archive type for '+folder+'.');
   const collision=[...planned.values()].find(p=>p.folder===folder&&p.file.name.toLowerCase()===file.name.toLowerCase()&&p.file.id!==file.id);if(collision)blockers.push('Two projects use the same filename: '+file.name+'.');
   let present=false;for(const local of inventory.files)if(local.folder===folder){if(await matches(local.path,file)){present=true;if(/\.disabled$/i.test(local.name))blockers.push(file.name+' is already downloaded but disabled. Enable or restore that existing file in this profile first.');break;}if(local.name.toLowerCase()===file.name.toLowerCase())blockers.push(file.name+' already exists with different content.');}
   const item={file,project,folder,present};planned.set(projectId,item);visiting.add(projectId);
   for(const dependency of file.dependencies)if(dependency.relationType===3)await visit(dependency.projectId,undefined,depth+1);visiting.delete(projectId);
  };
  await visit(input.projectId,input.fileId);const identified=await this.api.identifyFiles(inventory.files.map(f=>({path:f.path,sha512:f.sha512})));
  for(const item of planned.values()){
   const installed=identified.find(row=>row.projectId===item.project.id&&row.fileId!==item.file.id);if(installed)blockers.push(item.project.name+' already has another release in this profile. Remove it before installing a different one.');
   for(const dependency of item.file.dependencies)if(dependency.relationType===5&&(planned.has(dependency.projectId)||identified.some(row=>row.projectId===dependency.projectId)))blockers.push(item.project.name+' declares an incompatible project in this profile ('+dependency.projectId+').');
   if(item.file.dependencies.some(d=>d.relationType===2))warnings.push(item.project.name+' has optional dependencies. They are not installed automatically.');
  }
  if(inventory.files.some(file=>file.folder==='mods'&&!identified.some(row=>row.path===file.path)))warnings.push('Some local mods are not identified by CurseForge. Declared compatibility cannot prove that every mod combination will work.');
  const view:CurseForgePlan={id:randomUUID(),profileId:profile.id,profileName:profile.name,minecraft:profile.version,loader:profile.loader,expires:new Date(Date.now()+300000).toISOString(),files:[...planned.values()].map(p=>({projectId:p.project.id,fileId:p.file.id,title:p.project.name,name:p.file.name,folder:p.folder,size:p.file.size,present:p.present,hashAlgorithms:p.file.hashAlgorithms})),blockers:[...new Set(blockers)],warnings:[...new Set(warnings)],totalBytes:[...planned.values()].filter(f=>!f.present).reduce((n,f)=>n+f.file.size,0)};
  if(view.totalBytes>1_000_000_000)view.blockers.push('The reviewed downloads exceed the 1 GB installation limit.');
  for(const[id,old]of this.plans)if(Date.parse(old.view.expires)<Date.now())this.plans.delete(id);if(this.plans.size>=100)this.plans.delete(this.plans.keys().next().value!);this.plans.set(view.id,{view,files:[...planned.values()],signature:inventory.signature,directory:profile.gameDirectory});return structuredClone(view);
 }
 private async revalidate(plan:Sealed,checkExpiry=true){const profile=this.repository.profile(plan.view.profileId);this.guard(profile);if(checkExpiry&&Date.parse(plan.view.expires)<Date.now()||profile.gameDirectory!==plan.directory||profile.version!==plan.view.minecraft||profile.loader!==plan.view.loader||(await this.inventory(profile)).signature!==plan.signature)throw Error('This installation review is stale. Review the project again before installing.');return profile;}
 private touch(job:CurseForgeJob){this.jobs.set(job.profileId,job);this.changed();}
 private async download(file:CurseForgePinnedFile,target:string,signal:AbortSignal,onBytes:(bytes:number)=>void){
  let url=file.url;for(let redirect=0;redirect<=4;redirect++){
   signal.throwIfAborted();if(!url||!curseForgeCdn(url))throw Error('The download is not on an allowed CurseForge CDN.');const response=await this.api.fetcher(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),headers:{Accept:'application/octet-stream'}});
   if(response.url&&!curseForgeCdn(response.url)){await response.body?.cancel().catch(()=>{});throw Error('The content download reached an unsupported location.');}
   if([301,302,303,307,308].includes(response.status)){const next=response.headers.get('location');await response.body?.cancel().catch(()=>{});if(!next||redirect===4)throw Error('Too many content download redirects.');url=new URL(next,url).href;continue;}
   if(!response.ok||!response.body)throw Error('The CurseForge file could not be downloaded.');const advertised=response.headers.get('content-length');if(advertised!==null&&Number(advertised)!==file.size){await response.body.cancel().catch(()=>{});throw Error('The content download size does not match its reviewed file.');}
   const hashes=Object.keys(file.hashes).map(algorithm=>({algorithm,hash:createHash(algorithm)})),handle=await fs.open(target,'wx');let bytes=0;
   try{for await(const raw of response.body as any){signal.throwIfAborted();const chunk=Buffer.from(raw);bytes+=chunk.length;if(bytes>file.size)throw Error('The content download exceeded its reviewed size.');for(const h of hashes)h.hash.update(chunk);await handle.writeFile(chunk);onBytes(chunk.length);}signal.throwIfAborted();if(bytes!==file.size)throw Error('The content download is incomplete.');for(const h of hashes)if(h.hash.digest('hex')!==file.hashes[h.algorithm as 'sha1'|'md5'])throw Error('The content download failed its '+h.algorithm.toUpperCase()+' checksum.');}finally{await handle.close();}
   return;
  }throw Error('The content download could not be completed.');
 }
 async install(input:{profileId:string;planId:string}){
  const plan=this.plans.get(input.planId);if(!plan||plan.view.profileId!==input.profileId)throw Error('Review this CurseForge installation first.');if(plan.view.blockers.length)throw Error('Resolve the issues in this review before installing.');if(this.controllers.has(input.profileId))throw Error('A CurseForge installation is already running for this profile.');
  const controller=new AbortController(),signal=controller.signal;this.controllers.set(input.profileId,controller);const stagingRoot=path.join(this.repository.directory,'curseforge-staging'),staging=path.join(stagingRoot,randomUUID()),job:CurseForgeJob={profileId:input.profileId,state:'downloading',completedBytes:0,totalBytes:plan.view.totalBytes,currentFile:''};let installed=0,journal:Journal|undefined;
  try{
   await this.revalidate(plan);await safeDirectory(staging);this.touch(job);
   for(const p of plan.files){signal.throwIfAborted();const project=await this.api.project(p.project.id),fresh=await this.api.file(p.project.id,p.file.id);if(!project.available||project.distribution==='disabled'||project.kind!==p.project.kind||!fresh.downloadable||pin(fresh)!==pin(p.file))throw Error('The author permissions or reviewed file metadata changed. Review again.');if(p.present)continue;job.currentFile=p.file.name;this.touch(job);await this.download(fresh,path.join(staging,String(p.file.id)),signal,bytes=>{job.completedBytes+=bytes;this.touch(job);});}
   job.state='verifying';this.touch(job);const profile=await this.revalidate(plan,false),inventory=await this.inventory(profile),modIds=new Map(inventory.files.filter(f=>f.folder==='mods').flatMap(f=>f.ids.map(id=>[id,f.name] as const)));
   for(const p of plan.files){if(p.present)continue;signal.throwIfAborted();const archive=path.join(staging,String(p.file.id)),entries=await zipEntries(archive);if(!entries.length)throw Error(p.file.name+' is an empty archive.');if(p.folder==='resourcepacks'&&!entries.some(e=>e.name==='pack.mcmeta'))throw Error(p.file.name+' is not a Minecraft resource pack.');if(p.folder==='shaderpacks'&&!entries.some(e=>e.name.startsWith('shaders/')))throw Error(p.file.name+' is not a shader pack.');if(p.folder==='mods')for(const id of await localModIds(archive)){if(modIds.has(id))throw Error('The mod ID '+id+' is already provided by '+modIds.get(id)+'. Remove that release before installing another one.');modIds.set(id,p.file.name);}}
   job.state='installing';this.touch(job);await this.revalidate(plan,false);
   journal={schema:1,id:randomUUID(),profileId:profile.id,directory:profile.gameDirectory,state:'committing',files:plan.files.filter(p=>!p.present).map(p=>({id:p.file.id,name:p.file.name,folder:p.folder,size:p.file.size,hashes:p.file.hashes}))};await this.saveJournal(journal);
   for(const p of plan.files){if(p.present)continue;signal.throwIfAborted();this.guard(profile);await safeContentFolder(profile.gameDirectory,p.folder);const directory=this.repository.contentFolder(profile.id,p.folder);await safeDirectory(directory);const target=path.join(directory,p.file.name),temp=this.temporary(journal,{...p.file,folder:p.folder});await fs.copyFile(path.join(staging,String(p.file.id)),temp,constants.COPYFILE_EXCL);if(!await matches(temp,p.file))throw Error('A staged content file failed its final checksum.');signal.throwIfAborted();await fs.link(temp,target);if(!await matches(target,p.file,true))throw Error('A copied content file failed its final checksum.');installed++;}
   signal.throwIfAborted();journal.state='complete';await this.saveJournal(journal);await this.recoverJournal(journal);journal=undefined;this.plans.delete(input.planId);job.state='successful';this.touch(job);return{installed,present:plan.files.filter(p=>p.present).length};
  }catch(error){if(journal)await this.recoverJournal(journal).catch(()=>{});job.state=signal.aborted?'canceled':'failed';job.error=signal.aborted?'Installation canceled.':error instanceof Error?error.message:'CurseForge installation failed.';this.touch(job);throw Error(job.error);}
  finally{this.controllers.delete(input.profileId);if(path.dirname(staging)===stagingRoot){await safeContentFolder(stagingRoot).then(()=>fs.rm(staging,{recursive:true,force:true})).catch(()=>{});}}
 }
}
