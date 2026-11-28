import {promises as fs} from 'node:fs';
import {spawn} from 'node:child_process';
import type {JavaRuntime} from '../../src/shared/contracts';
import {garbageCollectors,type GarbageCollector} from '../../src/shared/java-controls';
import {gameEnvironment} from './launch-extras';

export function collectorSetting(value:unknown):GarbageCollector{
 if(value===undefined)return 'automatic';
 if(typeof value!=='string'||!garbageCollectors.some(row=>row.id===value))throw Error('Choose a listed Java garbage collector.');
 return value as GarbageCollector;
}
export function collectorArguments(value:unknown,major:number):string[]{
 const selected=collectorSetting(value);if(selected==='automatic')return [];
 if(selected==='cms'&&major>=14)throw Error('CMS was removed in Java14. Choose Automatic or a collector supported by this runtime.');
 if((selected==='zgc'||selected==='shenandoah')&&major<15)throw Error('Choose Java15 or newer for this non-experimental concurrent collector.');
 return [{serial:'-XX:+UseSerialGC',parallel:'-XX:+UseParallelGC',g1:'-XX:+UseG1GC',cms:'-XX:+UseConcMarkSweepGC',zgc:'-XX:+UseZGC',shenandoah:'-XX:+UseShenandoahGC'}[selected]];
}
export function collectorConflicts(value:unknown,jvmArguments:string[]){
 if(collectorSetting(value)!=='automatic'&&jvmArguments.some(arg=>/^-XX:[+-](?:Use\w*GC|ZGenerational|Shenandoah\w*)$|^-XX:(?:ShenandoahGCMode|ZCollectionInterval)=/i.test(arg)))throw Error('Remove custom collector-selection JVM options before choosing a garbage collector, or choose Automatic to keep your custom JVM options.');
}
export async function collectorAvailable(java:JavaRuntime,value:unknown,signal:AbortSignal):Promise<boolean>{
 const args=collectorArguments(value,java.major);if(!args.length)return true;signal.throwIfAborted();
 const before=await fs.lstat(java.path);if(!before.isFile()||before.isSymbolicLink())throw Error('Choose a regular Java executable.');
 const available=await new Promise<boolean>((resolve,reject)=>{
  const child=spawn(java.path,['-Xms16m','-Xmx64m',...args,'-version'],{shell:false,windowsHide:true,env:gameEnvironment(),stdio:['ignore','pipe','pipe']});let output=0,timedOut=false,settled=false;
  const finish=(result?:boolean,error?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);error?reject(error):resolve(result!);};
  const abort=()=>child.kill(),timer=setTimeout(()=>{timedOut=true;child.kill();},8000);
  for(const stream of[child.stdout,child.stderr])stream.on('data',(bytes:Buffer)=>{output+=bytes.length;if(output>64000){timedOut=true;child.kill();}});
  child.once('error',error=>finish(undefined,error));child.once('close',code=>signal.aborted?finish(undefined,signal.reason):timedOut?finish(undefined,Error('The Java collector check did not respond. Retry with a working runtime.')):finish(code===0));
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
 });
 const after=await fs.lstat(java.path);if(before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ino!==after.ino)throw Error('The Java executable changed during its collector check.');
 return available;
}
export async function checkedCollectorArguments(java:JavaRuntime,value:unknown,signal:AbortSignal){
 const args=collectorArguments(value,java.major);if(!await collectorAvailable(java,value,signal))throw Error('The selected Java runtime does not provide that garbage collector. Choose Automatic or check another installed runtime.');return args;
}
