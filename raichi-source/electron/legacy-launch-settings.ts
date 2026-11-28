import path from 'node:path';
import os from 'node:os';
import {probeJava} from './game/java';
import type {LaunchSettings} from '../src/shared/contracts';

export const legacyValue=(value:any,key:string)=>value?.[key]??value?.[key[0].toLowerCase()+key.slice(1)];
// Older launchers use null/zero override fields to inherit the global value.
const number=(...values:unknown[])=>values.map(value=>value===undefined||value===null||value===''?NaN:Number(value)).find(value=>Number.isFinite(value)&&value>0);
/** Normalize only imported settings. The source launcher files are never edited. */
export async function legacyLaunchSettings(row:any,global:any,physicalBytes=os.totalmem(),verify=probeJava):Promise<{settings:LaunchSettings;notes:string[]}>{
  const get=legacyValue,notes:string[]=[],max=Math.max(512,Math.min(65536,Math.floor(physicalBytes/1024/1024)));
  const clamp=(value:number|undefined,fallback:number,min:number,maxValue:number,label:string)=>{const original=value??fallback,next=Math.min(maxValue,Math.max(min,Math.floor(original)));if(next!==original)notes.push(`${label} adjusted from ${original} to ${next}.`);return next;};
  const memoryMb=clamp(number(get(row,'MaxMemoryMbOverride'),get(global,'MaxMemoryMb')),4096,512,max,'Maximum memory');
  const minMemoryMb=clamp(number(get(row,'MinMemoryMbOverride'),get(global,'MinMemoryMb')),512,256,memoryMb,'Minimum memory');
  let width=number(get(row,'ResolutionWidthOverride'),get(global,'ResolutionWidth'))??0,height=number(get(row,'ResolutionHeightOverride'),get(global,'ResolutionHeight'))??0;
  if(width<=0||height<=0){if(width||height)notes.push('Incomplete resolution changed to automatic sizing.');width=height=0;}
  else{width=clamp(width,0,640,7680,'Window width');height=clamp(height,0,480,4320,'Window height');}
  const original=get(row,'JavaPathOverride')||get(global,'JavaPath');let javaPath='';
  if(typeof original==='string'&&original){
    if(path.isAbsolute(original)&&!/[\x00-\x1f]/.test(original)&&/^javaw?\.exe$/i.test(path.basename(original))){
      const candidate=path.join(path.dirname(original),'java.exe');
      try{javaPath=(await verify(candidate)).path;if(path.basename(original).toLowerCase()==='javaw.exe')notes.push('Java window executable replaced by its verified java.exe sibling.');}
      catch{notes.push('The previous Java runtime could not be verified; automatic Java selection will be used.');}
    }else notes.push('The previous Java path is unsupported; automatic Java selection will be used.');
  }
  const name=get(global,'LocalPlayerName');
  return {settings:{memoryMb,minMemoryMb,width,height,javaPath,loaderVersion:String(get(row,'LoaderVersion')??''),playerName:typeof name==='string'&&/^[A-Za-z0-9_]{3,16}$/.test(name)?name:'',jvmArguments:[]},notes};
}
