import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {LaunchSettings} from '../../src/shared/contracts';
import type {RuntimePresetLibrary,RuntimePresetSettings} from '../../src/shared/launch-extras';
import {defaultLaunchSettings,validSettings} from './launch';
import {safeDirectory} from './files';

const title=(value:unknown)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>60||/[\x00-\x1f\x7f]/.test(value))throw new Error('Use a preset name with 1–60 characters.');return value.trim();};
const identity=(stat:{dev:number;ino:number;mtimeMs:number;size:number}|undefined)=>stat?`${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.size}`:'missing';
const presetSettings=(settings:LaunchSettings):RuntimePresetSettings=>{
  const valid=validSettings(settings);
  return {memoryMb:valid.memoryMb,minMemoryMb:valid.minMemoryMb,width:valid.width,height:valid.height,fullscreen:valid.fullscreen??false,javaPath:valid.javaPath,jvmArguments:[...valid.jvmArguments],...(valid.garbageCollector?{garbageCollector:valid.garbageCollector}:{})};
};
export class RuntimePresets {
  private state?:RuntimePresetLibrary;
  private fileIdentity='missing';
  private serial:Promise<unknown>=Promise.resolve();
  constructor(readonly directory:string,private changed:()=>void=()=>{}){}
  private file(){return path.join(this.directory,'runtime-presets-v1.json');}
  private async stat(){try{const value=await fs.lstat(this.file());if(!value.isFile()||value.isSymbolicLink()||value.size>256_000)throw new Error('Runtime presets are unavailable or too large.');return value;}catch(error:any){if(error.code==='ENOENT')return;throw error;}}
  private async load(){
    if(this.state)return;await safeDirectory(this.directory);const before=await this.stat();
    if(!before){this.state={revision:0,defaultId:'',presets:[]};return;}
    let value:RuntimePresetLibrary;try{value=JSON.parse(await fs.readFile(this.file(),'utf8'));}catch{throw new Error('Runtime presets could not be read. Their original file was preserved.');}
    if(!Number.isSafeInteger(value?.revision)||value.revision<0||typeof value.defaultId!=='string'||!Array.isArray(value.presets)||value.presets.length>24)throw new Error('Runtime presets need repair. Their original file was preserved.');
    const ids=new Set<string>(),names=new Set<string>();
    for(const row of value.presets){if(!row||typeof row.id!=='string'||!/^[-\w]{1,80}$/.test(row.id)||ids.has(row.id))throw new Error('Runtime preset identifiers need repair.');ids.add(row.id);const name=title(row.name).toLowerCase();if(names.has(name))throw new Error('Runtime preset names must be unique.');names.add(name);if(!row.settings||Object.keys(row.settings).some(k=>!['memoryMb','minMemoryMb','width','height','fullscreen','javaPath','jvmArguments','garbageCollector'].includes(k)))throw new Error('Runtime preset settings need repair.');row.settings=presetSettings({...defaultLaunchSettings,...row.settings,playerName:'PresetPlayer'});}
    if(value.defaultId&&!ids.has(value.defaultId))throw new Error('The default runtime preset is missing.');
    if(identity(before)!==identity(await this.stat()))throw new Error('Runtime presets changed while loading. Reopen Raichi.');this.fileIdentity=identity(before);this.state=value;
  }
  private run<T>(operation:()=>Promise<T>):Promise<T>{const result=this.serial.then(operation);this.serial=result.catch(()=>{});return result;}
  private async change(revision:number,mutate:(state:RuntimePresetLibrary)=>void){
    await this.load();if(revision!==this.state!.revision)throw new Error('Runtime presets changed. Refresh them before saving.');
    const next=structuredClone(this.state!);mutate(next);next.revision++;
    if(identity(await this.stat())!==this.fileIdentity)throw new Error('Runtime presets changed in another launcher window. Reopen Raichi.');
    const temporary=path.join(this.directory,`runtime-presets-${randomUUID()}.pending`);
    try{const handle=await fs.open(temporary,'wx',0o600);try{await handle.writeFile(JSON.stringify(next,null,2));await handle.sync();}finally{await handle.close();}if(identity(await this.stat())!==this.fileIdentity)throw new Error('Runtime presets changed before saving. Reopen Raichi.');await fs.rename(temporary,this.file());this.fileIdentity=identity(await this.stat());this.state=next;this.changed();return structuredClone(next);}
    finally{await fs.rm(temporary,{force:true});}
  }
  list(){return this.run(async()=>{await this.load();return structuredClone(this.state!);});}
  save(input:{revision:number;name:string;settings:LaunchSettings}){return this.run(async()=>{const name=title(input?.name),settings=presetSettings(input?.settings);return this.change(input?.revision,state=>{if(state.presets.length>=24)throw new Error('Your library holds 24 runtime presets. Remove one before saving another.');if(state.presets.some(row=>row.name.toLowerCase()===name.toLowerCase()))throw new Error('A runtime preset already has this name.');state.presets.push({id:randomUUID(),name,settings});});});}
  rename(input:{revision:number;id:string;name:string}){return this.run(()=>this.change(input?.revision,state=>{const row=state.presets.find(p=>p.id===input?.id);if(!row)throw new Error('Choose a saved runtime preset.');const name=title(input?.name);if(state.presets.some(p=>p.id!==row.id&&p.name.toLowerCase()===name.toLowerCase()))throw new Error('A runtime preset already has this name.');row.name=name;}));}
  remove(input:{revision:number;id:string}){return this.run(()=>this.change(input?.revision,state=>{if(!state.presets.some(row=>row.id===input?.id))throw new Error('Choose a saved runtime preset.');state.presets=state.presets.filter(row=>row.id!==input.id);if(state.defaultId===input.id)state.defaultId='';}));}
  setDefault(input:{revision:number;id:string}){return this.run(()=>this.change(input?.revision,state=>{if(typeof input?.id!=='string'||input.id&&!state.presets.some(row=>row.id===input.id))throw new Error('Choose a saved runtime preset or Minecraft defaults.');state.defaultId=input.id;}));}
  async defaults(){const library=await this.list();return library.presets.find(row=>row.id===library.defaultId)?.settings;}
}
