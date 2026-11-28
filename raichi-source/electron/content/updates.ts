import {promises as fs,constants} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
import {VERSION} from '../version';
import type {Repository} from '../repository';
import type {InstalledUpdatePlan,InstalledContentUpdate,Profile,UpdateFolder} from '../../src/shared/contracts';
import {contentId,filename,type Modrinth,type Version,type VersionFile} from './modrinth';
import {installedFileDigest,safeContentFolder,supportsGameVersion} from './installations';

const folders:UpdateFolder[]=['mods','resourcepacks','shaderpacks'];
const missing=(error:any)=>error?.code==='ENOENT';
const key=(value:string)=>path.resolve(value).toLowerCase();
const identity=(stat:{size:number;mtimeMs:number;ino:number})=>`${stat.size}:${stat.mtimeMs}:${stat.ino}`;
const archive=(folder:UpdateFolder,name:string)=>(folder==='mods'?/\.jar(?:\.disabled)?$/i:/\.zip(?:\.disabled)?$/i).test(name);
type Local={folder:UpdateFolder;name:string;source:string;size:number;ino:number;hash?:string;version?:Version;disabled:boolean};
type Action={view:InstalledContentUpdate;local:Local;version:Version;file:VersionFile};
type Sealed={view:InstalledUpdatePlan;profile:Profile;signature:string;locals:Local[];actions:Action[];busy:boolean};
type JournalFile={folder:UpdateFolder;name:string;before:string;after:string;ino:number};
type Journal={schema:1;id:string;profileId:string;directory:string;files:JournalFile[]};
/** Updates only identified, compatible installed files. Unknown content and profile settings are preserved. */
export class ContentUpdates {
  private plans=new Map<string,Sealed>();private warnings:string[]=[];private directories=new Set<string>();private recoveryBlocked=new Set<string>();private uncertainRecovery=false;
  constructor(private repository:Repository,private provider:Modrinth,private changed:()=>void,private gameBusy:(directory:string)=>boolean=()=>false,private now=()=>Date.now()){}
  private root(){return path.join(this.repository.directory,'content-updates');}
  private transaction(id:string){contentId(id);return path.join(this.root(),'transactions',id);}
  private backup(id:string){contentId(id);return path.join(this.root(),'backups',id);}
  private async snapshot(profile:Profile,identify:boolean){
    await safeContentFolder(profile.gameDirectory);const signature=createHash('sha512'),locals:Local[]=[];let bytes=0;
    for(const folder of folders){await safeContentFolder(profile.gameDirectory,folder);const directory=path.join(profile.gameDirectory,folder),names=(await fs.readdir(directory).catch(error=>{if(missing(error))return [];throw error;})).sort();if(names.length>2000)throw new Error('A content folder exceeds the 2,000-file inspection limit.');
      for(const name of names){filename(name);const source=path.join(directory,name),stat=await fs.lstat(source);if(stat.isSymbolicLink())throw new Error('Resolve linked content files before reviewing updates.');signature.update(folder+'/'+name+':'+identity(stat)+';');if(!stat.isFile()||!archive(folder,name))continue;const row:Local={folder,name,source,size:stat.size,ino:stat.ino,disabled:/\.disabled$/i.test(name)};locals.push(row);
        if(identify&&locals.length<=300&&stat.size<=256*1024**2&&bytes+stat.size<=1024**3){bytes+=stat.size;row.hash=await installedFileDigest(source);const after=await fs.lstat(source);if(identity(after)!==identity(stat))throw new Error('Installed content changed during review. Try again.');}
      }
    }
    if(identify){const hashes=[...new Set(locals.flatMap(row=>row.hash?[row.hash]:[]))],mapped:Record<string,Version>={};for(let offset=0;offset<hashes.length;offset+=100)Object.assign(mapped,await this.provider.hashes(hashes.slice(offset,offset+100)));for(const row of locals)if(row.hash){const version=mapped[row.hash];if(version?.files.some(file=>file.sha512===row.hash&&file.size===row.size))row.version=version;}}
    return {signature:signature.digest('hex'),locals};
  }
  private compatible(row:Local,profile:Profile,version:Version){return supportsGameVersion(version.gameVersions,profile.version)&&['listed','archived'].includes(version.status)&&!version.loaders.includes('datapack')&&(row.folder!=='mods'||profile.loader.toLowerCase()!=='vanilla'&&version.loaders.includes(profile.loader.toLowerCase()))&&(row.folder!=='shaderpacks'||version.loaders.some(loader=>row.version?.loaders.includes(loader)));}
  private constraints(locals:Local[],actions:Action[],selected:Set<string>,profile:Profile){
    const changed=actions.filter(action=>selected.has(action.view.id)),bySource=new Map(changed.map(action=>[action.local.source,action])),effective=locals.filter(row=>row.version).map(row=>({row,version:bySource.get(row.source)?.version??row.version!})),active=effective.filter(item=>!item.row.disabled),blocked=new Map<string,string>();
    const matches=(rule:Version['dependencies'][number],version:Version)=>Boolean((rule.projectId||rule.versionId)&&(!rule.projectId||rule.projectId===version.projectId)&&(!rule.versionId||rule.versionId===version.id));
    const usable=(item:typeof effective[number])=>supportsGameVersion(item.version.gameVersions,profile.version)&&(item.row.folder!=='mods'||item.version.loaders.includes(profile.loader.toLowerCase()));
    for(const action of changed){const candidates=action.local.disabled?effective:active;for(const rule of action.version.dependencies){
      if(rule.type==='required'&&!candidates.some(item=>item.row.source!==action.local.source&&matches(rule,item.version)&&usable(item)))blocked.set(action.view.id,'A required installed dependency ('+(rule.projectId??rule.versionId??rule.fileName??'external file')+') is missing or does not match this selection. Install/review that dependency first.');
      if(!action.local.disabled&&rule.type==='incompatible'&&active.some(item=>item.row.source!==action.local.source&&matches(rule,item.version)))blocked.set(action.view.id,'The update declares a conflict with another enabled installed file.');
    }}
    // Preserve exact-version requirements and conflicts declared by existing enabled dependants.
    for(const owner of active){if(bySource.has(owner.row.source))continue;for(const rule of owner.version.dependencies){for(const action of changed.filter(row=>!row.local.disabled)){
      if(rule.type==='required'&&matches(rule,action.local.version!)&&!active.some(item=>matches(rule,item.version)&&usable(item)))blocked.set(action.view.id,'An enabled installed file requires the existing release. Update its dependant first.');
      if(rule.type==='incompatible'&&matches(rule,action.version))blocked.set(action.view.id,'An enabled installed file declares a conflict with this update.');
    }}}
    return blocked;
  }
  async plan(input:{profileId:string}):Promise<InstalledUpdatePlan>{
    const profile=structuredClone(this.repository.profile(input?.profileId));if(this.gameBusy(profile.gameDirectory)||this.directories.has(key(profile.gameDirectory)))throw new Error('Close Minecraft and finish content changes before checking updates.');
    if(this.uncertainRecovery||this.recoveryBlocked.has(key(profile.gameDirectory)))throw new Error('Saved update recovery files need review before this folder can be updated again. Original backups were preserved.');
    const scan=await this.snapshot(profile,true),preserved:InstalledUpdatePlan['preserved']=[],actions:Action[]=[];let current=0,cursor=0;
    const counts=new Map<string,number>();for(const row of scan.locals)if(row.version)counts.set(row.version.projectId,(counts.get(row.version.projectId)??0)+1);
    await Promise.all(Array.from({length:Math.min(6,scan.locals.length)},async()=>{while(cursor<scan.locals.length){const row=scan.locals[cursor++];const keep=(reason:string)=>preserved.push({folder:row.folder,file:row.name,reason});
      if(!row.hash){keep('Outside the bounded inspection budget; preserved for a later review.');continue;}if(!row.version){keep('This exact file is not identified by the content catalog.');continue;}if(counts.get(row.version.projectId)!==1){keep('More than one installed file belongs to this project. Resolve duplicate releases before updating.');continue;}
      if(!this.compatible(row,profile,row.version)||row.version.environment.every(value=>['server_only','dedicated_server_only'].includes(value))){keep('The installed release does not declare support for this Minecraft version, loader, client or shader engine.');continue;}
      const matched=row.version.files.find(file=>file.sha512===row.hash);if(!matched?.primary&&row.version.files.length>1){keep('This is an alternate download. Update its specific variant manually.');continue;}
      try{const project=await this.provider.project(row.version.projectId),type=row.folder==='mods'?'mod':row.folder==='resourcepacks'?'resourcepack':'shader';if(project.id!==row.version.projectId||project.type!==type||project.status!=='approved'||project.clientSide==='unsupported'||project.environment.every(value=>['server_only','dedicated_server_only'].includes(value))){keep('This project is not an approved client '+type+'.');continue;}
        const versions=await this.provider.versions(project.id,profile.version,row.folder==='mods'?profile.loader.toLowerCase():undefined),version=versions.filter(value=>value.projectId===project.id&&value.status==='listed'&&value.channel==='release'&&this.compatible(row,profile,value)&&value.environment.every(value=>!['server_only','dedicated_server_only'].includes(value))).sort((a,b)=>b.published.localeCompare(a.published))[0];
        if(!version||version.id===row.version.id||!Number.isFinite(Date.parse(version.published))||!Number.isFinite(Date.parse(row.version.published))||Date.parse(version.published)<=Date.parse(row.version.published)){current++;continue;}
        const file=version.files.find(value=>value.primary)??version.files[0];if(!file||!(row.folder==='mods'?/\.jar$/i:/\.zip$/i).test(file.name)){keep('The latest release has no supported primary archive.');continue;}
        if(file.sha512===row.hash){current++;continue;}const view:InstalledContentUpdate={id:randomUUID(),folder:row.folder,file:row.name,title:project.title,current:row.version.number,latest:version.number,disabled:row.disabled,bytes:file.size};actions.push({view,local:row,version,file});
      }catch{keep('The project could not be checked online. Its installed file is unchanged.');}
    }}));
    actions.sort((a,b)=>a.local.folder.localeCompare(b.local.folder)||a.local.name.localeCompare(b.local.name));
    while(true){const blocked=this.constraints(scan.locals,actions,new Set(actions.map(action=>action.view.id)),profile);if(!blocked.size)break;for(let n=actions.length-1;n>=0;n--)if(blocked.has(actions[n].view.id)){const action=actions.splice(n,1)[0];preserved.push({folder:action.local.folder,file:action.local.name,reason:blocked.get(action.view.id)!});}}
    let bytes=0;for(let n=actions.length-1;n>=0;n--){const action=actions[n];if(n>=128||bytes+action.file.size>1024**3){actions.splice(n,1);preserved.push({folder:action.local.folder,file:action.local.name,reason:'Outside the 128-file / 1 GiB update batch. Check again after this batch.'});}else bytes+=action.file.size;}
    while(true){const blocked=this.constraints(scan.locals,actions,new Set(actions.map(action=>action.view.id)),profile);if(!blocked.size)break;for(let n=actions.length-1;n>=0;n--)if(blocked.has(actions[n].view.id)){const action=actions.splice(n,1)[0];preserved.push({folder:action.local.folder,file:action.local.name,reason:blocked.get(action.view.id)!});}}
    const view:InstalledUpdatePlan={id:randomUUID(),profileId:profile.id,profileName:profile.name,version:profile.version,loader:profile.loader,expires:new Date(this.now()+300000).toISOString(),updates:actions.map(action=>action.view),preserved:preserved.sort((a,b)=>a.folder.localeCompare(b.folder)||a.file.localeCompare(b.file)),current,warnings:[...this.warnings,'Updates retain each existing filename and disabled state. Catalog metadata checks declared compatibility; it cannot prove runtime compatibility with unknown content.'],totalBytes:actions.reduce((sum,action)=>sum+action.file.size,0)};
    for(const [id,plan]of this.plans)if(Date.parse(plan.view.expires)<this.now())this.plans.delete(id);if(this.plans.size>=24)this.plans.delete(this.plans.keys().next().value!);this.plans.set(view.id,{view,profile,signature:scan.signature,locals:scan.locals,actions,busy:false});return structuredClone(view);
  }
  private async validate(plan:Sealed,selected:Action[]){
    if(this.uncertainRecovery||this.recoveryBlocked.has(key(plan.profile.gameDirectory)))throw new Error('Resolve the preserved update recovery before applying more updates.');
    const current=this.repository.profile(plan.profile.id);if(current.gameDirectory!==plan.profile.gameDirectory||current.version!==plan.profile.version||current.loader!==plan.profile.loader)throw new Error('The selected profile changed. Review its updates again.');if(this.gameBusy(current.gameDirectory))throw new Error('Close Minecraft and finish current installations before applying updates.');
    if((await this.snapshot(current,false)).signature!==plan.signature)throw new Error('Installed content changed after review. Check for updates again.');
    for(const action of selected){await safeContentFolder(current.gameDirectory,action.local.folder);const stat=await fs.lstat(action.local.source);if(!stat.isFile()||stat.isSymbolicLink()||stat.ino!==action.local.ino||await installedFileDigest(action.local.source)!==action.local.hash)throw new Error('A reviewed file changed after the update check. No files were replaced.');}
  }
  private sibling(journal:Journal,index:number,suffix:'old'|'new'){const row=journal.files[index];return path.join(journal.directory,row.folder,`.raichi-update-${journal.id}-${index}.${suffix}`);}
  private async regular(file:string){const stat=await fs.lstat(file).catch(error=>{if(missing(error))return undefined;throw error;});if(stat&&(!stat.isFile()||stat.isSymbolicLink()))throw new Error('Update recovery encountered a linked or non-file entry. It was preserved.');return stat;}
  private async download(file:VersionFile,target:string){
    const response=await this.provider.fetcher(file.url,{redirect:'error',signal:AbortSignal.timeout(120000),headers:{'User-Agent':`Raichi/${VERSION} (installed content update)`}});if(!response.ok||!response.body)throw new Error('Could not download '+file.name+' ('+response.status+').');const length=response.headers.get('content-length');if(length&&Number(length)!==file.size)throw new Error('The update download size changed. Existing files are untouched.');
    const reader=response.body.getReader(),handle=await fs.open(target,'wx'),hash=createHash('sha512');let received=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>file.size)throw new Error('An update exceeded its declared size. Existing files are untouched.');hash.update(value);let offset=0;while(offset<value.byteLength){const written=await handle.write(value,offset,value.byteLength-offset);if(!written.bytesWritten)throw new Error('The update download could not be written.');offset+=written.bytesWritten;}}await handle.sync();}finally{await handle.close();await reader.cancel().catch(()=>{});}
    if(received!==file.size||hash.digest('hex')!==file.sha512)throw new Error('An update failed its SHA-512 verification. Existing files are untouched.');
  }
  private async writeJournal(stage:string,journal:Journal){const handle=await fs.open(path.join(stage,'journal.json'),'wx');try{await handle.writeFile(JSON.stringify(journal));await handle.sync();}finally{await handle.close();}}
  private async clean(stage:string){
    if(path.dirname(stage)!==path.join(this.root(),'transactions')||!/^[-a-f\d]{36}$/.test(path.basename(stage)))throw new Error('Refused update cleanup outside its owned transaction.');await safeContentFolder(stage);const names=await fs.readdir(stage).catch(error=>{if(missing(error))return [];throw error;});
    if(names.some(name=>!['journal.json','complete'].includes(name)&&!/^download-\d{1,3}$/.test(name)))throw new Error('Unexpected files were left in update recovery. They were preserved.');for(const name of names){const file=path.join(stage,name);await this.regular(file);await fs.unlink(file);}await fs.rmdir(stage).catch(error=>{if(!missing(error))throw error;});
  }
  private async restore(journal:Journal,committed:boolean){
    await safeContentFolder(journal.directory);let complete=true;
    for(let index=journal.files.length-1;index>=0;index--){const row=journal.files[index];await safeContentFolder(journal.directory,row.folder);const target=path.join(journal.directory,row.folder,row.name),old=this.sibling(journal,index,'old'),fresh=this.sibling(journal,index,'new');
      try{const oldStat=await this.regular(old),freshStat=await this.regular(fresh),targetStat=await this.regular(target);
        if(committed){if(oldStat){if(oldStat.ino!==row.ino||await installedFileDigest(old)!==row.before){complete=false;continue;}await fs.unlink(old);}}
        else if(oldStat){if(oldStat.ino!==row.ino){complete=false;continue;}if(targetStat){if(!freshStat||targetStat.ino!==freshStat.ino||await installedFileDigest(target)!==row.after){complete=false;continue;}await fs.unlink(target);}await fs.rename(old,target);}
        else if(!targetStat||targetStat.ino!==row.ino||await installedFileDigest(target)!==row.before){complete=false;continue;}
        if(freshStat){if(await installedFileDigest(fresh)!==row.after){complete=false;continue;}await fs.unlink(fresh);}
      }catch{complete=false;}
    }
    return complete;
  }
  async apply(input:{profileId:string;planId:string;selectedIds:string[]}):Promise<{updated:number;backupId:string}>{
    const plan=this.plans.get(contentId(input?.planId));if(!plan||Date.parse(plan.view.expires)<this.now())throw new Error('This update review expired. Check for updates again.');if(input.profileId!==plan.profile.id)throw new Error('This update review belongs to a different profile.');
    if(!Array.isArray(input.selectedIds)||!input.selectedIds.length||input.selectedIds.length>128||input.selectedIds.some(id=>typeof id!=='string')||new Set(input.selectedIds).size!==input.selectedIds.length)throw new Error('Select between 1 and 128 reviewed updates.');const ids=new Set(input.selectedIds),selected=plan.actions.filter(action=>ids.has(action.view.id));if(selected.length!==ids.size)throw new Error('An update selection was not part of this review.');
    const blocked=this.constraints(plan.locals,plan.actions,ids,plan.profile);if(blocked.size)throw new Error([...blocked.values()][0]);const directory=key(plan.profile.gameDirectory);if(plan.busy||this.directories.has(directory))throw new Error('Updates are already being applied to this Minecraft folder.');plan.busy=true;this.directories.add(directory);
    const id=randomUUID(),stage=this.transaction(id),backup=this.backup(id),journal:Journal={schema:1,id,profileId:plan.profile.id,directory:plan.profile.gameDirectory,files:selected.map(action=>({folder:action.local.folder,name:action.local.name,before:action.local.hash!,after:action.file.sha512,ino:action.local.ino}))};let journaled=false,committed=false;
    try{
      await this.validate(plan,selected);await safeContentFolder(stage);await fs.mkdir(stage,{recursive:true});
      for(const [index,action]of selected.entries())await this.download(action.file,path.join(stage,'download-'+index));
      await this.validate(plan,selected);await safeContentFolder(backup);await fs.mkdir(backup,{recursive:true});
      for(const [index,action]of selected.entries()){const copy=path.join(backup,index+'.original');await fs.copyFile(action.local.source,copy,constants.COPYFILE_EXCL);if(await installedFileDigest(copy)!==action.local.hash)throw new Error('An installed file changed while its backup was created. Existing files are untouched.');}
      await fs.writeFile(path.join(backup,'manifest.json'),JSON.stringify({schema:1,created:new Date(this.now()).toISOString(),profileId:plan.profile.id,files:journal.files.map((row,index)=>({folder:row.folder,name:row.name,sha512:row.before,backup:index+'.original'}))}),{flag:'wx'});
      await this.validate(plan,selected);await this.writeJournal(stage,journal);journaled=true;
      for(const [index,action]of selected.entries()){
        await safeContentFolder(plan.profile.gameDirectory,action.local.folder);if(this.gameBusy(plan.profile.gameDirectory))throw new Error('Minecraft started while updates were being prepared. The original files will be restored.');
        const fresh=this.sibling(journal,index,'new'),old=this.sibling(journal,index,'old');await fs.copyFile(path.join(stage,'download-'+index),fresh,constants.COPYFILE_EXCL);if(await installedFileDigest(fresh)!==action.file.sha512)throw new Error('A verified update changed before installation. Original files will be restored.');
        const original=await this.regular(action.local.source);if(original?.ino!==action.local.ino||await installedFileDigest(action.local.source)!==action.local.hash)throw new Error('A reviewed file changed before replacement. The original files will be restored.');
        if(await this.regular(old))throw new Error('An update recovery filename already exists. No file was overwritten.');await fs.rename(action.local.source,old);if(await installedFileDigest(old)!==action.local.hash)throw new Error('An installed file changed during replacement. It will be restored.');await fs.link(fresh,action.local.source);
      }
      const complete=await fs.open(path.join(stage,'complete'),'wx');try{await complete.writeFile(id);await complete.sync();}finally{await complete.close();}committed=true;this.plans.delete(plan.view.id);
      try{const clean=await this.restore(journal,true);if(clean)await this.clean(stage);else throw new Error('Recovery files changed.');}catch{this.recoveryBlocked.add(directory);this.warnings.push('A completed update has saved recovery files that need manual review.');}try{this.changed();}catch{}return {updated:selected.length,backupId:id};
    }catch(error){if(journaled&&!committed){const restored=await this.restore(journal,false);if(restored)await this.clean(stage);else{this.recoveryBlocked.add(directory);this.warnings.push('An interrupted update has preserved recovery files. Review content-updates in launcher data before updating again.');throw new Error('An update failed and an externally changed file prevented automatic recovery. Original backups and recovery files were preserved. '+(error instanceof Error?error.message:''));}}else if(!journaled)await this.clean(stage).catch(()=>{});throw error;
    }finally{plan.busy=false;this.directories.delete(directory);}
  }
  async initialize(){
    const base=path.join(this.root(),'transactions');await safeContentFolder(base);const ids=await fs.readdir(base).catch(error=>{if(missing(error))return [];throw error;});if(ids.length>200){this.warnings.push('There are too many saved update recovery folders. They were preserved for manual review.');return;}
    for(const id of ids){let recoveryDirectory:string|undefined;try{if(!/^[-a-f\d]{36}$/.test(id))throw new Error('Unknown transaction folder.');const stage=this.transaction(id);await safeContentFolder(stage);const journalFile=path.join(stage,'journal.json'),stat=await this.regular(journalFile);if(!stat){await this.clean(stage);continue;}if(stat.size>100000)throw new Error('Recovery journal is too large.');const journal=JSON.parse(await fs.readFile(journalFile,'utf8')) as Journal;
      if(journal.schema!==1||journal.id!==id||typeof journal.profileId!=='string'||typeof journal.directory!=='string'||!Array.isArray(journal.files)||!journal.files.length||journal.files.length>128||journal.directory!==this.repository.profile(journal.profileId).gameDirectory)throw new Error('Recovery target changed.');const names=new Set<string>();
      recoveryDirectory=journal.directory;for(const row of journal.files){if(!folders.includes(row.folder)||!archive(row.folder,filename(row.name))||!Number.isFinite(row.ino)||!Number.isInteger(row.ino)||row.ino<0||!/^[a-f\d]{128}$/.test(row.before)||!/^[a-f\d]{128}$/.test(row.after)||names.has(row.folder+'/'+row.name.toLowerCase()))throw new Error('Recovery file metadata is invalid.');names.add(row.folder+'/'+row.name.toLowerCase());}
      if(this.gameBusy(journal.directory))throw new Error('The game folder is busy.');const marker=await this.regular(path.join(stage,'complete'));if(marker&&(marker.size>100||await fs.readFile(path.join(stage,'complete'),'utf8')!==id))throw new Error('Recovery completion marker is invalid.');if(await this.restore(journal,Boolean(marker)))await this.clean(stage);else throw new Error('An externally changed file needs review.');
    }catch{if(recoveryDirectory)this.recoveryBlocked.add(key(recoveryDirectory));else this.uncertainRecovery=true;this.warnings.push('An interrupted content update was preserved for recovery. Check the launcher data content-updates folder before updating again.');}}
  }
}
