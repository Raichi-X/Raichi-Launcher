import {createHash,randomUUID} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {Repository} from '../repository';
import type {Profile} from '../../src/shared/contracts';
import type {ContentTransferInput,ContentTransferReview,TransferKind} from '../../src/shared/content-transfer';
import {installedFileDigest,safeContentFolder,supportsGameVersion,type Installations} from './installations';
import {filename,type Modrinth,type Version} from './modrinth';

const kinds:TransferKind[]=['mods','resourcepacks','shaderpacks'];
const missing=(error:any)=>error?.code==='ENOENT';
const key=(value:string)=>path.resolve(value).toLowerCase();
interface Snapshot {signature:string;files:{path:string;file:string;kind:TransferKind;sha512:string}[];omitted:ContentTransferReview['omitted']}
export interface AlternateTransferIdentification {
 configured():Promise<boolean>;
 identifyFiles(files:{path:string;sha512:string}[]):Promise<{path:string;projectId:number;fileId:number}[]>;
 compatibleFiles(projectId:number,input:{gameVersion:string;loader?:string;kind:TransferKind}):Promise<{id:number}[]>;
}
/** Downloads compatible published releases into the target; the source is never modified. */
export class ContentTransfer {
 private reviews=new Map<string,{view:ContentTransferReview;input:ContentTransferInput;source:Profile;target:Profile;signature:string}>();
 constructor(private repository:Repository,private provider:Modrinth,private installations:Installations,private busy:(directory:string)=>boolean=()=>false,private alternate?:()=>AlternateTransferIdentification|undefined){}
 private profiles(input:ContentTransferInput){
  if(!input||!Array.isArray(input.kinds)||!input.kinds.length||input.kinds.length>3||input.kinds.some(value=>!kinds.includes(value))||new Set(input.kinds).size!==input.kinds.length)throw Error('Choose mods, resource packs or shaders to bring.');
  const target=structuredClone(this.repository.profile(input.targetProfileId));
  let source:Profile;
  if(input.source==='previous'){
   if(typeof target.previousSharedDirectory!=='string'||!path.isAbsolute(target.previousSharedDirectory))throw Error('This profile has no reviewed previous shared folder.');
   source={...target,name:'Previous shared folder',gameDirectory:target.previousSharedDirectory};
  }else{
   source=structuredClone(this.repository.profile(input.sourceProfileId));
   if(source.id===target.id)throw Error('Choose a source and a separate destination folder.');
  }
  const a=key(source.gameDirectory),b=key(target.gameDirectory);
  if(a===b||a.startsWith(b+path.sep)||b.startsWith(a+path.sep))throw Error('Choose a source and a separate destination folder.');
  if(!target.privateContent||!target.independentSettings||target.shareContent)throw Error('Compatible content can only be brought into a separate profile.');
  if(this.busy(source.gameDirectory)||this.busy(target.gameDirectory))throw Error('Close Minecraft and finish content changes before reviewing this transfer.');
  return{source,target};
 }
 private async snapshot(profile:Profile,selected:TransferKind[]):Promise<Snapshot>{
  await safeContentFolder(profile.gameDirectory);
  const signature=createHash('sha512'),files:Snapshot['files']=[],omitted:Snapshot['omitted']=[];let total=0;
  for(const kind of kinds.filter(value=>selected.includes(value))){
   await safeContentFolder(profile.gameDirectory,kind);
   const directory=path.join(profile.gameDirectory,kind),names=(await fs.readdir(directory).catch(error=>{if(missing(error))return[];throw error;})).sort();
   if(names.length>2000)throw Error('The source folder exceeds the inspection limit.');
   for(const name of names){
    filename(name);const file=path.join(directory,name),before=await fs.lstat(file);
    if(before.isSymbolicLink())throw Error('Source content contains a linked file. Choose its original installation instead.');
    signature.update(`${kind}/${name}:${before.size}:${before.mtimeMs}:${before.ino};`);
    if(!before.isFile())continue;
    if(/\.disabled$/i.test(name)){omitted.push({file:name,reason:'Disabled in the source profile; it stays disabled there and is not brought over.'});continue;}
    if(!(kind==='mods'?/\.jar$/i:/\.zip$/i).test(name)){omitted.push({file:name,reason:'This is not a supported published mod or pack archive.'});continue;}
    if(files.length>=100||before.size>512_000_000||total+before.size>1_000_000_000)throw Error('Choose a smaller source library: up to 100 archives and 1 GB can be reviewed at once.');
    const sha512=await installedFileDigest(file),after=await fs.lstat(file);
    if(before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ino!==after.ino)throw Error('Source content changed while it was being reviewed. Retry.');
    total+=before.size;signature.update(sha512);files.push({path:file,file:name,kind,sha512});
   }
  }
  return{signature:signature.digest('hex'),files,omitted};
 }
 async review(input:ContentTransferInput):Promise<ContentTransferReview>{
  const {source,target}=this.profiles(input),snapshot=await this.snapshot(source,input.kinds),mapped=await this.provider.hashes([...new Set(snapshot.files.map(file=>file.sha512))]);
  const selected:ContentTransferReview['selected']=[],omitted=[...snapshot.omitted],warnings=['Only published compatible releases are downloaded. Source mods, settings, worlds and accounts are left untouched.'],roots:{projectId:string;versionId:string}[]=[],seen=new Set<string>();
  const unknown=snapshot.files.filter(file=>!mapped[file.sha512]),alternate=this.alternate?.();
  let alternateMatches:{path:string;projectId:number;fileId:number}[]=[];
  if(unknown.length){
   if(alternate&&await alternate.configured()){try{alternateMatches=await alternate.identifyFiles(unknown);}catch{warnings.push('CurseForge identification could not finish. Unidentified files are omitted from this transfer.');}}
   else warnings.push('CurseForge identification requires your registered API access in Discover. Unknown files are omitted rather than guessed.');
  }
  for(const file of snapshot.files){
   const installed=mapped[file.sha512];
   if(!installed){
    const match=alternateMatches.find(row=>key(row.path)===key(file.path));let reason='This exact file was not identified by the configured catalog. It was omitted; filenames are never used to guess a download.';
    if(match){let available=false;try{available=!!(await alternate!.compatibleFiles(match.projectId,{gameVersion:target.version,loader:file.kind==='mods'?target.loader:undefined,kind:file.kind})).length;}catch{/* Review can still continue for identified Modrinth projects. */}reason=available?'Identified on CurseForge with a compatible release. Install it through Discover → CurseForge; it is not part of this Modrinth transfer transaction.':'Identified on CurseForge, but no permitted compatible download was found for this target.';}
    omitted.push({file:file.file,reason});continue;
   }
   if(seen.has(installed.projectId)){omitted.push({file:file.file,reason:'A second file for the same project was found in the source. Only one target release is selected.'});continue;}
   seen.add(installed.projectId);
   if(file.kind==='mods'&&target.loader==='vanilla'){omitted.push({file:file.file,reason:'Vanilla does not load mod JARs. Choose a compatible mod loader to bring mods.'});continue;}
   try{
    const project=await this.provider.project(installed.projectId),expected=file.kind==='mods'?'mod':file.kind==='resourcepacks'?'resourcepack':'shader';
    if(project.type!==expected||!['approved','archived'].includes(project.status)||project.clientSide==='unsupported')throw Error('This is not a publicly available client project for this category.');
    const eligible=(version:Version)=>version.projectId===project.id&&supportsGameVersion(version.gameVersions,target.version)&&(file.kind!=='mods'||version.loaders.includes(target.loader.toLowerCase()))&&!version.loaders.includes('datapack')&&['listed','archived'].includes(version.status)&&!version.environment.every(value=>['server_only','dedicated_server_only'].includes(value))&&version.files.some(download=>(file.kind==='mods'?/\.jar$/i:/\.zip$/i).test(download.name));
    const releases=eligible(installed)?[installed]:(await this.provider.versions(project.id,target.version,file.kind==='mods'?target.loader.toLowerCase():undefined)).filter(eligible);
    const chosen=releases.find(version=>version.channel==='release')??releases[0];
    if(!chosen){omitted.push({file:file.file,reason:`No published compatible release was found for Minecraft ${target.version}${file.kind==='mods'?' / '+target.loader:''}.`});continue;}
    roots.push({projectId:project.id,versionId:chosen.id});selected.push({file:file.file,title:project.title,kind:file.kind,version:chosen.number,changedRelease:chosen.id!==installed.id});
   }catch(error){omitted.push({file:file.file,reason:error instanceof Error?error.message:'This project could not be reviewed.'});}
  }
  const plan=roots.length?await this.installations.planBatch({profileId:target.id,roots}):undefined;
  if((await this.snapshot(source,input.kinds)).signature!==snapshot.signature)throw Error('Source content changed while compatibility was checked. Review it again.');
  const ticket=randomUUID(),expires=plan?.expires??new Date(Date.now()+300000).toISOString(),view:ContentTransferReview={ticket,sourceName:source.name,targetName:target.name,targetVersion:target.version,targetLoader:target.loader,expires,plan,selected,omitted,warnings};
  for(const[id,row]of this.reviews)if(Date.parse(row.view.expires)<=Date.now())this.reviews.delete(id);if(this.reviews.size>=20)this.reviews.delete(this.reviews.keys().next().value!);
  this.reviews.set(ticket,{view,input:structuredClone(input),source,target,signature:snapshot.signature});return structuredClone(view);
 }
 async apply(input:{ticket:string}){
  const saved=this.reviews.get(input?.ticket);if(!saved||Date.parse(saved.view.expires)<=Date.now())throw Error('This transfer review expired. Review the source again.');
  const {source,target}=this.profiles(saved.input);
  if(key(source.gameDirectory)!==key(saved.source.gameDirectory)||source.version!==saved.source.version||source.loader!==saved.source.loader||key(target.gameDirectory)!==key(saved.target.gameDirectory)||target.version!==saved.target.version||target.loader!==saved.target.loader)throw Error('A profile changed after review. Review the transfer again.');
  if((await this.snapshot(source,saved.input.kinds)).signature!==saved.signature)throw Error('Source content changed after review. No files were installed. Review it again.');
  if(!saved.view.plan?.files.length)throw Error('There are no compatible published files to install.');
  // Installations owns the destination lease, verification, staging and rollback.
  const job=await this.installations.install(saved.view.plan.id);this.reviews.delete(input.ticket);return job;
 }
 release(input:{ticket:string}){this.reviews.delete(input?.ticket);}
 close(){this.reviews.clear();}
}
