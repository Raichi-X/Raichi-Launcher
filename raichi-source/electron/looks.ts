import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Profile} from '../src/shared/contracts';
import type {CosmeticLoadout} from '../src/shared/cosmetics';
import type {LookApplyResult,LookCape,LookHistory,LookLibrary,SavedLook} from '../src/shared/looks';
import {supportsLocalSkinRenderer} from '../src/shared/client-builds';
import {safeDirectory} from './game/files';
import {localSkinSnapshot} from './skins';
import {withLocalSkinCommit,readAppearanceFile,writeAppearanceFile,afterLocalSkinCommit} from './local-skin-state';

const capes:LookCape[]=['NONE','AURORA','EMBER','GLACIER','ECLIPSE'];
const paths=['config/raichi-client/local-skin.png','config/raichi-client/local-skin.json','config/raichi-client/skin-network.json','config/raichi-client.json'] as const;
type Snapshot=Record<typeof paths[number],string|null>;
type StoredLook=Omit<SavedLook,'preview'>&{png:string};
type StoredHistory={id:string;profileId:string;directory:string;name:string;created:string;snapshot:Snapshot};
type State={schema:1;revision:string;looks:StoredLook[];history:StoredHistory[]};
export interface LooksDependencies {
  profile(id:string):Profile;
  readSkin(id:string):Promise<{png:Buffer;model:'classic'|'slim';name:string}>;
  applySkin(profile:Profile,png:Buffer,model:'classic'|'slim'):Promise<unknown>;
  readCosmetics(profile:Profile):Promise<CosmeticLoadout>;
  equipCosmetics(profile:Profile,loadout:CosmeticLoadout):Promise<unknown>;
  withProfileChange<T>(id:string,operation:()=>Promise<T>):Promise<T>;
}
const id=(value:unknown)=>{if(typeof value!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(value))throw new Error('Choose a saved look or profile.');return value;};
const name=(value:unknown)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>80||/[\x00-\x1f\x7f]/.test(value))throw new Error('Use a look name with 1–80 characters.');return value.trim();};
const directoryHash=(profile:Profile)=>createHash('sha256').update(path.resolve(profile.gameDirectory).toLowerCase()).digest('hex');
const snapshotBytes=(snapshot:Snapshot)=>Object.values(snapshot).reduce((sum,value)=>sum+(value===null?0:Buffer.byteLength(value,'base64')),0);
const decode=(value:string)=>{if(typeof value!=='string'||value.length>2_800_000||value.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))throw new Error('Saved look data needs repair. Its original file was preserved.');return Buffer.from(value,'base64');};
const identity=(value:{dev:number;ino:number;size:number;mtimeMs:number}|undefined)=>value?`${value.dev}:${value.ino}:${value.size}:${value.mtimeMs}`:'missing';

