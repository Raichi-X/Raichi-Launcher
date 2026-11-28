import { VERSION } from '../version';
import { promises as fs, createReadStream, constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Repository } from '../repository';
import type { ContentKind, DownloadJob, InstallPlan, ModVersionPlan, Profile } from '../../src/shared/contracts';
import { Modrinth, cdn, contentId, filename, type Version, type VersionFile, type RemoteProject } from './modrinth';
import { clientBuilds } from '../../src/shared/client-builds';
import { hashFile } from '../game/files';


type Folder='mods'|'resourcepacks'|'shaderpacks';
type PlannedFile=InstallPlan['files'][number]&{folder:Folder;url:string;sha512:string};
interface SealedPlan {view:InstallPlan;files:PlannedFile[];directory:string;signature:string;version:string;loader:string}
interface Inventory {signature:string;hashes:Map<string,string>;recognized:Map<string,Version>;unknown:number;warnings:string[]}
const terminal=new Set(['successful','failed','canceled']);
const linkUnavailable=new Set(['EACCES','EPERM','EXDEV','ENOSYS','ENOTSUP','EOPNOTSUPP']);
const folders:Folder[]=['mods','resourcepacks','shaderpacks'];
const missing=(e:any)=>e?.code==='ENOENT';
function supportsGameVersion(supported:string[],selected:string){
  if(supported.includes(selected))return true;
  const target=/^(\d+)(?:\.(\d+))?\.x$/.exec(selected);
  if(!target)return false;
  return supported.some(value=>{
    const range=/^(\d+)(?:\.(\d+))?\.x$/.exec(value);
    return Boolean(range)&&range![1]===target[1]&&(!range![2]||range![2]===target[2]);
  });
}
async function digest(file:string){const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>512_000_000)throw new Error('Cannot safely inspect this content file.');const hash=createHash('sha512');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
async function safeFolder(root:string,folder?:string){
  const resolved=path.resolve(root);const rootStat=await fs.lstat(resolved).catch(e=>{if(missing(e))return null;throw e;});if(rootStat?.isSymbolicLink()||rootStat&&!rootStat.isDirectory())throw new Error('The game folder must be a normal directory.');
  // Reject junctions/symlinks in every existing ancestor, including content folders.
  for(let current=folder?path.join(resolved,folder):resolved;;current=path.dirname(current)){const stat=await fs.lstat(current).catch(e=>{if(missing(e))return null;throw e;});if(stat?.isSymbolicLink())throw new Error('Linked folders need a dedicated import workflow.');if(path.dirname(current)===current)break;}
}
export {digest as installedFileDigest,safeFolder as safeContentFolder,supportsGameVersion};
export class Installations {
  private plans=new Map<string,SealedPlan>();private jobs:DownloadJob[]=[];private tasks=new Map<string,SealedPlan>();private controllers=new Map<string,AbortController>();
  private iconCache=new Map<string,{until:number;icon?:string}>();
  private versionPlans=new Map<string,{view:ModVersionPlan;directory:string;signature:string;loader:string;disableSources:string[];actions:{source:string;title:string;projectId?:string;version?:Version;file?:VersionFile;alreadyCurrent?:boolean;reason?:string;wasDisabled?:boolean;restore?:boolean}[]}>();
  private running=false;private closing=false;private serial:Promise<unknown>=Promise.resolve();private lastNotice=0;
  constructor(private repository:Repository,readonly provider:Modrinth,private changed:()=>void,private gameBusy:(directory:string)=>boolean=()=>false,private gameBusyDuringOwnedChange:(directory:string)=>boolean=gameBusy){}
  private file(name:string){return path.join(this.repository.directory,name);}
  private async cleanStaging(staging:string){const base=path.resolve(this.file('install-staging')),target=path.resolve(staging);if(path.dirname(target)!==base)throw new Error('Invalid staging cleanup target.');await safeFolder(base);const stat=await fs.lstat(target).catch(e=>{if(missing(e))return null;throw e;});if(!stat)return;if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error('Staging cleanup target is not a normal directory.');await fs.rm(target,{recursive:true,force:true});}
  private persist(){const snapshot=structuredClone(this.jobs);const task=this.serial.then(async()=>{const tmp=this.file('downloads-'+randomUUID()+'.tmp');await fs.writeFile(tmp,JSON.stringify({schema:1,jobs:snapshot},null,2),{flag:'wx'});await fs.rename(tmp,this.file('downloads-v1.json'));});this.serial=task.catch(()=>{});return task;}
  async initialize(){
    try{const file=this.file('downloads-v1.json');const stat=await fs.lstat(file);if(stat.isSymbolicLink()||stat.size>1_000_000)throw new Error('Download history is invalid.');const data=JSON.parse(await fs.readFile(file,'utf8'));if(data.schema!==1||!Array.isArray(data.jobs)||data.jobs.length>200)throw new Error('Download history needs migration.');
      this.jobs=data.jobs.map((j:any)=>{contentId(j.id);contentId(j.projectId);contentId(j.versionId);if(typeof j.profileId!=='string'||typeof j.title!=='string'||typeof j.profileName!=='string'||typeof j.created!=='string')throw new Error('Download history is invalid.');return {id:j.id,projectId:j.projectId,versionId:j.versionId,profileId:j.profileId,title:j.title.slice(0,200),profileName:j.profileName.slice(0,80),state:terminal.has(j.state)?j.state:'failed',bytes:Number(j.bytes)||0,totalBytes:Number(j.totalBytes)||0,created:j.created,updated:new Date().toISOString(),error:terminal.has(j.state)?j.error:'Interrupted when the launcher closed. Review compatibility before retrying.'} as DownloadJob;});
    }catch(e){if(!missing(e))throw e;}
    await this.recover();await this.persist();
  }
  list(){return structuredClone(this.jobs);}
  async contentIcons(profileId:string,kind:ContentKind):Promise<Record<string,string>>{
    if(!['mods','resourcepacks','shaderpacks'].includes(kind))return {};
    this.repository.profile(profileId);
    const rows=await this.repository.entries(profileId,kind),folder=this.repository.contentFolder(profileId,kind);
    const result:Record<string,string>={};
    for(const row of rows)if(row.preview)result[row.id]=row.preview;
    // Embedded artwork always wins and already appears in content:list. Only
    // unrecognized archives need the optional public Modrinth enrichment.
    const archive=kind==='mods'?/\.jar(?:\.disabled)?$/i:/\.(?:jar|zip)$/i;
    const candidates=rows.filter(row=>!row.preview&&!row.directory&&archive.test(row.name)&&row.size>0&&row.size<=128_000_000);
    const hashRows:{id:string;hash:string}[]=[];let total=0;
    for(const row of candidates){
      if(total+row.size>512_000_000)continue;
      try{const hash=await digest(path.join(folder,row.id));hashRows.push({id:row.id,hash});total+=row.size;}catch{/* Unreadable local content retains its category icon. */}
    }
    const hashes=[...new Set(hashRows.map(row=>row.hash))],now=Date.now();
    for(const [hash,cached] of this.iconCache)if(cached.until<=now)this.iconCache.delete(hash);
    const unknown=hashes.filter(hash=>!this.iconCache.has(hash));
    for(let offset=0;offset<unknown.length;offset+=100){
      const batch=unknown.slice(offset,offset+100);
      try{
        const mapped=await this.provider.hashes(batch),projectIds=[...new Set(Object.values(mapped).map(version=>version.projectId))];
        const icons=new Map<string,string|undefined>();let cursor=0;
        await Promise.all(Array.from({length:Math.min(8,projectIds.length)},async()=>{
          while(cursor<projectIds.length){const id=projectIds[cursor++];try{const project=await this.provider.project(id);icons.set(id,project.icon);}catch{/* A failed project lookup is retried after a short cache interval. */}}
        }));
        for(const hash of batch){const version=mapped[hash],icon=version?icons.get(version.projectId):undefined;this.iconCache.set(hash,{until:now+(version&&!icon?60_000:10*60_000),icon});}
      }catch{for(const hash of batch)this.iconCache.set(hash,{until:now+60_000});}
    }
    for(const row of hashRows){const icon=this.iconCache.get(row.hash)?.icon;if(icon)result[row.id]=icon;}
    return result;
  }
  private touch(job:DownloadJob,force=false){job.updated=new Date().toISOString();if(force||Date.now()-this.lastNotice>150){this.lastNotice=Date.now();this.changed();}}
  private async inventory(profile:Profile,identify:boolean):Promise<Inventory>{
    await safeFolder(profile.gameDirectory);const hash=createHash('sha512');const hashes=new Map<string,string>();const candidates:{file:string;size:number}[]=[];let budget=0,unknown=0;const warnings:string[]=[];
    // Version compatibility is a loader-specific mod operation. Shared pack folders may be
    // junctions by design, so inspect only the isolated mod directory for migration plans.
    for(const folder of ['mods'] as const){await safeFolder(profile.gameDirectory,folder);const directory=path.join(profile.gameDirectory,folder);const names=(await fs.readdir(directory).catch(e=>{if(missing(e))return [];throw e;})).sort();if(names.length>2000)throw new Error('This content folder exceeds the safe inspection limit.');
      for(const name of names){filename(name);const file=path.join(directory,name);const stat=await fs.lstat(file);if(stat.isSymbolicLink())throw new Error('Content includes a linked file. Resolve it before installing.');hash.update(`${folder}/${name}:${stat.size}:${stat.mtimeMs}:${stat.ino};`);
        if(identify&&stat.isFile()&&/\.(?:jar|zip)(?:\.disabled)?$/i.test(name)){if(candidates.length>=100||budget+stat.size>512_000_000){unknown++;continue;}budget+=stat.size;candidates.push({file,size:stat.size});}
      }
    }
    for(const c of candidates)hashes.set(c.file,await digest(c.file));
    const mapped=identify?await this.provider.hashes([...new Set(hashes.values())]):{};const recognized=new Map<string,Version>();for(const [file,h] of hashes){if(mapped[h])recognized.set(file,mapped[h]);else unknown++;}
    if(unknown)warnings.push(`${unknown} existing file(s) could not be identified by Modrinth. Their runtime compatibility remains unverified; they will be preserved.`);
    return {signature:hash.digest('hex'),hashes,recognized,unknown,warnings};
  }
  async planVersionSwitch(input:{profileId:string;version:string}):Promise<ModVersionPlan>{
    const profile=structuredClone(this.repository.profile(input?.profileId));
    if(typeof input?.version!=='string'||!input.version.trim()||input.version.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(input.version))throw new Error('Choose a valid Minecraft version.');
    await this.repository.assertProfileModsScoped(profile.id);
    if(profile.loader.toLowerCase()==='vanilla'){
      // Vanilla cannot load mod JARs. Disabling them is a local operation and
      // must remain available without the online compatibility provider.
      const inventory=await this.inventory(profile,false),entries=await this.repository.entries(profile.id,'mods');
      const active=entries.filter(row=>!row.directory&&row.enabled&&/\.jar$/i.test(row.id));
      const reason='Vanilla Minecraft does not load Fabric, Forge, NeoForge or Quilt mods. This file will be kept disabled.';
      const id=randomUUID(),view:ModVersionPlan={id,profileId:profile.id,profileName:profile.name,fromVersion:profile.version,toVersion:input.version,loader:profile.loader,compatible:[],unavailable:active.map(row=>({file:row.id,title:row.name,reason})),unrecognized:[],totalBytes:0,expires:new Date(Date.now()+300000).toISOString()};
      this.versionPlans.set(id,{view,directory:profile.gameDirectory,signature:inventory.signature,loader:profile.loader,disableSources:[],actions:active.map(row=>({source:path.join(profile.gameDirectory,'mods',row.id),title:row.name,reason}))});
      return structuredClone(view);
    }
    const inventory=await this.inventory(profile,true),entries=await this.repository.entries(profile.id,'mods');
    const compatible:ModVersionPlan['compatible']=[],unavailable:ModVersionPlan['unavailable']=[],unrecognized:string[]=[],disableSources:string[]=[],actions:{source:string;title:string;projectId?:string;version?:Version;file?:VersionFile;alreadyCurrent?:boolean;reason?:string;wasDisabled?:boolean;restore?:boolean}[]=[];
    const seen=new Set<string>(),targetNames=new Set<string>();let totalBytes=0;
    const modEntries=entries.filter(row=>!row.directory&&/^.+\.jar(?:\.disabled)?$/i.test(row.name)).sort((a,b)=>Number(b.enabled)-Number(a.enabled));
    for(const entry of modEntries){
      const wasDisabled=!entry.enabled;
      const source=path.join(profile.gameDirectory,'mods',entry.name),hash=inventory.hashes.get(source),installed=hash?inventory.recognized.get(source):undefined;
      // Raichi's own client build is verified by its pinned local manifest and
      // is switched by BundledClientStage during launch. Modrinth cannot identify
      // this private, version-locked JAR; treating it as an unknown third-party
      // mod made a valid 1.21.11 profile stop at the compatibility screen.
      const bundledClient=clientBuilds.find(build=>build.filename.toLowerCase()===entry.name.replace(/\.disabled$/i,'').toLowerCase());
      if(bundledClient&&await hashFile(source,'sha256')===bundledClient.sha256)continue;
      // Launch review is not a mod update request. Preserve an exact installed
      // release that already declares this game/loader, even if its author has
      // since published a newer or differently tagged release. Fabric checks
      // the installed dependency graph when it starts; a catalog miss must not
      // turn a supported installed release into an "unavailable" mod.
      const currentFile=installed?.files.find(file=>file.sha512===hash&&file.name.toLowerCase()===entry.name.toLowerCase());
      if(input.version===profile.version&&!wasDisabled&&installed&&currentFile&&!seen.has(installed.projectId)&&supportsGameVersion(installed.gameVersions,input.version)&&installed.loaders.includes(profile.loader.toLowerCase())&&!installed.loaders.includes('datapack')&&['listed','archived'].includes(installed.status)&&installed.environment.every(value=>!['server_only','dedicated_server_only'].includes(value))){
        seen.add(installed.projectId);targetNames.add(currentFile.name.toLowerCase());
        compatible.push({projectId:installed.projectId,title:entry.name.replace(/\.jar$/i,''),fromFile:entry.name,toFile:currentFile.name,version:installed.number,bytes:0,alreadyCurrent:true});
        actions.push({source,title:entry.name,projectId:installed.projectId,version:installed,file:currentFile,alreadyCurrent:true});continue;
      }
      if(!installed){if(!wasDisabled){const reason='This file is not identified by the compatibility catalog, so it will be disabled to avoid loading an unverified JAR on the new version.';unrecognized.push(entry.name);actions.push({source,title:entry.name,reason});}continue;}
      if(seen.has(installed.projectId)){
        if(wasDisabled&&supportsGameVersion(installed.gameVersions,input.version)&&installed.loaders.includes(profile.loader.toLowerCase())&&!installed.loaders.includes('datapack')&&['listed','archived'].includes(installed.status)&&installed.environment.every(x=>!['server_only','dedicated_server_only'].includes(x))){
          const project=await this.provider.project(installed.projectId),savedFile=installed.files.find(file=>file.sha512===hash&&/\.jar$/i.test(file.name)),priorIndex=actions.findIndex(action=>action.projectId===installed.projectId),prior=priorIndex<0?undefined:actions[priorIndex],missingDependency=installed.dependencies.some(dependency=>dependency.type==='required'&&(
            dependency.projectId?![...inventory.recognized.values()].some(row=>row.projectId===dependency.projectId&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())):
            dependency.versionId?![...inventory.recognized.values()].some(row=>row.id===dependency.versionId&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())):true));
          if(['approved','archived'].includes(project.status)&&project.type==='mod'&&project.clientSide!=='unsupported'&&savedFile&&!missingDependency){
            const target=path.join(profile.gameDirectory,'mods',savedFile.name),existing=await fs.lstat(target).catch(error=>{if(missing(error))return null;throw error;}),vacated=!!prior&&path.resolve(prior.source).toLowerCase()===path.resolve(target).toLowerCase()&&(!prior.wasDisabled&&(!!prior.reason||!!prior.version&&!prior.alreadyCurrent));
            if(!existing||vacated){
              const folded=savedFile.name.toLowerCase(),oldName=prior?.file?.name.toLowerCase();if(targetNames.has(folded)&&oldName!==folded)throw new Error(`Two compatible mods would install as ${savedFile.name}. Resolve the duplicate manually before switching.`);if(oldName)targetNames.delete(oldName);targetNames.add(folded);
              if(prior){if(prior.version&&prior.file&&!prior.alreadyCurrent)totalBytes=Math.max(0,totalBytes-prior.file.size);if(!prior.wasDisabled)disableSources.push(prior.source);actions.splice(priorIndex,1);const compatibleIndex=compatible.findIndex(row=>row.projectId===installed.projectId);if(compatibleIndex>=0)compatible.splice(compatibleIndex,1);const unavailableIndex=unavailable.findIndex(row=>row.file===path.basename(prior.source));if(unavailableIndex>=0)unavailable.splice(unavailableIndex,1);}
              compatible.push({projectId:installed.projectId,title:project.title,fromFile:entry.name,toFile:savedFile.name,version:installed.number,bytes:0,alreadyCurrent:true,wasDisabled:true});
              actions.push({source,title:project.title,projectId:installed.projectId,version:installed,file:savedFile,alreadyCurrent:true,wasDisabled:true,restore:true});
            }
          }
        }
        if(wasDisabled)continue;const reason='A second installed file for this same mod was found; the extra file will be disabled.';unavailable.push({file:entry.name,title:`Duplicate ${installed.projectId}`,reason});actions.push({source,title:`Duplicate ${installed.projectId}`,projectId:installed.projectId,reason});continue;
      }
      seen.add(installed.projectId);
      const project=await this.provider.project(installed.projectId);
      if(project.type!=='mod'||project.status!=='approved'||project.clientSide==='unsupported'){
        if(!wasDisabled){const reason='This file is not a supported client mod release.';unavailable.push({file:entry.name,title:project.title,reason});actions.push({source,title:project.title,projectId:project.id,reason});}continue;
      }
      if(wasDisabled&&supportsGameVersion(installed.gameVersions,input.version)&&installed.loaders.includes(profile.loader.toLowerCase())&&!installed.loaders.includes('datapack')&&['listed','archived'].includes(installed.status)&&installed.environment.every(x=>!['server_only','dedicated_server_only'].includes(x))){
        const savedFile=installed.files.find(file=>file.sha512===hash&&/\.jar$/i.test(file.name)),missingSavedDependency=installed.dependencies.find(dependency=>dependency.type==='required'&&(
          dependency.projectId?![...inventory.recognized.values()].some(row=>row.projectId===dependency.projectId&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())):
          dependency.versionId?![...inventory.recognized.values()].some(row=>row.id===dependency.versionId&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())):true));
        if(savedFile&&!missingSavedDependency){const target=path.join(profile.gameDirectory,'mods',savedFile.name),existing=await fs.lstat(target).catch(error=>{if(missing(error))return null;throw error;});if(!existing){const folded=savedFile.name.toLowerCase();if(targetNames.has(folded))throw new Error(`Two compatible mods would install as ${savedFile.name}. Resolve the duplicate manually before switching.`);targetNames.add(folded);compatible.push({projectId:project.id,title:project.title,fromFile:entry.name,toFile:savedFile.name,version:installed.number,bytes:0,alreadyCurrent:true,wasDisabled:true});actions.push({source,title:project.title,projectId:project.id,version:installed,file:savedFile,alreadyCurrent:true,wasDisabled:true,restore:true});continue;}}
      }
      const releases=await this.provider.versions(project.id,undefined,profile.loader.toLowerCase());
      const candidates=releases.filter(row=>row.projectId===project.id&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())&&['listed','archived'].includes(row.status)&&!row.loaders.includes('datapack')&&row.status==='listed'&&row.channel==='release'&&row.environment.every(x=>!['server_only','dedicated_server_only'].includes(x)));
      const chosen=candidates[0]??releases.find(row=>row.projectId===project.id&&supportsGameVersion(row.gameVersions,input.version)&&row.loaders.includes(profile.loader.toLowerCase())&&row.status==='listed'&&row.channel==='beta'&&row.environment.every(x=>!['server_only','dedicated_server_only'].includes(x)));
      const primary=chosen?.files.find(file=>file.primary)??chosen?.files[0];
      if(!chosen||!primary||!/\.jar$/i.test(primary.name)){
        const reason=`No compatible ${profile.loader} release was found for Minecraft ${input.version}.`;
        if(!wasDisabled){unavailable.push({file:entry.name,title:project.title,reason});actions.push({source,title:project.title,projectId:project.id,reason});}continue;
      }
      const missingDependency=chosen.dependencies.find(dependency=>dependency.type==='required'&&(
        dependency.projectId?![...inventory.recognized.values()].some(installed=>installed.projectId===dependency.projectId&&supportsGameVersion(installed.gameVersions,input.version)&&installed.loaders.includes(profile.loader.toLowerCase())):
        dependency.versionId?![...inventory.recognized.values()].some(installed=>installed.id===dependency.versionId&&supportsGameVersion(installed.gameVersions,input.version)&&installed.loaders.includes(profile.loader.toLowerCase())):true));
      if(missingDependency){if(!wasDisabled){const reason=`A required dependency (${missingDependency.projectId??missingDependency.versionId??missingDependency.fileName??'unknown'}) is not installed for Minecraft ${input.version}; this mod will be disabled instead of left broken.`;unavailable.push({file:entry.name,title:project.title,reason});actions.push({source,title:project.title,projectId:project.id,reason});}continue;}
      const folded=primary.name.toLowerCase();if(targetNames.has(folded))throw new Error(`Two compatible mods would install as ${primary.name}. Resolve the duplicate manually before switching.`);targetNames.add(folded);
      const target=path.join(profile.gameDirectory,'mods',primary.name);let alreadyCurrent=false;
      if(path.resolve(target).toLowerCase()===path.resolve(source).toLowerCase())alreadyCurrent=hash===primary.sha512;
      else {const existing=await fs.lstat(target).catch(error=>{if(missing(error))return null;throw error;});if(existing){if(existing.isSymbolicLink()||!existing.isFile()||await digest(target)!==primary.sha512)throw new Error(`${primary.name} already exists with different content. No files were changed.`);alreadyCurrent=true;}}
      compatible.push({projectId:project.id,title:project.title,fromFile:entry.name,toFile:primary.name,version:chosen.number,bytes:primary.size,alreadyCurrent,wasDisabled});
      if(!alreadyCurrent)totalBytes+=primary.size;
      actions.push({source,title:project.title,projectId:project.id,version:chosen,file:primary,alreadyCurrent,...(wasDisabled?{wasDisabled:true}:{})});
    }
    const id=randomUUID(),view:ModVersionPlan={id,profileId:profile.id,profileName:profile.name,fromVersion:profile.version,toVersion:input.version,loader:profile.loader,compatible,unavailable,unrecognized,totalBytes,expires:new Date(Date.now()+300000).toISOString()};
    for(const [key,row] of this.versionPlans)if(Date.parse(row.view.expires)<Date.now())this.versionPlans.delete(key);
    if(this.versionPlans.size>=40)this.versionPlans.delete(this.versionPlans.keys().next().value!);
    this.versionPlans.set(id,{view,directory:profile.gameDirectory,signature:inventory.signature,loader:profile.loader,disableSources,actions});return structuredClone(view);
  }
  async applyVersionSwitch(input:{planId:string;profileId?:string;strategy:'update'|'disable-all'}):Promise<{updated:number;disabled:number;unrecognized:string[]}>{
    const plan=this.versionPlans.get(contentId(input?.planId));if(!plan||Date.parse(plan.view.expires)<Date.now())throw new Error('This version review expired. Review the switch again.');
    if(input.profileId!==undefined&&input.profileId!==plan.view.profileId)throw new Error('This review belongs to a different profile. Review this profile again.');
    const profile=this.repository.profile(plan.view.profileId);if(profile.gameDirectory!==plan.directory||profile.version!==plan.view.fromVersion||profile.loader!==plan.loader)throw new Error('The profile changed. Review the version switch again.');
    if(profile.version!==plan.view.toVersion&&this.repository.hasPlaystyles(profile.id))throw Error('Create a separate profile to use Playstyles on another Minecraft version.');
    await this.repository.assertProfileModsScoped(profile.id);
    // main's changeContent already holds this transaction's file-change lease.
    // Check actual game/prelaunch activity here, not that same lease again.
    if(this.gameBusyDuringOwnedChange(plan.directory))throw new Error('Close Minecraft before changing its mods or version.');
    if((await this.inventory(profile,false)).signature!==plan.signature)throw new Error('The mods changed after review. Create a new version review.');
    if(input.strategy==='update'&&!plan.disableSources.length&&plan.actions.every(action=>!action.reason&&!action.restore&&action.alreadyCurrent&&path.resolve(action.source).toLowerCase()===path.resolve(plan.directory,'mods',action.file!.name).toLowerCase())){
      if(profile.version!==plan.view.toVersion){
        const launch=profile.launch?{...profile.launch,loaderVersion:''}:undefined;
        await this.repository.updateProfile(profile.id,{version:plan.view.toVersion,...(launch?{launch}:{})});
      }
      this.versionPlans.delete(plan.view.id);
      return {updated:0,disabled:0,unrecognized:plan.view.unrecognized};
    }
    if(input.strategy==='disable-all'){
      const previous=profile.version,previousLaunch=profile.launch;
      // Loader builds are tied to a Minecraft version. Do not carry a Forge/Fabric/Quilt
      // build number from the old version into the new one; let the resolver pick a matching
      // installed Forge build or the compatible loader release for the target version.
      const targetLaunch=profile.launch?{...profile.launch,loaderVersion:''}:undefined;
      if(previous!==plan.view.toVersion)await this.repository.updateProfile(profile.id,{version:plan.view.toVersion,...(targetLaunch?{launch:targetLaunch}:{})});
      try{const result=await this.repository.disableAllMods(profile.id);this.versionPlans.delete(plan.view.id);return {updated:0,disabled:result.disabled,unrecognized:plan.view.unrecognized};}
      catch(error){if(previous!==plan.view.toVersion)await this.repository.updateProfile(profile.id,{version:previous,...(previousLaunch?{launch:previousLaunch}:{})}).catch(()=>{});throw error;}
    }
    const stage=this.file(`migration-staging/${plan.view.id}`),created:string[]=[],moved:{from:string;to:string;backup:string}[]=[],restored:{from:string;to:string}[]=[];
    await safeFolder(this.file('migration-staging'));await fs.mkdir(stage,{recursive:true});await fs.mkdir(this.file('backups'),{recursive:true});
    const replacementActions=plan.actions.filter(action=>action.version&&action.file&&!action.alreadyCurrent);
    try{
      for(const [index,action] of replacementActions.entries()){
        const file=action.file!,response=await this.provider.fetcher(file.url,{redirect:'follow',signal:AbortSignal.timeout(120000),headers:{'User-Agent':`Raichi/${VERSION} (version switch)`}});
        if(response.url)cdn(response.url,true);
        if(!response.ok||!response.body)throw new Error(`Could not download ${file.name} (${response.status}).`);
        const advertised=response.headers.get('content-length');if(advertised&&Number(advertised)!==file.size)throw new Error(`${file.name}: download size changed.`);
        const handle=await fs.open(path.join(stage,String(index)),'wx'),reader=response.body.getReader(),hash=createHash('sha512');let received=0;
        try{for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>file.size)throw new Error(`${file.name}: download exceeded its expected size.`);hash.update(value);let offset=0;while(offset<value.byteLength){const result=await handle.write(value,offset,value.byteLength-offset);offset+=result.bytesWritten;}}await handle.sync();}
        finally{await handle.close();await reader.cancel().catch(()=>{});}
        if(received!==file.size||hash.digest('hex')!==file.sha512)throw new Error(`${file.name}: checksum verification failed. Existing mods are untouched.`);
      }
      if((await this.inventory(profile,false)).signature!==plan.signature)throw new Error('The mods changed during download. Existing files are untouched; review again.');
      const toDisable=[...plan.disableSources,...plan.actions.filter(action=>!action.wasDisabled&&(action.reason||action.version&&(!action.alreadyCurrent||path.resolve(action.source).toLowerCase()!==path.resolve(plan.directory,'mods',action.file!.name).toLowerCase()))).map(action=>action.source)];
      for(const source of [...new Set(toDisable)]){
        const exists=await fs.lstat(source).catch(error=>{if(missing(error))return null;throw error;});if(!exists)throw new Error('A reviewed mod file disappeared. No version change was made.');
        let disabled=`${source}.disabled`;if(await fs.lstat(disabled).then(()=>true).catch(error=>{if(missing(error))return false;throw error;})){const stem=path.basename(source).replace(/\.jar$/i,'');disabled=path.join(path.dirname(source),`${stem}.raichi-${randomUUID()}.jar.disabled`);}
        const backup=this.file(`backups/${randomUUID()}-${path.basename(source)}`);await fs.copyFile(source,backup);await fs.rename(source,disabled);moved.push({from:source,to:disabled,backup});
      }
      for(const action of plan.actions.filter(row=>row.restore&&row.file)){
        const source=action.source,target=path.join(plan.directory,'mods',action.file!.name),stored=await fs.lstat(source).catch(error=>{if(missing(error))return null;throw error;});
        if(!stored||!stored.isFile()||stored.isSymbolicLink()||await digest(source)!==action.file!.sha512)throw new Error('A saved compatible mod copy changed. No version change was made.');
        const existing=await fs.lstat(target).catch(error=>{if(missing(error))return null;throw error;});if(existing)throw new Error(`${action.file!.name} is still in use. No existing mod was overwritten.`);
        await fs.rename(source,target);restored.push({from:source,to:target});
      }
      for(const [index,action] of replacementActions.entries()){
        const target=path.join(plan.directory,'mods',action.file!.name);await fs.mkdir(path.dirname(target),{recursive:true});
        const existing=await fs.lstat(target).catch(error=>{if(missing(error))return null;throw error;});if(existing)throw new Error(`${action.file!.name} appeared during the switch. No existing file was overwritten.`);
        await fs.copyFile(path.join(stage,String(index)),target,constants.COPYFILE_EXCL);created.push(target);
      }
      const targetLaunch=profile.launch?{...profile.launch,loaderVersion:''}:undefined;
      if(profile.version!==plan.view.toVersion)await this.repository.updateProfile(profile.id,{version:plan.view.toVersion,...(targetLaunch?{launch:targetLaunch}:{})});
      this.versionPlans.delete(plan.view.id);this.changed();
      return {updated:replacementActions.length+restored.length,disabled:plan.actions.filter(action=>action.reason).length+plan.disableSources.length,unrecognized:plan.view.unrecognized};
    }catch(error){
      for(const target of created.reverse())await fs.unlink(target).catch(()=>{});
      for(const item of restored.reverse())await fs.rename(item.to,item.from).catch(()=>{});
      for(const item of moved.reverse()){await fs.rename(item.to,item.from).catch(()=>{});await fs.unlink(item.backup).catch(()=>{});}
      throw error;
    }finally{await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});}
  }
  async plan(input:{projectId:string;versionId:string;profileId:string}):Promise<InstallPlan>{
    return this.planSelection({profileId:input?.profileId,roots:[{projectId:input?.projectId,versionId:input?.versionId}]},false);
  }
  async planBatch(input:{profileId:string;roots:{projectId:string;versionId:string}[]}):Promise<InstallPlan>{
    return this.planSelection(input,true);
  }
  async planPlaystyle(profileId:string,recipe:import('../../src/shared/playstyle-recipes').PlaystyleRecipe):Promise<InstallPlan>{
    return this.planSelection({profileId,roots:recipe.files},true,recipe);
  }
  private async planSelection(input:{profileId:string;roots:{projectId:string;versionId:string}[]},batch:boolean,recipe?:import('../../src/shared/playstyle-recipes').PlaystyleRecipe):Promise<InstallPlan>{
    if(!Array.isArray(input?.roots)||!input.roots.length||input.roots.length>64)throw new Error('Choose between 1 and 64 compatible projects.');
    for(const root of input.roots){contentId(root?.projectId);contentId(root?.versionId);}
    const profile=structuredClone(this.repository.profile(input.profileId));const loader=profile.loader.toLowerCase();const inventory=await this.inventory(profile,true);
    const blockers:string[]=[],warnings=[...inventory.warnings,'Metadata checks detect declared dependencies and conflicts. They cannot prove that arbitrary mods, shaders or resource packs work together at runtime.'];
    const files:PlannedFile[]=[];const selected=new Map<string,Version>();const projects=new Map<string,RemoteProject>();const incompatible:{projectId?:string;versionId?:string;title:string}[]=[];
    const compatible=(v:Version,p:RemoteProject)=>supportsGameVersion(v.gameVersions,profile.version)&&(p.type!=='mod'||v.loaders.includes(loader))&&!v.loaders.includes('datapack');
    const resolve=async(v:Version,depth:number)=>{
      if(depth>16||selected.size>=64)throw new Error('Dependency graph exceeds the safe limit.');
      const previous=selected.get(v.projectId);if(previous){if(previous.id!==v.id)blockers.push('Dependencies request different releases of the same project. Choose another root release.');return;}
      selected.set(v.projectId,v);const p=projects.get(v.projectId)??await this.provider.project(v.projectId);projects.set(p.id,p);
      if(!['approved','archived'].includes(p.status)||!['listed','archived'].includes(v.status))blockers.push(`${p.title}: this project/release is not publicly available for installation.`);
      if(p.status==='archived'||v.status==='archived')warnings.push(`${p.title} is archived. Check its maintenance status before using it.`);
      if(p.type==='mod')await this.repository.assertProfileModsScoped(profile.id);
      let folder:Folder|undefined=p.type==='mod'?'mods':p.type==='resourcepack'?'resourcepacks':p.type==='shader'?'shaderpacks':undefined;
      if(!folder||v.loaders.includes('datapack')){blockers.push(`${p.title}: ${v.loaders.includes('datapack')?'data packs require a selected world':'modpacks require a dedicated import workflow'}. This installer will not place them in mods.`);return;}
      if(!supportsGameVersion(v.gameVersions,profile.version))blockers.push(`${p.title} does not support Minecraft ${profile.version}.`);
      if(p.type==='mod'&&!v.loaders.includes(loader))blockers.push(`${p.title} needs ${v.loaders.join(' / ')}; this profile uses ${profile.loader}.`);
      if(p.clientSide==='unsupported'||v.environment.every(x=>['server_only','dedicated_server_only'].includes(x))||p.environment.every(x=>['server_only','dedicated_server_only'].includes(x)))blockers.push(`${p.title} is not intended for the client.`);
      if(v.channel!=='release')warnings.push(`${p.title} is a ${v.channel} release.`);
      if(p.type==='shader')warnings.push('Shader installation requires a compatible shader engine such as Iris or OptiFine. Select it inside Minecraft after installation.');
      const primary=v.files.find(f=>f.primary)??v.files[0];if(!primary||!(folder==='mods'?/\.jar$/i:/\.zip$/i).test(primary.name)){blockers.push(`${p.title} has no supported primary download.`);return;}
      const sameFile=[...inventory.recognized].find(([file,iv])=>iv.id===v.id&&path.dirname(file)===path.join(profile.gameDirectory,folder)&&inventory.hashes.get(file)===primary.sha512)?.[0];
      const installedName=sameFile?path.basename(sameFile):primary.name;const target=path.join(profile.gameDirectory,folder,installedName);let present=false;
      try{const stat=await fs.lstat(target);if(!stat.isFile()||stat.isSymbolicLink())blockers.push(`${primary.name} already exists and is not a regular file.`);else {const existing=inventory.hashes.get(target)??await digest(target);present=existing===primary.sha512;if(!present)blockers.push(`${primary.name} already exists with different contents. It will not be overwritten.`);}}catch(e){if(!missing(e))throw e;}
      for(const [file,installed] of inventory.recognized)if(installed.projectId===v.projectId&&(installed.id!==v.id||path.resolve(file)!==path.resolve(target)))blockers.push(`${p.title} already has a different release/file installed (${path.basename(file)}). Review it in the profile before adding another.`);
      if(files.some(f=>f.folder===folder&&f.name.toLowerCase()===primary.name.toLowerCase()))blockers.push(`Two projects use the filename ${primary.name}.`);
      files.push({projectId:p.id,versionId:v.id,title:p.title,name:installedName,size:primary.size,folder,present,url:primary.url,sha512:primary.sha512});
      for(const dep of v.dependencies){
        if(dep.type==='incompatible'){incompatible.push({...dep,title:p.title});continue;}
        if(dep.type==='optional'){warnings.push(`${p.title}: optional dependency ${dep.projectId??dep.fileName??dep.versionId??'unspecified'} is not included.`);continue;}
        if(dep.type==='embedded')continue;
        if(!dep.versionId&&!dep.projectId){blockers.push(`${p.title}: an external required dependency must be installed manually (${dep.fileName??'unspecified'}).`);continue;}
        let dv:Version|undefined;
        if(dep.versionId)dv=await this.provider.version(dep.versionId);
        else {
          const dp=await this.provider.project(dep.projectId!);const installed=[...inventory.recognized.values()].find(x=>x.projectId===dp.id&&compatible(x,dp));
          dv=selected.get(dp.id)??installed??(await this.provider.versions(dp.id,profile.version,dp.type==='mod'?loader:undefined)).find(x=>compatible(x,dp)&&['listed','archived'].includes(x.status));
        }
        if(!dv){blockers.push(`${p.title}: no compatible release was found for dependency ${dep.projectId}.`);continue;}
        if(dep.projectId&&dv.projectId!==dep.projectId){blockers.push(`${p.title}: required dependency identity is inconsistent.`);continue;}
        await resolve(dv,depth+1);
      }
    };
    for(const choice of input.roots){const project=await this.provider.project(choice.projectId);if(project.id!==choice.projectId)throw new Error('Select the project by its ID.');projects.set(project.id,project);const root=await this.provider.version(choice.versionId);if(root.projectId!==project.id)throw new Error('That release belongs to another project.');await resolve(root,0);}
    // Check both newly selected projects and conflicts declared by recognized installed mods.
    for(const v of inventory.recognized.values())for(const d of v.dependencies)if(d.type==='incompatible')incompatible.push({...d,title:`Installed ${v.projectId}`});
    for(const rule of incompatible)if([...selected.values(),...inventory.recognized.values()].some(v=>rule.versionId?v.id===rule.versionId:v.projectId===rule.projectId))blockers.push(`${rule.title} declares a conflict with ${rule.projectId??rule.versionId}.`);
    if(recipe&&(files.length!==recipe.files.length||recipe.files.some(pin=>!files.some(file=>file.projectId===pin.projectId&&file.versionId===pin.versionId&&file.name===pin.name&&file.size===pin.size&&file.sha512===pin.sha512))))blockers.push('Published file or dependency metadata differs from this Playstyle recipe. Use a base setup or wait for an updated recipe.');
    const totalBytes=files.filter(f=>!f.present).reduce((s,f)=>s+f.size,0);if(totalBytes>1_000_000_000)blockers.push('The installation exceeds the 1 GB transaction limit.');
    const first=input.roots[0],view:InstallPlan={id:randomUUID(),projectId:batch?'raichi-transfer':first.projectId,versionId:batch?randomUUID():first.versionId,profileId:profile.id,profileName:profile.name,title:recipe?.label??(batch?'Compatible content transfer':projects.get(first.projectId)!.title),expires:new Date(Date.now()+300000).toISOString(),files:files.map(({url:_,sha512:__,...f})=>f),totalBytes,blockers:[...new Set(blockers)],warnings:[...new Set(warnings)]};
    for(const [id,p] of this.plans)if(Date.parse(p.view.expires)<Date.now())this.plans.delete(id);if(this.plans.size>=100)this.plans.delete(this.plans.keys().next().value!);
    this.plans.set(view.id,{view,files,directory:profile.gameDirectory,signature:inventory.signature,version:profile.version,loader:profile.loader});return structuredClone(view);
  }
  private async validate(plan:SealedPlan){const p=this.repository.profile(plan.view.profileId);if(this.gameBusy(p.gameDirectory))throw new Error('Close Minecraft before installing content into this folder.');if(p.gameDirectory!==plan.directory||p.version!==plan.version||p.loader!==plan.loader)throw new Error('The target profile changed. Review a new installation plan.');if(plan.files.some(file=>file.folder==='mods'))await this.repository.assertProfileModsScoped(p.id);if((await this.inventory(p,false)).signature!==plan.signature)throw new Error('Minecraft content changed after review. Create a new compatibility plan.');}
  async install(planId:string):Promise<DownloadJob>{
    const plan=this.plans.get(contentId(planId));if(!plan||Date.parse(plan.view.expires)<Date.now())throw new Error('This review expired. Check compatibility again.');if(plan.view.blockers.length)throw new Error('Resolve the compatibility blockers before installing.');await this.validate(plan);
    if(this.jobs.filter(j=>!terminal.has(j.state)).length>=20)throw new Error('The queue is full. Finish or cancel a job first.');
    if(this.gameBusy(plan.directory))throw new Error('Minecraft started during content review. Close it before installing.');
    if([...this.tasks.values()].some(p=>path.resolve(p.directory).toLowerCase()===path.resolve(plan.directory).toLowerCase()))throw new Error('This Minecraft folder already has an installation queued. Wait for it to finish, then review again.');
    const now=new Date().toISOString();const job:DownloadJob={id:randomUUID(),projectId:plan.view.projectId,versionId:plan.view.versionId,profileId:plan.view.profileId,title:plan.view.title,profileName:plan.view.profileName,state:'queued',bytes:0,totalBytes:plan.view.totalBytes,created:now,updated:now};
    while(this.jobs.length>=200){const index=this.jobs.findIndex(j=>terminal.has(j.state));if(index<0)throw new Error('Download history is full.');this.jobs.splice(index,1);}this.jobs.push(job);this.tasks.set(job.id,plan);try{await this.persist();}catch(e){this.jobs=this.jobs.filter(j=>j.id!==job.id);this.tasks.delete(job.id);throw e;}this.plans.delete(planId);this.changed();void this.pump();return structuredClone(job);
  }
  async cancel(id:string){const job=this.jobs.find(j=>j.id===contentId(id));if(!job)throw new Error('Download not found.');if(terminal.has(job.state))return;if(job.state==='installing')throw new Error('The verified files are being committed. Wait for this short step to finish.');const controller=this.controllers.get(id);if(controller)controller.abort();else {job.state='canceled';this.tasks.delete(id);this.touch(job,true);await this.persist();}}
  async retry(id:string){const job=this.jobs.find(j=>j.id===contentId(id));if(!job||!['failed','canceled'].includes(job.state))throw new Error('Only failed or canceled jobs can be retried.');if(job.projectId==='raichi-transfer')throw new Error('Open this profile’s compatible content transfer and review the source again to retry the full batch.');return this.plan({projectId:job.projectId,versionId:job.versionId,profileId:job.profileId});}
  async clear(){const before=this.jobs;this.jobs=this.jobs.filter(j=>!terminal.has(j.state));try{await this.persist();}catch(e){this.jobs=before;throw e;}this.changed();}
  private async download(file:PlannedFile,target:string,job:DownloadJob,signal:AbortSignal){
    const timeout=AbortSignal.any([signal,AbortSignal.timeout(120000)]);const response=await this.provider.fetcher(file.url,{redirect:'follow',signal:timeout,headers:{'User-Agent':`Raichi/${VERSION}`}});if(response.url)cdn(response.url,true);if(!response.ok||!response.body)throw new Error(`Download failed for ${file.name} (${response.status}).`);const advertised=response.headers.get('content-length');if(advertised&&Number(advertised)!==file.size)throw new Error(`${file.name}: download size changed.`);
    const handle=await fs.open(target,'wx');const reader=response.body.getReader();const hash=createHash('sha512');let received=0;
    try{for(;;){signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>file.size)throw new Error(`${file.name}: download exceeds its advertised size.`);hash.update(value);let written=0;while(written<value.byteLength){const r=await handle.write(value,written,value.byteLength-written);written+=r.bytesWritten;}job.bytes+=value.byteLength;this.touch(job);}await handle.sync();}finally{await handle.close();await reader.cancel().catch(()=>{});}
    signal.throwIfAborted();job.state='verifying';this.touch(job,true);if(received!==file.size||hash.digest('hex')!==file.sha512)throw new Error(`${file.name}: checksum verification failed. Nothing was installed.`);
  }
  private async pump(){if(this.running||this.closing)return;this.running=true;
    try{for(;;){const job=this.jobs.find(j=>j.state==='queued');if(!job||this.closing)break;const plan=this.tasks.get(job.id);if(!plan){job.state='failed';job.error='The installation plan was lost. Review before retrying.';await this.persist();continue;}const controller=new AbortController();this.controllers.set(job.id,controller);const staging=this.file('install-staging/'+job.id);const committed:{target:string;sha512:string;ino:number}[]=[];const siblings:string[]=[];
      try{await this.validate(plan);controller.signal.throwIfAborted();await safeFolder(this.file('install-staging'));await fs.mkdir(staging,{recursive:true});job.state='downloading';this.touch(job,true);await this.persist();let index=0;
        for(const f of plan.files){if(f.present)continue;job.state='downloading';job.currentFile=f.name;this.touch(job,true);await this.download(f,path.join(staging,String(index++)),job,controller.signal);}
        await this.validate(plan);controller.signal.throwIfAborted();job.state='installing';this.touch(job,true);await this.persist();
        const journal:{schema:number;profileId:string;directory:string;files:{folder:Folder;name:string;sha512:string;copyFallback?:boolean}[]}={schema:1,profileId:plan.view.profileId,directory:plan.directory,files:plan.files.filter(f=>!f.present).map(f=>({folder:f.folder as Folder,name:f.name,sha512:f.sha512}))};
        const journalPath=path.join(staging,'journal.json');await fs.writeFile(journalPath,JSON.stringify(journal),{flag:'wx'});index=0;
        for(const f of plan.files){if(f.present)continue;await safeFolder(plan.directory,f.folder);const folder=path.join(plan.directory,f.folder);await fs.mkdir(folder,{recursive:true});const target=path.join(folder,f.name);
          // Stage beside the target before committing. A hard link is atomic and
          // preferred; systems that prohibit links use an exclusive copy while the
          // queued job blocks launcher starts for this game directory.
          const sibling=path.join(folder,`.raichi-${job.id}-${index}.part`);await fs.copyFile(path.join(staging,String(index)),sibling,constants.COPYFILE_EXCL);siblings.push(sibling);
          try{await fs.link(sibling,target);}catch(error:any){if(!linkUnavailable.has(error?.code))throw error;
            journal.files[index].copyFallback=true;const journalTemp=journalPath+'.'+randomUUID()+'.tmp';await fs.writeFile(journalTemp,JSON.stringify(journal),{flag:'wx'});await fs.rename(journalTemp,journalPath);
            try{await fs.copyFile(sibling,target,constants.COPYFILE_EXCL);if(await digest(target)!==f.sha512)throw new Error(`${f.name}: staged copy verification failed.`);}catch(copyError){if((copyError as any)?.code!=='EEXIST')await fs.unlink(target).catch(()=>{});throw copyError;}
          }
          const committedStat=await fs.lstat(target);if(!committedStat.isFile()||committedStat.isSymbolicLink()||await digest(target)!==f.sha512)throw new Error(`${f.name}: installed copy verification failed.`);committed.push({target,sha512:f.sha512,ino:committedStat.ino});index++;
        }
        job.state='successful';job.bytes=job.totalBytes;job.error=undefined;job.currentFile=undefined;this.touch(job,true);await this.persist();
      }catch(error){
        for(const c of committed.reverse())try{const stat=await fs.lstat(c.target);if(!stat.isSymbolicLink()&&stat.ino===c.ino&&await digest(c.target)===c.sha512)await fs.unlink(c.target);}catch{}
        job.state=controller.signal.aborted?'canceled':'failed';job.error=controller.signal.aborted?'Canceled. Verified downloads are discarded; existing content is preserved.':error instanceof Error?error.message:'Installation failed.';job.currentFile=undefined;this.touch(job,true);await this.persist().catch(()=>{});
      }finally{this.controllers.delete(job.id);this.tasks.delete(job.id);for(const file of siblings)await fs.unlink(file).catch(()=>{});await this.cleanStaging(staging).catch(()=>{});this.changed();}
    }}finally{this.running=false;}
  }
  private async recover(){
    const base=this.file('install-staging');await safeFolder(base);const ids=await fs.readdir(base).catch(e=>{if(missing(e))return [];throw e;});if(ids.length>200)throw new Error('Too many interrupted installations.');
    for(const id of ids){contentId(id);const staging=path.join(base,id);const stat=await fs.lstat(staging);if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('Installation staging is invalid.');
      const job=this.jobs.find(j=>j.id===id);
      try{const jfile=path.join(staging,'journal.json');const stat=await fs.lstat(jfile);if(stat.isSymbolicLink()||stat.size>100000)throw new Error('Recovery journal is invalid.');const journal=JSON.parse(await fs.readFile(jfile,'utf8'));const p=this.repository.profile(journal.profileId);if(journal.schema!==1||journal.directory!==p.gameDirectory||!Array.isArray(journal.files)||journal.files.length>64)throw new Error('Recovery journal target changed.');
        for(const [index,f] of journal.files.entries()){if(!folders.includes(f.folder)||!/^[0-9a-f]{128}$/.test(f.sha512))throw new Error('Recovery journal is invalid.');filename(f.name);await safeFolder(p.gameDirectory,f.folder);const target=path.join(p.gameDirectory,f.folder,f.name),sibling=path.join(p.gameDirectory,f.folder,`.raichi-${id}-${index}.part`);
          const siblingStat=await fs.lstat(sibling).catch(e=>{if(missing(e))return null;throw e;});
          if(siblingStat&&!siblingStat.isSymbolicLink()){if(job?.state!=='successful')try{const targetStat=await fs.lstat(target);if(!targetStat.isSymbolicLink()&&(targetStat.ino===siblingStat.ino||f.copyFallback===true)&&await digest(target)===f.sha512)await fs.unlink(target);}catch(e){if(!missing(e))throw e;}await fs.unlink(sibling);}
        }
      }catch(e){if(!missing(e))throw e;}
      await this.cleanStaging(staging);
    }
  }
  close(){this.closing=true;for(const controller of this.controllers.values())controller.abort();}
}
