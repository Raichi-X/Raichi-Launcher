import {promises as fs,constants} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Profile} from '../../src/shared/contracts';
import {clientBuilds,clientBuildFor,loaderAtLeast,type ClientBuild} from '../../src/shared/client-builds';
import {below,hashFile,safeDirectory} from './files';
import {zipEntries,zipRead} from './zip';

type Target=Pick<Profile,'id'|'version'|'loader'|'gameDirectory'>;
interface Managed {filename:string;sha256:string}
const ownName=(name:string)=>/^raichi-client[\w.+-]*\.jar$/i.test(name)&&path.basename(name)===name;
const checksum=(value:string)=>/^[a-f0-9]{64}$/i.test(value);
async function normalFile(file:string){try{const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Raichi client files must be normal files, without links.');return true;}catch(error:any){if(error.code==='ENOENT')return false;throw error;}}
async function atomicJSON(file:string,value:unknown){
  await safeDirectory(path.dirname(file));await normalFile(file);const temp=file+'.'+randomUUID()+'.tmp';
  try{await fs.writeFile(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}
}
/** Reads only the bounded Fabric metadata entry, never extracts arbitrary ZIP paths. */
export async function fabricMetadata(file:string):Promise<any>{
  if(!await normalFile(file))throw new Error('The bundled Raichi client is missing. Reinstall this launcher build.');
  const stat=await fs.stat(file);if(stat.size<22||stat.size>64_000_000)throw new Error('Invalid Raichi client archive size.');
  const entry=(await zipEntries(file)).find(row=>row.name==='fabric.mod.json');
  if(!entry)throw new Error('The bundled client has no Fabric metadata.');
  return JSON.parse((await zipRead(file,entry,131072)).toString('utf8'));
}

/** Verified bundled deployment. Changes only Raichi-owned files; third-party mods remain in place. */
export class BundledClientStage {
  private preferenceWrites:Promise<void>=Promise.resolve();
  constructor(readonly resourceDirectory:string,readonly stateDirectory:string,readonly builds:readonly ClientBuild[]=clientBuilds){}
  buildFor(profile:Pick<Profile,'version'|'loader'>){return this.builds.find(build=>build.minecraft===profile.version&&build.loader===profile.loader);}
  private get preferencesFile(){return path.join(this.stateDirectory,'client-preferences-v1.json');}
  private async preferences():Promise<Record<string,boolean>>{
    if(!await normalFile(this.preferencesFile))return {};
    const value=JSON.parse(await fs.readFile(this.preferencesFile,'utf8'));
    if(value?.schema!==1||!value.profiles||typeof value.profiles!=='object'||Array.isArray(value.profiles)||Object.values(value.profiles).some(v=>typeof v!=='boolean'))throw new Error('Client preferences are damaged and were preserved.');
    return value.profiles;
  }
  async enabled(profile:Pick<Profile,'id'|'version'|'loader'>){const prefs=await this.preferences();return !!this.buildFor(profile)&&(!Object.hasOwn(prefs,profile.id)||prefs[profile.id]);}
  async reflectEnabled(profiles:Profile[]){
    const prefs=await this.preferences();
    return profiles.map(profile=>({...profile,client:Boolean(this.buildFor(profile))&&(Object.hasOwn(prefs,profile.id)?prefs[profile.id]:true)}));
  }
  async setEnabled(profile:Pick<Profile,'id'|'version'|'loader'>,enabled:boolean){
    if(enabled&&!this.buildFor(profile))throw new Error('This Minecraft version and loader has no bundled Raichi client.');
    const write=this.preferenceWrites.then(async()=>{
      const profiles=await this.preferences();
      Object.defineProperty(profiles,profile.id,{value:enabled,enumerable:true,configurable:true,writable:true});
      await atomicJSON(this.preferencesFile,{schema:1,profiles});
    });
    this.preferenceWrites=write.catch(()=>{});
    return write;
  }
  async verify(build:ClientBuild,signal?:AbortSignal){
    if(build.loader!=='fabric'||!ownName(build.filename)||!checksum(build.sha256)||!Number.isInteger(build.javaMajor)||build.javaMajor<8||!build.minimumLoader)throw new Error('The bundled client registry is invalid.');
    const file=below(this.resourceDirectory,build.file);if(!await normalFile(file)||await hashFile(file,'sha256',signal)!==build.sha256.toLowerCase())throw new Error('Bundled Raichi client checksum verification failed. Reinstall this launcher build.');
    const metadata=await fabricMetadata(file);if(metadata.id!=='raichi-client'||metadata.environment!=='client'||String(metadata.version)!==build.clientVersion)throw new Error('Bundled Raichi metadata does not match its registered build.');
    if(build.capabilities?.length&&JSON.stringify(metadata.custom?.raichiCapabilities)!==JSON.stringify(build.capabilities))throw new Error('Bundled Raichi capabilities do not match the registered build.');
    const game=String(metadata.depends?.minecraft??'').trim();
    const loader=/^>=\s*([\w.+-]+)$/.exec(String(metadata.depends?.fabricloader??''));
    const java=/^>=\s*(\d+)$/.exec(String(metadata.depends?.java??''));
    if(![build.minecraft,'='+build.minecraft].includes(game)||!loader||!loaderAtLeast(build.minimumLoader,loader[1])||!java||build.javaMajor<Number(java[1]))throw new Error('Bundled client compatibility metadata does not match its registry.');
    return file;
  }
  async prepare(profile:Target,loaderVersion:string,javaMajor:number,signal:AbortSignal,enabled:boolean){
    const build=enabled?this.buildFor(profile):undefined;
    if(enabled&&!build)throw new Error('This profile has no exact bundled Raichi client build.');
    if(build&&(!loaderAtLeast(loaderVersion,build.minimumLoader)||javaMajor<build.javaMajor))throw new Error(`Raichi ${build.clientVersion} requires Fabric ${build.minimumLoader}+ and Java ${build.javaMajor}+. Update this profile before launching.`);
    const source=build?await this.verify(build,signal):undefined;signal.throwIfAborted();
    const mods=await safeDirectory(path.join(profile.gameDirectory,'mods')),stateFile=path.join(mods,'.raichi-client-managed.json');
    let managed:Managed[]=[];
    if(await normalFile(stateFile)){
      const saved=JSON.parse(await fs.readFile(stateFile,'utf8'));
      if(saved?.schema!==1||!Array.isArray(saved.files)||saved.files.some((r:any)=>!ownName(r.filename)||!checksum(r.sha256)))throw new Error('Managed Raichi client storage is invalid and was preserved.');managed=saved.files;
    }
    const candidates=new Map(managed.map(record=>[record.filename,record]));
    // Recover older launcher deployments only after proving their embedded mod ID.
    for(const name of await fs.readdir(mods))if(ownName(name)&&!candidates.has(name)){
      const file=path.join(mods,name);try{if((await fabricMetadata(file)).id==='raichi-client')candidates.set(name,{filename:name,sha256:await hashFile(file,'sha256',signal)});}catch(error){if(signal.aborted)throw error;}
    }
    const target=build?path.join(mods,build.filename):undefined;
    if(target&&await normalFile(target)&&!candidates.has(build!.filename))throw new Error('A different mod occupies the Raichi client filename. It was left untouched.');
    const moves:{from:string;to:string}[]=[];
    let deployed=false,createdIdentity:{dev:number;ino:number}|undefined,temp:string|undefined;
    try{
      let verifiedActive=false;
      for(const record of candidates.values()){
        const from=path.join(mods,record.filename);if(!await normalFile(from))continue;
        const current=await hashFile(from,'sha256',signal);if(current!==record.sha256.toLowerCase())throw new Error('A managed Raichi file was changed outside the launcher; it was preserved.');
        if(build&&record.filename===build.filename&&current===build.sha256.toLowerCase()){verifiedActive=true;continue;}
        const backups=await safeDirectory(path.join(profile.gameDirectory,'raichi-client-backups'));
        const to=path.join(backups,`${record.filename}.${current.slice(0,12)}.${randomUUID()}.bak`);signal.throwIfAborted();await fs.rename(from,to);moves.push({from,to});
      }
      signal.throwIfAborted();
      if(build&&verifiedActive&&moves.length===0&&managed.length===1&&managed[0].filename===build.filename&&managed[0].sha256===build.sha256){
        return {enabled:true,version:build.clientVersion,backups:0};
      }
      if(target&&source&&!await normalFile(target)){
        temp=path.join(mods,'.raichi-client-'+randomUUID()+'.part');
        await fs.copyFile(source,temp,constants.COPYFILE_EXCL);
        if(await hashFile(temp,'sha256',signal)!==build!.sha256.toLowerCase())throw new Error('Raichi client changed while staging.');
        // Same-directory hard link publishes a complete file atomically and fails
        // if another program creates the target; it can never overwrite that mod.
        try{await fs.link(temp,target);deployed=true;createdIdentity=await fs.stat(target);}
        catch(error:any){
          if(!['EPERM','ENOTSUP','EOPNOTSUPP','ENOSYS'].includes(error.code))throw error;
          // Some Windows sandboxes and removable filesystems forbid hard links.
          // Exclusive creation still prevents replacing a concurrently added mod;
          // the launcher verifies the completed copy before starting Minecraft.
          const handle=await fs.open(target,'wx');deployed=true;
          try{createdIdentity=await handle.stat();await handle.writeFile(await fs.readFile(temp));await handle.sync();}finally{await handle.close();}
        }
      }
      if(target&&await hashFile(target,'sha256',signal)!==build!.sha256.toLowerCase())throw new Error('Client deployment verification failed.');
      signal.throwIfAborted();await atomicJSON(stateFile,{schema:1,files:build?[{filename:build.filename,sha256:build.sha256}]:[]});
      return {enabled:!!build,version:build?.clientVersion,backups:moves.length};
    }catch(error){
      if(deployed&&target&&createdIdentity&&await normalFile(target)){const current=await fs.stat(target);if(current.dev===createdIdentity.dev&&current.ino===createdIdentity.ino)await fs.rm(target);}
      for(const move of moves.reverse())if(!await normalFile(move.from))await fs.rename(move.to,move.from);
      throw error;
    }finally{if(temp)await fs.rm(temp,{force:true});}
  }
}

export function registeredClient(profile:Pick<Profile,'version'|'loader'>){return clientBuildFor(profile);}
