import { VERSION } from '../version';
import type { DiscoverSearchIndex, ProjectDetails, ProjectVersion, SearchResult } from '../../src/shared/contracts';

export type Fetcher=(url:string,init?:RequestInit)=>Promise<Response>;
export interface VersionFile { name:string;url:string;size:number;primary:boolean;sha512:string }
export interface Version extends Omit<ProjectVersion,'files'> {files:VersionFile[];status:string;environment:string[]}
export interface RemoteProject extends ProjectDetails {environment:string[];clientSide:string}
const idPattern=/^[a-zA-Z0-9_-]{1,100}$/;
export function contentId(value:unknown):string {if(typeof value!=='string'||!idPattern.test(value))throw new Error('Choose a valid project or version.');return value;}
// Modrinth slugs are display metadata, not project identifiers. Valid slugs may
// contain punctuation that contentId intentionally rejects.
function projectSlug(value:unknown,fallback?:string){if(value===null||value===undefined){if(fallback)return fallback;throw new Error('Content metadata is invalid.');}if(typeof value!=='string'||value.length<1||value.length>100||/[\x00-\x1f\x7f]/.test(value))throw new Error('Content metadata is invalid.');return value;}
export function filename(value:unknown):string {
  if(typeof value!=='string'||value.length<1||value.length>180||/[\\/:<>"|?*\x00-\x1f]/.test(value)||/[. ]$/.test(value)||/^\.{1,2}$/.test(value)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value))throw new Error('The project has an unsafe filename.');return value;
}
const string=(v:unknown,max=200)=>{if(typeof v!=='string'||v.length>max)throw new Error('Content metadata is invalid.');return v;};
const strings=(v:unknown,max=3000)=>{if(!Array.isArray(v)||v.length>max)throw new Error('Content metadata is invalid.');return v.map(x=>string(x,100));};
const environments=(v:unknown):string[]=>Array.isArray(v)&&v.length?strings(v,30):[string(Array.isArray(v)?'unknown':v??'unknown',100)];
const count=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:0;
export function cdn(value:unknown,required=false):string|undefined {
  try{const u=new URL(String(value));if(u.protocol==='https:'&&u.hostname==='cdn.modrinth.com'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/data/'))return u.href;}catch{}
  if(required)throw new Error('The download is not on the supported content CDN.');return undefined;
}
export function parseVersion(v:any):Version {
  const id=contentId(v?.id),projectId=contentId(v?.project_id);
  if(!Array.isArray(v.files)||v.files.length<1||v.files.length>64||!Array.isArray(v.dependencies)||v.dependencies.length>128)throw new Error('Version files or dependencies are invalid.');
  // Some projects publish optional mirrors or legacy file records without a
  // usable size/hash. Drop only those records: one bad alternate must not hide
  // the whole project or its separately verified primary download.
  const files:VersionFile[]=[];
  for(const f of v.files){
    if(!Number.isSafeInteger(f?.size)||f.size<1||f.size>512_000_000||!/^([0-9a-f]{128})$/i.test(f?.hashes?.sha512??''))continue;
    try{const name=filename(f.filename),url=cdn(f.url,true)!;files.push({name,url,size:f.size,primary:!!f.primary,sha512:f.hashes.sha512.toLowerCase()});}catch{/* An invalid alternate is not eligible for installation. */}
  }
  return {id,projectId,name:string(v.name),number:string(v.version_number),changelog:string(v.changelog??'',500_000),published:string(v.date_published,60),channel:string(v.version_type,40),gameVersions:strings(v.game_versions),loaders:strings(v.loaders),status:string(v.status??'listed',40),environment:environments(v.environment),
    files,
    dependencies:v.dependencies.map((d:any)=>{if(!['required','optional','incompatible','embedded'].includes(d.dependency_type))throw new Error('Unknown dependency rule.');return {projectId:d.project_id?contentId(d.project_id):undefined,versionId:d.version_id?contentId(d.version_id):undefined,type:d.dependency_type,fileName:d.file_name?filename(d.file_name):undefined};})};
}
export function versionView(v:Version):ProjectVersion {const {status:_,environment:__,...view}=v;return {...view,files:v.files.map(f=>({name:f.name,size:f.size,primary:f.primary}))};}
export function projectView(v:RemoteProject):ProjectDetails {const {environment:_,clientSide:__,...view}=v;return view;}
export class Modrinth {
  private cache=new Map<string,{until:number;value:any}>();private flights=new Map<string,Promise<any>>();
  constructor(readonly fetcher:Fetcher){}
  private async json(route:string,init?:RequestInit):Promise<any>{
    let response:Response;
    try{response=await this.fetcher('https://api.modrinth.com/v2'+route,{...init,redirect:'follow',headers:{'User-Agent':`Raichi/${VERSION} (content installation)`,...init?.headers},signal:AbortSignal.timeout(15000)});}
    catch(error){const cause=error as {name?:string;message?:string};if(cause?.name==='TimeoutError'||cause?.name==='AbortError')throw new Error('Modrinth is taking too long to respond. Check your connection and retry.');throw new Error('Raichi could not reach Modrinth. Check that the launcher has internet access, then retry.');}
    if(response.url){let final:URL;try{final=new URL(response.url);}catch{throw new Error('Modrinth returned an invalid response location.');}if(final.protocol!=='https:'||final.hostname!=='api.modrinth.com'||final.username||final.password)throw new Error('Modrinth redirected to an unsupported address.');}
    if(!response.ok)throw new Error(response.status===404?'This project or release is no longer available.':response.status===429?'Modrinth is rate limiting requests. Wait a moment and retry.':response.status>=500?'Modrinth is temporarily unavailable. Please retry shortly.':`Content provider returned ${response.status}. Please retry.`);
    const length=Number(response.headers.get('content-length'));if(length>12_000_000)throw new Error('Content response is too large.');
    const reader=response.body?.getReader();if(!reader)throw new Error('Content provider returned an empty response.');let size=0;const parts:Uint8Array[]=[];
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12_000_000)throw new Error('Content response is too large.');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}
    try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new Error('Content provider returned invalid metadata.');}
  }
  private cached<T>(key:string,load:()=>Promise<T>):Promise<T>{const c=this.cache.get(key);if(c&&c.until>Date.now())return Promise.resolve(structuredClone(c.value));const flight=this.flights.get(key);if(flight)return flight.then(v=>structuredClone(v) as T);const task=load().then(v=>{if(this.cache.size>=200)this.cache.delete(this.cache.keys().next().value!);this.cache.set(key,{until:Date.now()+300000,value:v});return structuredClone(v);}).finally(()=>this.flights.delete(key));this.flights.set(key,task);return task;}
  project(id:string):Promise<RemoteProject>{contentId(id);return this.cached('p:'+id,async()=>{const p=await this.json('/project/'+encodeURIComponent(id));if(!Array.isArray(p.gallery)||p.gallery.length>500)throw new Error('Project gallery is invalid.');const projectId=contentId(p.id);return {id:projectId,slug:projectSlug(p.slug,projectId),title:string(p.title),description:string(p.description,10000),body:string(p.body,500000),type:string(p.project_type,40),status:string(p.status,40),icon:cdn(p.icon_url),downloads:count(p.downloads),followers:count(p.followers),license:string(p.license?.name||p.license?.id||'Unspecified license'),versions:strings(p.game_versions),loaders:strings(p.loaders),updated:string(p.updated,60),environment:environments(p.environment),clientSide:string(p.client_side??'unknown',40),gallery:p.gallery.slice(0,24).flatMap((g:any)=>{const url=cdn(g.url);return url?[{url,title:typeof g.title==='string'?g.title.slice(0,200):''}]:[]})};});}
  version(id:string):Promise<Version>{contentId(id);return this.cached('v:'+id,async()=>{const v=parseVersion(await this.json('/version/'+encodeURIComponent(id)));if(v.id!==id)throw new Error('Version identity changed.');return v;});}
  versions(id:string,gameVersion?:string,loader?:string):Promise<Version[]>{contentId(id);const params=new URLSearchParams();if(gameVersion)params.set('game_versions',JSON.stringify([gameVersion]));if(loader)params.set('loaders',JSON.stringify([loader]));const route='/project/'+encodeURIComponent(id)+'/version?'+params;return this.cached(route,async()=>{const rows=await this.json(route);if(!Array.isArray(rows)||rows.length>5000)throw new Error('Version list is invalid.');const eligible:Version[]=[];for(const row of rows){try{const version=parseVersion(row);if(version.projectId===id&&version.files.length)eligible.push(version);}catch{/* A malformed historical release stays ineligible without hiding independently verified releases. */}}return eligible.sort((a,b)=>b.published.localeCompare(a.published));});}
  async hashes(hashes:string[]):Promise<Record<string,Version>> {if(hashes.length>100||hashes.some(h=>!/^[a-f0-9]{128}$/.test(h)))throw new Error('Invalid file checksums.');if(!hashes.length)return {};const result=await this.json('/version_files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hashes,algorithm:'sha512'})});const output:Record<string,Version>={};for(const h of hashes)if(result?.[h])output[h]=parseVersion(result[h]);return output;}
  async search(input:{query:string;kind:string;offset:number;version?:string;loader?:string;category?:'optimization'|'utility';index?:DiscoverSearchIndex}):Promise<SearchResult>{
    string(input?.query,160);if(!['mod','modpack','resourcepack','shader','datapack'].includes(input.kind)||!Number.isSafeInteger(input.offset)||input.offset<0||input.offset>10000)throw new Error('Choose valid search filters.');
    const index=input.index??'relevance';if(!['relevance','downloads','follows','newest','updated'].includes(index))throw new Error('Choose a valid sort order.');
    if(input.category!==undefined&&(input.kind!=='mod'||!['optimization','utility'].includes(input.category)))throw new Error('Choose a valid mod category.');
    const facets=input.kind==='datapack'?[['all_project_types:datapack']]:[[`project_type:${input.kind}`]];if(input.version)facets.push([`versions:${string(input.version,80)}`]);if(input.loader)facets.push([`categories:${string(input.loader,40)}`]);if(input.category)facets.push([`categories:${input.category}`]);
    const p=new URLSearchParams({query:input.query,limit:'24',offset:String(input.offset),facets:JSON.stringify(facets),index});const r=await this.json('/search?'+p);if(!Array.isArray(r.hits)||r.hits.length>24)throw new Error('Search results are invalid.');return {total_hits:count(r.total_hits),offset:input.offset,limit:24,hits:r.hits.map((h:any)=>{const project_id=contentId(h.project_id);return {project_id,title:string(h.title),description:string(h.description,10000),author:string(h.author),slug:projectSlug(h.slug,project_id),icon_url:cdn(h.icon_url),downloads:count(h.downloads),follows:count(h.follows),versions:strings(h.versions),categories:strings(h.categories),project_type:string(h.project_type,40)};})};
  }
}
