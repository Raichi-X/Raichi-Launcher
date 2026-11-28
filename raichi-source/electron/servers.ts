import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
import type { Repository } from './repository';
import { decodeNbt,encodeNbt,replaceText,serverList,textTag,textValue,type Tag } from './minecraft/nbt';
import { parseAddress,ping } from './minecraft/status';
import type { ServerList,ServerMutation } from '../src/shared/contracts';

const hash=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
const empty=():Tag=>({type:10,name:'',children:[{type:9,name:'servers',itemType:10,items:[]}]});
export class ServersService {
  private serial:Promise<unknown>=Promise.resolve();
  private statusRequests=new Map<string,Promise<Awaited<ReturnType<typeof ping>>>>();
  private statusCache=new Map<string,{time:number;value:Awaited<ReturnType<typeof ping>>}>();
  constructor(readonly repository:Repository,private changed:()=>void,private readonly statusPing=ping){}
  private filename(profileId:string){return path.join(this.repository.profile(profileId).gameDirectory,'servers.dat');}
  private preferencesFile(){return path.join(this.repository.directory,'server-favorites-v1.json');}
  private async favorites():Promise<string[]>{try{const rows=JSON.parse(await fs.readFile(this.preferencesFile(),'utf8'));if(!Array.isArray(rows)||rows.some(v=>typeof v!=='string')||rows.length>10000)throw new Error('Invalid favorite metadata.');return rows;}catch(error:any){if(error.code==='ENOENT')return [];throw error;}}
  private key(file:string,address:string){return hash(file.toLowerCase()+'\n'+address.toLowerCase());}
  private async read(file:string){let bytes:Buffer|undefined;try{const info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>4_000_000)throw new Error('This server list cannot be edited safely. Its original file has been preserved.');bytes=await fs.readFile(file);}catch(error:any){if(error.code!=='ENOENT')throw error;}const root=bytes?decodeNbt(bytes):empty(),list=serverList(root);if((list.items?.length??0)>2000)throw new Error('This list exceeds the 2,000-server editor limit.');return {bytes,root,list,revision:bytes?hash(bytes):'absent'};}
  private async snapshot(file:string,state:Awaited<ReturnType<ServersService['read']>>):Promise<ServerList>{const favorites=new Set(await this.favorites());return {revision:state.revision,rows:(state.list.items??[]).map((entry,index)=>{const address=textValue(entry,'ip');return {index,address,name:textValue(entry,'name')||address,favorite:favorites.has(this.key(file,address))};})};}
  async list(profileId:string){const file=this.filename(profileId);return this.snapshot(file,await this.read(file));}
  private task<T>(operation:()=>Promise<T>){const next=this.serial.then(operation);this.serial=next.catch(()=>{});return next;}
  private checkRevision(actual:string,expected:unknown){if(typeof expected!=='string'||actual!==expected)throw new Error('Minecraft or another app changed this server list. Refresh before saving.');}
  private index(value:unknown,length:number){if(!Number.isSafeInteger(value)||(value as number)<0||(value as number)>=length)throw new Error('Server entry not found.');return value as number;}
  change(input:ServerMutation){return this.task(async()=>{
    const file=this.filename(input?.profileId),state=await this.read(file);this.checkRevision(state.revision,input?.revision);const items=state.list.items!;
    if(input.action==='add'||input.action==='edit'){
      if(typeof input.name!=='string'||!input.name.trim()||input.name.length>80||typeof input.address!=='string')throw new Error('Enter a name and server address.');parseAddress(input.address.trim());
      const index=input.action==='edit'?this.index(input.index,items.length):-1;
      if(items.some((item,i)=>i!==index&&textValue(item,'ip').toLowerCase()===input.address.trim().toLowerCase()))throw new Error('This server address is already saved.');
      if(input.action==='add'){if(items.length>=2000)throw new Error('Server list is full.');items.push({type:10,children:[textTag('name',input.name.trim()),textTag('ip',input.address.trim())]});}
      else {replaceText(items[index],'name',input.name.trim());replaceText(items[index],'ip',input.address.trim());}
    }else if(input.action==='remove')items.splice(this.index(input.index,items.length),1);
    else if(input.action==='move'){if(!['up','down'].includes(input.direction))throw new Error('Invalid list direction.');const index=this.index(input.index,items.length),next=index+(input.direction==='up'?-1:1);if(next<0||next>=items.length)return this.snapshot(file,state);[items[index],items[next]]=[items[next],items[index]];}
    else throw new Error('Unsupported server action.');
    state.root.raw=undefined;state.list.raw=undefined;state.list.itemType=10;const nextBytes=encodeNbt(state.root);
    await fs.mkdir(path.dirname(file),{recursive:true});
    if(state.bytes){const backup=path.join(this.repository.directory,'backups','servers');await fs.mkdir(backup,{recursive:true});await fs.writeFile(path.join(backup,`${randomUUID()}.dat`),state.bytes,{flag:'wx'});}
    const temporary=path.join(path.dirname(file),`raichi-servers-${randomUUID()}.tmp`);
    await fs.writeFile(temporary,nextBytes,{flag:'wx'});
    try{this.checkRevision((await this.read(file)).revision,state.revision);await fs.rename(temporary,file);}catch(error){await fs.unlink(temporary).catch(()=>{});throw error;}
    this.changed();return this.snapshot(file,await this.read(file));
  });}
  favorite(input:{profileId:string;index:number;revision:string;favorite:boolean}){return this.task(async()=>{
    if(typeof input?.favorite!=='boolean')throw new Error('Invalid favorite selection.');const file=this.filename(input.profileId),state=await this.read(file);this.checkRevision(state.revision,input.revision);const entry=state.list.items![this.index(input.index,state.list.items!.length)],key=this.key(file,textValue(entry,'ip'));const rows=(await this.favorites()).filter(k=>k!==key);if(input.favorite)rows.push(key);const temporary=path.join(this.repository.directory,`favorites-${randomUUID()}.tmp`);await fs.writeFile(temporary,JSON.stringify(rows));await fs.rename(temporary,this.preferencesFile());this.changed();return this.snapshot(file,state);
  });}
  async status(input:{profileId:string;index:number;revision:string;forceRefresh?:boolean}){
    if(input?.forceRefresh!==undefined&&typeof input.forceRefresh!=='boolean')throw new Error('Choose a valid server refresh option.');
    const state=await this.read(this.filename(input.profileId));this.checkRevision(state.revision,input.revision);const address=textValue(state.list.items![this.index(input.index,state.list.items!.length)],'ip');
    const cached=this.statusCache.get(address);if(!input.forceRefresh&&cached&&Date.now()-cached.time<15000)return cached.value;
    const active=this.statusRequests.get(address);if(active)return active;if(this.statusRequests.size>=4)throw new Error('Four server checks are already running. Please retry shortly.');
    const request=this.statusPing(address).then(value=>{if(this.statusCache.size>=256)this.statusCache.clear();this.statusCache.set(address,{time:Date.now(),value});return value;}).finally(()=>this.statusRequests.delete(address));this.statusRequests.set(address,request);return request;
  }
}
