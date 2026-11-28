import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import type {Fetcher} from './modrinth';
import {filename} from './modrinth';
import type {CurseForgeKeyStore} from './curseforge-key';
import type {CurseForgeFile,CurseForgeKind,CurseForgeProject,CurseForgeSearchInput,CurseForgeSearchResult} from '../../src/shared/curseforge-contracts';

const classes:Record<CurseForgeKind,number>={mod:6,resourcepack:12,shader:6552};
const loaders:Record<string,number>={forge:1,fabric:4,quilt:5,neoforge:6};
const text=(value:unknown,max=200)=>{if(typeof value!=='string'||value.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw Error('CurseForge returned invalid metadata.');return value;};
export function curseForgeId(value:unknown):number{if(!Number.isSafeInteger(value)||Number(value)<1||Number(value)>2147483647)throw Error('Choose a valid CurseForge project or file.');return Number(value);}
export function curseForgeCdn(value:unknown):string|undefined {try{const u=new URL(String(value));if(u.protocol==='https:'&&u.hostname.endsWith('.forgecdn.net')&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.startsWith('/files/'))return u.href;}catch{}return;}
function website(value:unknown){try{const u=new URL(String(value));if(u.protocol==='https:'&&['www.curseforge.com','curseforge.com'].includes(u.hostname)&&u.pathname.startsWith('/minecraft/')&&!u.username&&!u.password&&!u.port)return u.href;}catch{}return 'https://www.curseforge.com/minecraft';}
function image(value:unknown){try{const u=new URL(String(value));if(u.protocol==='https:'&&u.hostname.endsWith('.forgecdn.net')&&!u.username&&!u.password&&!u.port)return u.href;}catch{}return;}
export interface CurseForgePinnedFile extends CurseForgeFile {url?:string;hashes:{sha1?:string;md5?:string};fingerprint?:number;serverPack:boolean;earlyAccess:boolean}
export function parseCurseForgeProject(p:any):CurseForgeProject {
 if(p?.gameId!==432)throw Error('This project is not Minecraft content.');
 const id=curseForgeId(p.id),kind=(Object.keys(classes) as CurseForgeKind[]).find(k=>classes[k]===p.classId)??'unsupported';
 if(!Array.isArray(p.authors)||p.authors.length>100)throw Error('CurseForge author metadata is invalid.');
 return{id,name:text(p.name),summary:text(p.summary??'',10000),authors:p.authors.map((a:any)=>text(a.name)),icon:image(p.logo?.thumbnailUrl??p.logo?.url),website:website(p.links?.websiteUrl),kind,downloads:typeof p.downloadCount==='number'&&p.downloadCount>=0?p.downloadCount:0,distribution:p.allowModDistribution===false?'disabled':p.allowModDistribution===true?'allowed':'unspecified',available:p.isAvailable===true};
}
export function parseCurseForgeFile(f:any):CurseForgePinnedFile {
 if(f?.gameId!==432)throw Error('This file is not Minecraft content.');
 const id=curseForgeId(f.id),projectId=curseForgeId(f.modId),name=filename(f.fileName);
 if(!Array.isArray(f.gameVersions)||f.gameVersions.length>4000||!Array.isArray(f.dependencies)||f.dependencies.length>256||!Array.isArray(f.hashes)||f.hashes.length>16)throw Error('CurseForge file metadata is invalid.');
 const hashes:{sha1?:string;md5?:string}={};
 for(const h of f.hashes){if(h.algo===1&&/^[a-f\d]{40}$/i.test(h.value??''))hashes.sha1=h.value.toLowerCase();if(h.algo===2&&/^[a-f\d]{32}$/i.test(h.value??''))hashes.md5=h.value.toLowerCase();}
 const size=Number.isSafeInteger(f.fileLength)&&f.fileLength>0&&f.fileLength<=512_000_000?f.fileLength:0,url=curseForgeCdn(f.downloadUrl),serverPack=f.isServerPack===true,earlyAccess=f.isEarlyAccessContent===true;
 const available=f.isAvailable===true;
 const blockedReason=!available?'The author has made this file unavailable.':serverPack?'Server packs cannot be installed into a client profile.':earlyAccess?'This file is early-access content and is not eligible for direct installation.':!size?'The file has no supported download size.':!Object.keys(hashes).length?'The file has no supported SHA-1 or MD5 checksum.':!url?'The author or provider has not supplied an allowed direct download URL.':undefined;
 return{id,projectId,name,displayName:text(f.displayName??name,500),size,gameVersions:f.gameVersions.map((v:any)=>text(v,100)),release:f.releaseType===2?'beta':f.releaseType===3?'alpha':'release',published:text(f.fileDate??'',80),available,downloadable:!blockedReason,blockedReason,hashAlgorithms:Object.keys(hashes).map(h=>h==='sha1'?'SHA-1':'MD5'),dependencies:f.dependencies.map((d:any)=>{if(!Number.isInteger(d.relationType)||d.relationType<1||d.relationType>6)throw Error('Unknown CurseForge dependency rule.');return{projectId:curseForgeId(d.modId),relationType:d.relationType};}),url,hashes,fingerprint:Number.isInteger(f.fileFingerprint)&&f.fileFingerprint>=0&&f.fileFingerprint<=0xffffffff?f.fileFingerprint:undefined,serverPack,earlyAccess};
}
export function curseForgeFileView(file:CurseForgePinnedFile):CurseForgeFile {const {url:_,hashes:__,fingerprint:___,serverPack:____,earlyAccess:_____,...view}=file;return view;}
export function curseForgeCompatible(file:CurseForgePinnedFile,gameVersion:string,loader:string,kind:CurseForgeKind){return file.gameVersions.includes(gameVersion)&&(kind!=='mod'||Object.hasOwn(loaders,loader.toLowerCase())&&file.gameVersions.some(v=>v.toLowerCase()===loader.toLowerCase()));}
/** CurseForge's normalized MurmurHash2 fingerprint is an identification hint, never download integrity proof. */
export function curseForgeFingerprint(data:Buffer):number {
 const bytes=Buffer.from(data.filter(b=>![9,10,13,32].includes(b))),m=0x5bd1e995;let h=(1^bytes.length)>>>0,pos=0;
 while(pos+4<=bytes.length){let k=bytes.readUInt32LE(pos);k=Math.imul(k,m);k^=k>>>24;k=Math.imul(k,m);h=Math.imul(h,m)^k;pos+=4;}
 const remaining=bytes.length-pos;if(remaining===3)h^=bytes[pos+2]<<16;if(remaining>=2)h^=bytes[pos+1]<<8;if(remaining>=1){h^=bytes[pos];h=Math.imul(h,m);}h^=h>>>13;h=Math.imul(h,m);h^=h>>>15;return h>>>0;
}
export class CurseForgeApi {
 constructor(readonly keyStore:Pick<CurseForgeKeyStore,'key'|'status'>,readonly fetcher:Fetcher){}
 async configured(){return Boolean(await this.keyStore.key());}
 private async json(route:string,init?:RequestInit){
  const key=await this.keyStore.key();if(!key)throw Error('CurseForge setup is required. Add your own registered API key in Discover.');
  let response:Response;try{response=await this.fetcher('https://api.curseforge.com/v1'+route,{...init,redirect:'error',headers:{Accept:'application/json',...(init?.body?{'Content-Type':'application/json'}:{}),'x-api-key':key},signal:AbortSignal.timeout(20000)});}catch{throw Error('CurseForge could not be reached. Check your connection and retry.');}
  if(response.url&&new URL(response.url).origin!=='https://api.curseforge.com')throw Error('CurseForge returned an unsupported response location.');
  if(!response.ok){await response.body?.cancel().catch(()=>{});throw Error([401,403].includes(response.status)?'CurseForge rejected this API key or its permissions. Check your own registered access.':response.status===429?'CurseForge is rate limiting requests. Wait a moment and retry.':response.status===404?'This CurseForge project or file is no longer available.':'CurseForge is temporarily unavailable. Retry shortly.');}
  if(Number(response.headers.get('content-length'))>12_000_000)throw Error('CurseForge metadata is too large.');
  const chunks:Buffer[]=[];let size=0;try{for await(const raw of response.body as any){const chunk=Buffer.from(raw);size+=chunk.length;if(size>12_000_000)throw Error('CurseForge metadata is too large.');chunks.push(chunk);}}catch{throw Error('CurseForge returned an incomplete or oversized response.');}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('CurseForge returned invalid metadata.');}
 }
 async search(input:CurseForgeSearchInput):Promise<CurseForgeSearchResult>{
  text(input?.query,160);if(!Object.hasOwn(classes,input.kind)||!Number.isSafeInteger(input.offset)||input.offset<0||input.offset>9976)throw Error('Choose a supported CurseForge category and page.');
  const sort:Record<string,number>={relevance:1,downloads:6,follows:2,newest:11,updated:3};if(!Object.hasOwn(sort,input.index??'relevance'))throw Error('Choose a valid sort order.');
  const p=new URLSearchParams({gameId:'432',classId:String(classes[input.kind as CurseForgeKind]),searchFilter:input.query,index:String(input.offset),pageSize:'24',sortField:String(sort[input.index??'relevance']),sortOrder:'desc'});
  if(input.version)p.set('gameVersion',text(input.version,80));if(input.loader){if(!Object.hasOwn(loaders,input.loader))throw Error('Choose a supported CurseForge loader.');if(!input.version)throw Error('Select a Minecraft version when filtering CurseForge by loader.');p.set('modLoaderType',String(loaders[input.loader]));}
  if(input.category){if(input.kind!=='mod'||!['optimization','utility'].includes(input.category))throw Error('Choose a valid mod category.');const categories=await this.json('/categories?gameId=432&classId=6');if(!Array.isArray(categories.data)||categories.data.length>1000)throw Error('CurseForge categories could not be loaded.');const slugs=input.category==='optimization'?['performance','optimization']:['utility-qol','utility','utility-and-qol'];const category=categories.data.find((row:any)=>row.gameId===432&&slugs.includes(row.slug));if(!category)throw Error('CurseForge does not expose that category in its current catalog. Clear the goal filter to browse all mods.');p.set('categoryId',String(curseForgeId(category.id)));}
  const r=await this.json('/mods/search?'+p);if(!Array.isArray(r.data)||r.data.length>24)throw Error('CurseForge search results are invalid.');return{projects:r.data.map(parseCurseForgeProject).filter((v:CurseForgeProject)=>v.kind===input.kind),total:Number.isSafeInteger(r.pagination?.totalCount)?Math.max(0,r.pagination.totalCount):r.data.length,offset:input.offset,limit:24};
 }
 async project(projectId:number){curseForgeId(projectId);const project=parseCurseForgeProject((await this.json('/mods/'+projectId)).data);if(project.id!==projectId)throw Error('CurseForge project identity changed.');return project;}
 async file(projectId:number,fileId:number){curseForgeId(projectId);curseForgeId(fileId);const file=parseCurseForgeFile((await this.json(`/mods/${projectId}/files/${fileId}`)).data);if(file.id!==fileId||file.projectId!==projectId)throw Error('CurseForge file identity changed.');return file;}
 async files(projectId:number,gameVersion?:string,loader?:string){
  curseForgeId(projectId);const rows:CurseForgePinnedFile[]=[];for(let index=0;index<1000;index+=50){const p=new URLSearchParams({pageSize:'50',index:String(index)});if(gameVersion)p.set('gameVersion',text(gameVersion,80));if(loader){if(!Object.hasOwn(loaders,loader)||!gameVersion)throw Error('Choose a Minecraft version and supported loader.');p.set('modLoaderType',String(loaders[loader]));}const r=await this.json(`/mods/${projectId}/files?`+p);if(!Array.isArray(r.data)||r.data.length>50)throw Error('CurseForge file list is invalid.');for(const raw of r.data){const row=parseCurseForgeFile(raw);if(row.projectId!==projectId)throw Error('CurseForge file identity changed.');rows.push(row);}if(r.data.length<50||index+50>=Number(r.pagination?.totalCount??Infinity))break;}
  return rows.sort((a,b)=>b.published.localeCompare(a.published)||b.id-a.id);
 }
 async compatibleFiles(projectId:number,input:{gameVersion:string;loader?:string;kind:'mods'|'resourcepacks'|'shaderpacks'}):Promise<CurseForgePinnedFile[]>{
  if(!await this.configured())return[];const kind:CurseForgeKind=input.kind==='mods'?'mod':input.kind==='resourcepacks'?'resourcepack':'shader',project=await this.project(projectId);if(project.kind!==kind||!project.available||project.distribution==='disabled')return[];return(await this.files(projectId,input.gameVersion,kind==='mod'?input.loader:undefined)).filter(file=>file.downloadable&&curseForgeCompatible(file,input.gameVersion,input.loader??'',kind));
 }
 async identifyFiles(localFiles:{path:string;sha512:string}[]):Promise<{path:string;projectId:number;fileId:number}[]>{
  if(!await this.configured())return[];if(localFiles.length>100||localFiles.some(f=>!/^[a-f\d]{128}$/i.test(f.sha512)))throw Error('Choose up to 100 files with verified checksums.');
  const rows:{path:string;fingerprint:number;size:number;sha1:string;md5:string}[]=[];let budget=0;
  for(const file of localFiles){const before=await fs.lstat(file.path);if(!before.isFile()||before.isSymbolicLink()||before.size>512_000_000||budget+before.size>1_000_000_000)throw Error('Local content identification exceeded its safe size limit.');budget+=before.size;const bytes=await fs.readFile(file.path),after=await fs.lstat(file.path);if(before.size!==after.size||before.ino!==after.ino||before.mtimeMs!==after.mtimeMs||createHash('sha512').update(bytes).digest('hex')!==file.sha512.toLowerCase())throw Error('Local content changed while identifying it.');rows.push({path:file.path,fingerprint:curseForgeFingerprint(bytes),size:bytes.length,sha1:createHash('sha1').update(bytes).digest('hex'),md5:createHash('md5').update(bytes).digest('hex')});}
  if(!rows.length)return[];const result=await this.json('/fingerprints/432',{method:'POST',body:JSON.stringify({fingerprints:[...new Set(rows.map(r=>r.fingerprint))]})});if(!Array.isArray(result.data?.exactMatches)||result.data.exactMatches.length>1000)throw Error('CurseForge identification results are invalid.');
  const out:{path:string;projectId:number;fileId:number}[]=[];for(const raw of result.data.exactMatches){const file=parseCurseForgeFile(raw.file);for(const row of rows)if(file.fingerprint===row.fingerprint&&file.size===row.size&&Object.keys(file.hashes).length&&(!file.hashes.sha1||file.hashes.sha1===row.sha1)&&(!file.hashes.md5||file.hashes.md5===row.md5))out.push({path:row.path,projectId:file.projectId,fileId:file.id});}return out;
 }
}
