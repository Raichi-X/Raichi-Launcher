import { VERSION } from './version';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {VersionCatalog,MinecraftVersion} from '../src/shared/contracts';
interface Manifest {latest:{release:string;snapshot:string};versions:{id:string;type:string;releaseTime:string;url:string;sha1?:string}[]}
export class CatalogService {
  private current?:{timestamp:number;manifest:Manifest};private inFlight?:Promise<VersionCatalog>;private fromCache=false;
  constructor(readonly directory:string,private fetcher:(url:string,init?:RequestInit)=>Promise<Response>=fetch){}
  private file(){return path.join(this.directory,'minecraft-catalog-v1.json');}
  private validate(value:any):Manifest{
    if(!value||typeof value.latest?.release!=='string'||typeof value.latest?.snapshot!=='string'||!Array.isArray(value.versions)||!value.versions.length||value.versions.length>5000)throw new Error('Minecraft’s version catalog returned an unexpected format.');
    const ids=new Set<string>();
    for(const row of value.versions){if(typeof row.id!=='string'||!row.id.trim()||row.id.length>80||/[\x00-\x1f\\/:<>"|?*]/.test(row.id)||ids.has(row.id)||!['release','snapshot','old_beta','old_alpha'].includes(row.type)||!Number.isFinite(Date.parse(row.releaseTime)))throw new Error('Invalid version catalog entry.');const url=new URL(row.url);if(url.protocol!=='https:'||!['piston-meta.mojang.com','launchermeta.mojang.com','launcher.mojang.com'].includes(url.hostname)||url.username||url.password)throw new Error('Unexpected Minecraft metadata location.');ids.add(row.id);}
    if(!ids.has(value.latest.release)||!ids.has(value.latest.snapshot))throw new Error('The latest Minecraft versions are missing from the catalog.');return value;
  }
  private view(manifest:Manifest,cached:boolean):VersionCatalog{
    // Preserve the whole official catalog, including historical snapshots,
    // beta/alpha entries and special versions. Loader/native-client readiness
    // is checked separately and never inferred from catalog presence.
    return {cached,latest:manifest.latest,versions:manifest.versions.map(row=>({id:row.id,type:row.type as MinecraftVersion['type'],released:row.releaseTime}))};
  }
  versions(){if(this.current&&Date.now()-this.current.timestamp<60*60*1000)return Promise.resolve(this.view(this.current.manifest,this.fromCache));if(this.inFlight)return this.inFlight;this.inFlight=this.load().finally(()=>{this.inFlight=undefined;});return this.inFlight;}
  refresh(){if(this.inFlight)return this.inFlight;this.inFlight=this.load(true).finally(()=>{this.inFlight=undefined;});return this.inFlight;}
  private async load(force=false){
    if(!this.current){try{const value=JSON.parse(await fs.readFile(this.file(),'utf8'));this.current={timestamp:Math.max(0,Math.min(Date.now(),Number(value.timestamp)||0)),manifest:this.validate(value.manifest)};this.fromCache=true;}catch{/* A damaged/missing cache never replaces the official source. */}}
    if(!force&&this.current&&Date.now()-this.current.timestamp<60*60*1000)return this.view(this.current.manifest,true);
    let manifest:Manifest;
    try{const response=await this.fetcher('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',{headers:{'User-Agent':`Raichi/${VERSION}`},signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error(`Minecraft catalog returned ${response.status}.`);const raw=await response.text();if(raw.length>4_000_000)throw new Error('Minecraft catalog is too large.');manifest=this.validate(JSON.parse(raw));}catch(error){if(this.current){this.fromCache=true;return this.view(this.current.manifest,true);}throw new Error('Minecraft’s version catalog could not be reached. Retry when connected; an existing catalog can be used offline.');}
    this.current={timestamp:Date.now(),manifest};this.fromCache=false;
    // A cache write failure must not mislabel successfully fetched official data
    // as stale or suppress the new-version notice for this session.
    const temporary=path.join(this.directory,`catalog-${randomUUID()}.tmp`);
    try{await fs.mkdir(this.directory,{recursive:true});await fs.writeFile(temporary,JSON.stringify(this.current));await fs.rename(temporary,this.file());}catch{/* Current verified metadata is still usable in memory. */}finally{await fs.rm(temporary,{force:true}).catch(()=>{});}
    return this.view(manifest,false);
  }
  async requireVersion(id:unknown){if(typeof id!=='string'||!(await this.versions()).versions.some(v=>v.id===id))throw new Error('Choose a version from Minecraft’s official catalog.');}
  async entry(id:unknown){await this.requireVersion(id);return structuredClone(this.current!.manifest.versions.find(v=>v.id===id)!);}
}
