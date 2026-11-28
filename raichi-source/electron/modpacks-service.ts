import {randomUUID} from 'node:crypto';
import path from 'node:path';
import type {Profile} from '../src/shared/contracts';
import type {ImportedModpack,ModpackFormat,ModpackImportInput,ModpackJob,ModpackReview} from '../src/shared/modpacks';
import {inspectPack,importPack,exportModrinthPack,type PackInspection} from './modpacks';
import type {Fetcher} from './game/files';
import {Modrinth,contentId} from './content/modrinth';
import {downloadCatalogFile} from './content/catalog-file';

interface Dialogs {pickArchive:(format:'modrinth'|'curseforge')=>Promise<string|undefined>;pickDirectory:()=>Promise<string|undefined>;save:(name:string)=>Promise<string|undefined>}
interface PackRepository {directory:string;profile:(id:string)=>Profile;registerImportedProfile:(value:ImportedModpack)=>Promise<Profile>}
type Review={source:string;inspection:PackInspection;expires:number;busy:boolean;cleanup?:()=>Promise<void>};
type Job={view:ModpackJob;abort:AbortController;updated:number};
export class ModpackService {
  private reviews=new Map<string,Review>();private jobs=new Map<string,Job>();
  private previews=new Set<AbortController>();private closing=false;
  private sweepTimer=setInterval(()=>{for(const [id,row]of this.reviews)if(!row.busy&&row.expires<this.now()){this.reviews.delete(id);void row.cleanup?.().catch(()=>{});}},30000).unref();
  constructor(private repository:PackRepository,private dialogs:Dialogs,private writeContent:<T>(profileId:string,run:()=>Promise<T>)=>Promise<T>,private options:{fetcher?:Fetcher;apiKey?:string;now?:()=>number}={}){}
  private now(){return this.options.now?.()??Date.now();}
  private async review(format:ModpackFormat,source:string,cleanup?:()=>Promise<void>,signal?:AbortSignal):Promise<ModpackReview>{
    if(this.closing)throw new Error('The modpack installer is closing.');
    const inspection=await inspectPack(format,source,{...this.options,signal}),ticket=randomUUID();signal?.throwIfAborted();
    for(const[key,row]of this.reviews)if(!row.busy&&row.expires<this.now()){this.reviews.delete(key);await row.cleanup?.();}
    if(this.reviews.size>=16){const available=[...this.reviews].find(([,row])=>!row.busy);if(!available)throw new Error('Finish the active modpack imports before choosing another pack.');this.reviews.delete(available[0]);await available[1].cleanup?.();}
    if(this.closing)throw new Error('The modpack installer is closing.');this.reviews.set(ticket,{source,inspection,expires:this.now()+10*60*1000,busy:false,cleanup});
    return {ticket,format:inspection.format,name:inspection.name,version:inspection.version,loader:inspection.loader,loaderVersion:inspection.loaderVersion,summary:inspection.summary,files:inspection.files.map(({path,bytes,mode,kind})=>({path,bytes,mode,kind})),bytes:inspection.bytes,warnings:[...inspection.warnings],blockedReason:inspection.blockedReason};
  }
  async inspectRemote(input:{projectId:string;versionId:string},provider:Modrinth):Promise<ModpackReview>{
    contentId(input?.projectId);contentId(input?.versionId);if(this.previews.size>=2||this.closing)throw new Error('Wait for the current modpack reviews to finish.');
    const controller=new AbortController();this.previews.add(controller);const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]);let downloaded:Awaited<ReturnType<typeof downloadCatalogFile>>|undefined;
    try{const [project,version]=await Promise.all([provider.project(input.projectId),provider.version(input.versionId)]);signal.throwIfAborted();if(project.type!=='modpack'||version.projectId!==project.id||version.status!=='listed')throw new Error('Choose a listed modpack release from this project.');
      const candidates=version.files.filter(file=>file.name.toLowerCase().endsWith('.mrpack')),primary=candidates.filter(file=>file.primary),file=primary.length===1?primary[0]:candidates.length===1?candidates[0]:undefined;if(!file)throw new Error('This release does not identify one installable Modrinth pack archive.');
      downloaded=await downloadCatalogFile(this.repository.directory,file,'.mrpack',this.options.fetcher??provider.fetcher,signal);const reviewed=await this.review('modrinth',downloaded.file,downloaded.release,signal);if(!version.gameVersions.includes(reviewed.version)){await this.release({ticket:reviewed.ticket});throw new Error('The pack manifest does not match the release’s Minecraft version.');}downloaded=undefined;return reviewed;
    }finally{this.previews.delete(controller);await downloaded?.release();}
  }
  async release(input:{ticket:string}){if(typeof input?.ticket!=='string'||input.ticket.length>80)throw new Error('Choose a current modpack review.');const review=this.reviews.get(input.ticket);if(review&&!review.busy){this.reviews.delete(input.ticket);await review.cleanup?.();}}
  async inspect(input:unknown):Promise<ModpackReview|undefined>{
    const format=(input as {format?:unknown})?.format;if(!['modrinth','curseforge','prism'].includes(format as string))throw new Error('Choose a supported modpack format.');const source=format==='prism'?await this.dialogs.pickDirectory():await this.dialogs.pickArchive(format as 'modrinth'|'curseforge');if(!source)return;
    return this.review(format as ModpackFormat,source);
  }
  async import(input:unknown):Promise<{jobId:string}>{
    const value=input as ModpackImportInput;if(!value||typeof value.ticket!=='string'||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||/[\x00-\x1f\x7f]/.test(value.name)||!Array.isArray(value.optionalPaths)||value.optionalPaths.length>10000||value.optionalPaths.some(name=>typeof name!=='string'||name.length>350)||new Set(value.optionalPaths).size!==value.optionalPaths.length||value.contentKinds!==undefined&&(!Array.isArray(value.contentKinds)||value.contentKinds.some(kind=>!['mods','resourcepacks','shaderpacks','config','saves'].includes(kind))||new Set(value.contentKinds).size!==value.contentKinds.length))throw new Error('Choose a reviewed pack, a profile name and explicit optional content.');
    const review=this.reviews.get(value.ticket);if(!review||review.expires<this.now())throw new Error('The modpack review expired. Choose it again.');if(review.busy)throw new Error('This pack is already being imported.');if(review.inspection.blockedReason)throw new Error(review.inspection.blockedReason);if([...this.jobs.values()].filter(row=>row.view.state==='running').length>=2)throw new Error('Wait for an active modpack import to finish.');
    for(const [id,row]of this.jobs)if(row.view.state!=='running'&&(row.updated<this.now()-30*60*1000||this.jobs.size>=32))this.jobs.delete(id);
    review.busy=true;const id=randomUUID(),job:Job={view:{id,state:'running',stage:'Checking reviewed files',completed:0,total:0,downloadedBytes:0,totalBytes:0},abort:new AbortController(),updated:this.now()};this.jobs.set(id,job);
    void this.run(job,review,value);return {jobId:id};
  }
  private async run(job:Job,review:Review,value:ModpackImportInput){
    try{const imported=await importPack(review.inspection,review.source,path.join(this.repository.directory,'profiles'),value.name.trim(),value.optionalPaths,value.contentKinds??[],job.abort.signal,(stage,completed,total,downloadedBytes,totalBytes)=>{Object.assign(job.view,{stage,completed,total,downloadedBytes,totalBytes});job.updated=this.now();},this.options.fetcher,this.options.apiKey);
      // Once committed, retain verified files even if registration or cancellation races fail.
      job.view.stage='Registering the imported profile';let profile:Profile;try{profile=await this.repository.registerImportedProfile(imported);}catch(error){throw new Error('The profile could not be registered. Verified imported files were kept at '+imported.gameDirectory+'. '+(error instanceof Error?error.message:'Try again.'));}await review.cleanup?.().catch(()=>{});Object.assign(job.view,{state:'complete',stage:'Imported into a private game folder',profile});this.reviews.delete(value.ticket);
    }catch(error){const canceled=job.abort.signal.aborted&&job.view.stage!=='Registering the imported profile';Object.assign(job.view,{state:canceled?'canceled':'error',stage:canceled?'Import canceled':'Import failed',error:canceled?undefined:error instanceof Error?error.message:'The modpack could not be imported.'});}finally{review.busy=false;job.updated=this.now();if(this.closing)await review.cleanup?.().catch(()=>{});}
  }
  status(input:unknown):ModpackJob {const id=typeof input==='string'?input:(input as {jobId?:unknown})?.jobId;if(typeof id!=='string'||!this.jobs.has(id))throw new Error('This modpack import is no longer available.');const view=this.jobs.get(id)!.view;return {...view,profile:view.profile?{...view.profile}:undefined};}
  cancel(input:unknown){const id=typeof input==='string'?input:(input as {jobId?:unknown})?.jobId;if(typeof id!=='string'||!this.jobs.has(id))throw new Error('This modpack import is no longer available.');const job=this.jobs.get(id)!;if(job.view.state==='running'&&job.view.stage!=='Registering the imported profile'){job.abort.abort();job.view.stage='Canceling import';}}
  async export(input:unknown){const value=input as {profileId?:unknown;selectedPaths?:unknown};if(!value||typeof value.profileId!=='string'||!Array.isArray(value.selectedPaths)||value.selectedPaths.length>10000||value.selectedPaths.some(name=>typeof name!=='string'||name.length>350))throw new Error('Choose a profile and explicit content files.');const profile=this.repository.profile(value.profileId),stem=profile.name.replace(/[\\/:<>"|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'Raichi pack',destination=await this.dialogs.save(stem+'.mrpack');if(!destination)return {saved:false};return this.writeContent(profile.id,()=>exportModrinthPack(profile,destination,value.selectedPaths as string[]));}
  close(){this.closing=true;clearInterval(this.sweepTimer);for(const controller of this.previews)controller.abort();for(const job of this.jobs.values())if(job.view.state==='running')job.abort.abort();for(const row of this.reviews.values())if(!row.busy)void row.cleanup?.().catch(()=>{});this.reviews.clear();}
}