/** Local, self-contained skin/cape snapshots. No account, password, vendor cape or network access. */
export class LooksService {
  private serial:Promise<unknown>=Promise.resolve();
  private state:State|undefined;
  private fileIdentity='missing';
  constructor(readonly directory:string,private deps:LooksDependencies,private changed:()=>void=()=>{}){}
  private file(){return path.join(this.directory,'looks-v1.json');}
  private async stat(){try{const stat=await fs.lstat(this.file());if(!stat.isFile()||stat.isSymbolicLink()||stat.size>40_000_000)throw new Error('The saved looks file is unavailable or too large.');return stat;}catch(error:any){if(error.code==='ENOENT')return undefined;throw error;}}
  private async initialize(){
    if(this.state)return;
    await safeDirectory(this.directory);const before=await this.stat();let value:State;
    if(!before)value={schema:1,revision:randomUUID(),looks:[],history:[]};
    else{
      try{value=JSON.parse(await fs.readFile(this.file(),'utf8'));}catch{throw new Error('Saved looks could not be read. Their original file was preserved.');}
      if(value?.schema!==1||typeof value.revision!=='string'||!Array.isArray(value.looks)||value.looks.length>50||!Array.isArray(value.history)||value.history.length>60)throw new Error('Saved looks need repair. Their original file was preserved.');
      const ids=new Set<string>();let bytes=0;
      for(const row of value.looks){id(row.id);if(ids.has(row.id))throw new Error('Saved looks contain a duplicate identifier.');ids.add(row.id);name(row.name);if(!capes.includes(row.cape)||typeof row.favorite!=='boolean'||!Number.isFinite(Date.parse(row.created)))throw new Error('A saved look is invalid.');const png=decode(row.png);localSkinSnapshot(png,row.model);bytes+=png.length;}
      if(bytes>8_000_000)throw new Error('The saved look library exceeds its size limit.');
      ids.clear();bytes=0;for(const row of value.history){id(row.id);id(row.profileId);if(ids.has(row.id)||!/^[a-f0-9]{64}$/.test(row.directory)||!Number.isFinite(Date.parse(row.created)))throw new Error('Saved look history is invalid.');ids.add(row.id);name(row.name);if(!row.snapshot||Object.keys(row.snapshot).length!==paths.length)throw new Error('Saved look history is incomplete.');for(const relative of paths){const encoded=row.snapshot[relative];if(encoded!==null){const data=decode(encoded);if(data.length>(relative.endsWith('.png')?2_000_000:1_048_576))throw new Error('Saved look history exceeds its file limit.');}}bytes+=snapshotBytes(row.snapshot);}
      if(bytes>16_000_000)throw new Error('Saved look history exceeds its size limit.');
      if(identity(before)!==identity(await this.stat()))throw new Error('Saved looks changed while loading. Reopen Skin Studio.');
    }
    this.state=value;this.fileIdentity=identity(before);
  }
  private run<T>(operation:()=>Promise<T>):Promise<T>{const result=this.serial.then(operation);this.serial=result.catch(()=>{});return result;}
  private async persist(value:State){
    await safeDirectory(this.directory);if(identity(await this.stat())!==this.fileIdentity)throw new Error('Saved looks changed in another launcher window. Reopen Raichi before saving.');
    const next={...value,revision:randomUUID()},temporary=path.join(this.directory,`looks-${randomUUID()}.pending`);
    try{const handle=await fs.open(temporary,'wx',0o600);try{await handle.writeFile(JSON.stringify(next));await handle.sync();}finally{await handle.close();}if(identity(await this.stat())!==this.fileIdentity)throw new Error('Saved looks changed before saving. Reopen Raichi.');await fs.rename(temporary,this.file());this.fileIdentity=identity(await this.stat());this.state=next;this.changed();}
    finally{await fs.rm(temporary,{force:true});}
  }
  private expose(row:StoredLook):SavedLook{const {png,...look}=row;return {...look,preview:`data:image/png;base64,${png}`};}
  private view():LookLibrary{return {revision:this.state!.revision,looks:this.state!.looks.map(row=>this.expose(row))};}
  list(){return this.run(async()=>{await this.initialize();return this.view();});}
  save(input:{name:string;skinId:string;cape:LookCape}){return this.run(async()=>{
    await this.initialize();const title=name(input?.name);id(input?.skinId);if(!capes.includes(input?.cape))throw new Error('Choose an available Raichi cape.');
    if(this.state!.looks.length>=50)throw new Error('Your library holds 50 looks. Remove a saved look before adding another.');
    const source=await this.deps.readSkin(input.skinId),snapshot=localSkinSnapshot(source.png,source.model),png=snapshot.png.toString('base64');
    if(this.state!.looks.reduce((sum,row)=>sum+Buffer.byteLength(row.png,'base64'),snapshot.png.length)>8_000_000)throw new Error('The look library is full. Remove a saved look before adding another.');
    await this.persist({...this.state!,looks:[...this.state!.looks,{id:randomUUID(),name:title,model:snapshot.model,cape:input.cape,favorite:false,created:new Date().toISOString(),png}]});return this.view();
  });}
  update(input:{id:string;name?:string;favorite?:boolean}){return this.run(async()=>{await this.initialize();const selected=id(input?.id),row=this.state!.looks.find(value=>value.id===selected);if(!row)throw new Error('Saved look not found.');if(input.favorite!==undefined&&typeof input.favorite!=='boolean')throw new Error('Choose a valid favorite setting.');const changed={...row,...(input.name!==undefined?{name:name(input.name)}:{}),...(input.favorite!==undefined?{favorite:input.favorite}:{})};await this.persist({...this.state!,looks:this.state!.looks.map(value=>value.id===selected?changed:value)});return this.view();});}
  delete(input:{id:string}){return this.run(async()=>{await this.initialize();const selected=id(input?.id);if(!this.state!.looks.some(row=>row.id===selected))throw new Error('Saved look not found.');await this.persist({...this.state!,looks:this.state!.looks.filter(row=>row.id!==selected)});return this.view();});}
  private profile(profileId:string){const profile=structuredClone(this.deps.profile(id(profileId)));if(!profile.client||!supportsLocalSkinRenderer(profile))throw new Error('Choose a profile with a compatible Raichi client already enabled.');return profile;}
  private historyView(profile:Profile):LookHistory{return {profileId:profile.id,entries:this.state!.history.filter(row=>row.profileId===profile.id&&row.directory===directoryHash(profile)).slice().reverse().map(({id,name,created})=>({id,name,created}))};}
  history(input:{profileId:string}){return this.run(async()=>{await this.initialize();return this.historyView(this.profile(input?.profileId));});}
  private async capture(profile:Profile):Promise<Snapshot>{
    const snapshot={} as Snapshot;for(const relative of paths){const bytes=await readAppearanceFile(profile.gameDirectory,relative);snapshot[relative]=bytes===null?null:bytes.toString('base64');}return snapshot;
  }
  private async writeSnapshot(profile:Profile,snapshot:Snapshot){
    for(const relative of paths)await writeAppearanceFile(profile.gameDirectory,relative,snapshot[relative]===null?null:decode(snapshot[relative]!));
  }
  private async remember(profile:Profile,title:string,snapshot:Snapshot){
    const row:StoredHistory={id:randomUUID(),profileId:profile.id,directory:directoryHash(profile),name:name(title.slice(0,80)),created:new Date().toISOString(),snapshot};
    let history=[...this.state!.history,row];while(history.filter(value=>value.profileId===profile.id).length>30){const remove=history.findIndex(value=>value.profileId===profile.id);history.splice(remove,1);}while(history.length>60||history.reduce((sum,value)=>sum+snapshotBytes(value.snapshot),0)>16_000_000)history.shift();
    await this.persist({...this.state!,history});return row.id;
  }
  private async change(profileId:string,title:string,operation:(profile:Profile)=>Promise<unknown>):Promise<LookApplyResult>{
    return this.deps.withProfileChange(profileId,async()=>{
      const profile=this.profile(profileId);return withLocalSkinCommit(profile.gameDirectory,async()=>{const before=await this.capture(profile),historyId=await this.remember(profile,title,before);
      // The recovery snapshot is durable before touching Minecraft. It remains usable after interruption.
      try{if(directoryHash(this.profile(profileId))!==directoryHash(profile))throw new Error('This profile folder changed.');await operation(profile);if(directoryHash(this.profile(profileId))!==directoryHash(profile))throw new Error('This profile folder changed during the appearance update.');}
      catch(error){try{await this.writeSnapshot(profile,before);}catch{throw new Error('The look could not be fully applied or rolled back. The exact previous appearance is saved in Look history; close Minecraft and restore it there.');}throw error;}
      afterLocalSkinCommit(profile.gameDirectory,this.changed);return {historyId,profileId,message:'Appearance saved to this profile. Look history can restore the previous appearance.'};
      });
    });
  }
  apply(input:{profileId:string;id:string}){return this.run(async()=>{await this.initialize();const selected=id(input?.id),row=this.state!.looks.find(value=>value.id===selected);if(!row)throw new Error('Saved look not found.');const png=localSkinSnapshot(decode(row.png),row.model).png;return this.change(id(input?.profileId),`Before ${row.name}`,async profile=>{const loadout=await this.deps.readCosmetics(profile);await this.deps.applySkin(profile,png,row.model);await this.deps.equipCosmetics(profile,{...loadout,design:row.cape==='NONE'?loadout.design:row.cape,cape:row.cape!=='NONE',enabled:row.cape!=='NONE'||loadout.enabled});});});}
  restore(input:{profileId:string;historyId:string}){return this.run(async()=>{await this.initialize();const profile=this.profile(input?.profileId),selected=id(input?.historyId),entry=this.state!.history.find(row=>row.id===selected&&row.profileId===profile.id&&row.directory===directoryHash(profile));if(!entry)throw new Error('This history entry does not belong to the current profile folder.');return this.change(profile.id,'Before restoring appearance',async current=>{await this.writeSnapshot(current,entry.snapshot);});});}
  deleteHistory(input:{profileId:string;historyId:string}){return this.run(async()=>{await this.initialize();const profile=this.profile(input?.profileId),selected=id(input?.historyId);if(!this.state!.history.some(row=>row.id===selected&&row.profileId===profile.id&&row.directory===directoryHash(profile)))throw new Error('History entry not found.');await this.persist({...this.state!,history:this.state!.history.filter(row=>row.id!==selected)});return this.historyView(profile);});}
}
