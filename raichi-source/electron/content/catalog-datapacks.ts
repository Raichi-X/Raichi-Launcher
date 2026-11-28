import {promises as fs,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Repository} from '../repository';
import {validateDataPackZip,type WorldDataPacks} from '../world-datapacks';
import type {CatalogDataPackPlan,CatalogDataPackResult} from '../../src/shared/catalog-datapacks';
import {Modrinth,contentId,type Version,type VersionFile} from './modrinth';
import {downloadCatalogFile,type CatalogFile} from './catalog-file';
import {plain} from '../modpacks-io';

type File={projectId:string;versionId:string;title:string;file:VersionFile;present:boolean};
type Sealed={view:CatalogDataPackPlan;directory:string;version:string;revision:string;files:File[];busy:boolean};
const key=(directory:string)=>path.resolve(directory).toLowerCase();
async function matchesFile(file:string,expected:VersionFile){
  const stat=await plain(file).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return;throw error;});if(!stat)return false;if(!stat.isFile()||stat.size!==expected.size)return false;
  const hash=createHash('sha512');let bytes=0;for await(const chunk of createReadStream(file)){bytes+=(chunk as Buffer).length;if(bytes>expected.size)throw new Error('An installed pack changed while checking it.');hash.update(chunk as Buffer);}const after=await plain(file);if(bytes!==expected.size||stat.dev!==after.dev||stat.ino!==after.ino||stat.mtimeMs!==after.mtimeMs||stat.ctimeMs!==after.ctimeMs||stat.size!==after.size)throw new Error('An installed pack changed while checking it.');return hash.digest('hex')===expected.sha512;
}
export class CatalogDataPacks {
  private plans=new Map<string,Sealed>();private active=new Map<string,{controller:AbortController;committing:boolean}>();private closing=false;
  constructor(private repository:Pick<Repository,'directory'|'profile'|'contentFolder'>,private provider:Modrinth,private worlds:WorldDataPacks,private writeContent:<T>(profileId:string,run:()=>Promise<T>)=>Promise<T>,private now=Date.now){}
  async plan(input:{projectId:string;versionId:string;profileId:string;worldId:string}):Promise<CatalogDataPackPlan>{
    contentId(input?.projectId);contentId(input?.versionId);if(this.closing||typeof input?.profileId!=='string'||typeof input?.worldId!=='string')throw new Error('Choose a profile and one saved world.');
    const profile=structuredClone(this.repository.profile(input.profileId)),world=await this.worlds.list(profile.id,input.worldId),files:File[]=[],warnings:string[]=[],blockers:string[]=[],seen=new Map<string,string>();
    const visit=async(projectId:string,versionId:string,depth=0):Promise<void>=>{
      if(depth>6||seen.size>=24)throw new Error('This data-pack dependency tree exceeds the supported review limit.');
      const [project,version]=await Promise.all([this.provider.project(projectId),this.provider.version(versionId)]);
      if(version.projectId!==project.id||version.status!=='listed'||!version.gameVersions.includes(profile.version)||!version.loaders.includes('datapack')||!['mod','datapack'].includes(project.type))throw new Error('Choose a listed data-pack release for this Minecraft version.');
      const prior=seen.get(project.id);if(prior){if(prior!==version.id)blockers.push(`Conflicting required releases of ${project.title}.`);return;}seen.set(project.id,version.id);
      const candidates=version.files.filter(row=>row.name.toLowerCase().endsWith('.zip')),primary=candidates.filter(row=>row.primary),file=primary.length===1?primary[0]:candidates.length===1?candidates[0]:undefined;
      if(!file)throw new Error(project.title+' does not identify one data-pack ZIP.');if(file.size>256*1024**2)throw new Error('A data-pack ZIP exceeds 256 MiB.');
      for(const dependency of version.dependencies){
        if(dependency.type==='optional'){warnings.push('Optional companion content is not installed automatically.');continue;}
        if(dependency.type==='embedded')continue;
        if(dependency.type==='incompatible'){blockers.push(`${project.title} declares incompatible content. Review it before installing this release.`);continue;}
        if(!dependency.projectId&&!dependency.versionId){blockers.push(`A required dependency of ${project.title} has no verified provider identity.`);continue;}
        let selected:Version|undefined;
        try{selected=dependency.versionId?await this.provider.version(dependency.versionId):(await this.provider.versions(dependency.projectId!,profile.version,'datapack')).find(row=>row.status==='listed'&&row.loaders.includes('datapack')&&row.gameVersions.includes(profile.version));
          if(!selected||dependency.projectId&&selected.projectId!==dependency.projectId)throw new Error('No matching release.');if(!selected.loaders.includes('datapack')){blockers.push(`${project.title} needs companion content that is not a world data pack. Install and review it separately.`);continue;}await visit(selected.projectId,selected.id,depth+1);
        }catch(error){blockers.push(`Required data-pack dependency could not be resolved: ${error instanceof Error?error.message:'Retry the review.'}`);}
      }
      const installed=world.packs.find(row=>row.name.toLowerCase()===file.name.toLowerCase()),present=!!installed&&await matchesFile(path.join(this.repository.contentFolder(profile.id,'saves'),input.worldId,'datapacks',installed.name),file);
      files.push({projectId:project.id,versionId:version.id,title:project.title,file,present});
    };
    await visit(input.projectId,input.versionId);
    const current=this.repository.profile(profile.id);if(key(current.gameDirectory)!==key(profile.gameDirectory)||current.version!==profile.version)throw new Error('This profile changed. Review the data pack again.');
    const latest=await this.worlds.list(profile.id,input.worldId);if(latest.revision!==world.revision)throw new Error('This world changed. Review the data pack again.');
    const totalBytes=files.filter(row=>!row.present).reduce((sum,row)=>sum+row.file.size,0);if(totalBytes>768*1024**2)throw new Error('The selected data-pack downloads exceed 768 MiB.');
    warnings.push('New data packs are imported disabled. Enable them in this world’s Data packs settings after reviewing compatibility. Existing enabled selections and built-in packs are preserved.');
    const id=randomUUID(),view:CatalogDataPackPlan={id,profileId:profile.id,profileName:profile.name,worldId:input.worldId,title:files.at(-1)?.title??'Data pack',expires:new Date(this.now()+5*60*1000).toISOString(),files:files.map(row=>({projectId:row.projectId,versionId:row.versionId,title:row.title,name:row.file.name,bytes:row.file.size,present:row.present})),totalBytes,warnings:[...new Set(warnings)],blockers:[...new Set(blockers)]};
    for(const [id,row]of this.plans)if(!row.busy&&Date.parse(row.view.expires)<this.now())this.plans.delete(id);if(this.plans.size>=16){const oldest=[...this.plans].find(([,row])=>!row.busy);if(!oldest)throw new Error('Finish an active data-pack installation before reviewing another.');this.plans.delete(oldest[0]);}
    this.plans.set(id,{view,directory:key(profile.gameDirectory),version:profile.version,revision:world.revision,files,busy:false});return structuredClone(view);
  }
  async install(input:{profileId:string;planId:string}):Promise<CatalogDataPackResult>{
    const plan=this.plans.get(input?.planId);if(!plan||Date.parse(plan.view.expires)<this.now()||plan.view.profileId!==input?.profileId||this.closing)throw new Error('This data-pack review expired. Review it again.');if(plan.busy)throw new Error('This data pack is already being installed.');if(plan.view.blockers.length)throw new Error('Resolve the data-pack review blockers before installing.');
    plan.busy=true;const operation={controller:new AbortController(),committing:false};this.active.set(plan.view.id,operation);const downloaded:CatalogFile[]=[];
    try{return await this.writeContent(plan.view.profileId,async()=>{
      const profile=this.repository.profile(plan.view.profileId),signal=AbortSignal.any([operation.controller.signal,AbortSignal.timeout(180000)]);if(key(profile.gameDirectory)!==plan.directory||profile.version!==plan.version)throw new Error('This profile changed. Review the data pack again.');
      const world=await this.worlds.list(profile.id,plan.view.worldId);if(world.revision!==plan.revision)throw new Error('This world changed. Review the data pack again.');
      for(const row of plan.files){signal.throwIfAborted();if(row.present){const pack=world.packs.find(pack=>pack.name.toLowerCase()===row.file.name.toLowerCase());if(!pack||!await matchesFile(path.join(this.repository.contentFolder(profile.id,'saves'),plan.view.worldId,'datapacks',pack.name),row.file))throw new Error('An installed dependency changed. Review the data pack again.');}else downloaded.push(await downloadCatalogFile(this.repository.directory,row.file,'.zip',this.provider.fetcher,signal));}
      for(const row of downloaded){signal.throwIfAborted();await validateDataPackZip(row.file);}signal.throwIfAborted();operation.committing=true;
      const result=downloaded.length?await this.worlds.import({profileId:profile.id,worldId:plan.view.worldId,revision:plan.revision,sources:downloaded.map(row=>row.file),mode:'zip'}):{imported:0,skipped:0,warnings:[]};
      if(downloaded.length&&!result.imported)throw new Error(result.warnings.join(' ')||'The data pack could not be imported.');this.plans.delete(plan.view.id);return {imported:result.imported,present:plan.files.filter(row=>row.present).length,warnings:result.warnings};
    });}finally{plan.busy=false;this.active.delete(plan.view.id);for(const row of downloaded)await row.release();}
  }
  cancel(input:{planId:string}){if(typeof input?.planId!=='string')throw new Error('Choose an active data-pack installation.');const operation=this.active.get(input.planId);if(operation?.committing)throw new Error('The world’s pack list is being saved. Wait for it to finish.');operation?.controller.abort(new Error('Data-pack installation canceled.'));}
  close(){this.closing=true;for(const operation of this.active.values())if(!operation.committing)operation.controller.abort();}
}
