import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import type {LaunchEnvironment,LaunchHook} from '../../src/shared/launch-extras';

const reserved=/^(?:JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JDK_JAVA_OPTIONS|CLASSPATH|RAICHI_.*|CODEX_.*|.*(?:ACCESS_TOKEN|REFRESH_TOKEN|CLIENT_SECRET|API_KEY))$/i;
export function launchEnvironment(value:unknown):LaunchEnvironment[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>32)throw new Error('Use up to 32 environment variables.');
  const names=new Set<string>();
  return value.map(row=>{
    if(!row||Object.keys(row).some(k=>!['name','value'].includes(k))||typeof row.name!=='string'||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(row.name)||reserved.test(row.name)||typeof row.value!=='string'||row.value.length>4096||/[\0\r\n]/.test(row.value))throw new Error('Use valid environment names and single-line values. Java injection options and launcher credentials are managed by Raichi.');
    const name=row.name.toUpperCase();if(names.has(name))throw new Error('Each environment variable can appear only once.');names.add(name);
    return {name:row.name,value:row.value};
  });
}
export function launchHook(value:unknown):LaunchHook|undefined{
  if(value===undefined)return;
  if(!value||typeof value!=='object'||Object.keys(value).some(k=>!['enabled','executable','args','timeoutSeconds','continueOnFailure'].includes(k)))throw new Error('Invalid launch action.');
  const row=value as LaunchHook;
  if(typeof row.enabled!=='boolean'||typeof row.continueOnFailure!=='boolean'||typeof row.executable!=='string'||row.executable.length>1000||/[\x00-\x1f]/.test(row.executable)||row.executable&&(!path.isAbsolute(row.executable)||!/^\w:\\|^\w:\//.test(row.executable)||path.extname(row.executable).toLowerCase()!=='.exe')||row.enabled&&!row.executable)throw new Error('Choose a local executable for this launch action.');
  if(!Array.isArray(row.args)||row.args.length>32||row.args.some(a=>typeof a!=='string'||a.length>2000||/[\0\r\n]/.test(a))||!Number.isInteger(row.timeoutSeconds)||row.timeoutSeconds<1||row.timeoutSeconds>120)throw new Error('Use up to 32 separate arguments and a timeout between 1 and 120 seconds.');
  return {enabled:row.enabled,executable:row.executable,args:[...row.args],timeoutSeconds:row.timeoutSeconds,continueOnFailure:row.continueOnFailure};
}
export function gameEnvironment(environment:LaunchEnvironment[]=[],inherited:NodeJS.ProcessEnv=process.env){
  const result:NodeJS.ProcessEnv={};
  for(const [name,value] of Object.entries(inherited))if(!reserved.test(name))result[name]=value;
  for(const row of launchEnvironment(environment)){
    for(const key of Object.keys(result))if(key.toUpperCase()===row.name.toUpperCase())delete result[key];
    result[row.name]=row.value;
  }
  return result;
}
export async function runLaunchHook(hook:LaunchHook|undefined,directory:string,environment:NodeJS.ProcessEnv,signal:AbortSignal,onFailure:(reason:string)=>void=()=>{}):Promise<'skipped'|'complete'|'continued'>{
  const valid=launchHook(hook);if(!valid?.enabled)return 'skipped';signal.throwIfAborted();
  const fail=(message:string)=>{if(signal.aborted)throw signal.reason;onFailure(message);if(valid.continueOnFailure)return 'continued' as const;throw new Error(message);};
  let stat;try{stat=await fs.lstat(valid.executable);}catch{return fail('The launch action executable could not be read. Choose it again in this profile’s settings.');}
  if(!stat.isFile()||stat.isSymbolicLink())return fail('Choose a regular local executable for this launch action.');signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const child=spawn(valid.executable,valid.args,{cwd:directory,env:environment,shell:false,windowsHide:true,stdio:'ignore'});let settled=false;let timeout:ReturnType<typeof setTimeout>;let stoppedReason:string|undefined;
    const cleanup=()=>{clearTimeout(timeout);signal.removeEventListener('abort',abort);};
    const finish=(error?:string)=>{if(settled)return;settled=true;cleanup();if(error){try{resolve(fail(error));}catch(cause){reject(cause);}}else resolve('complete');};
    const abort=()=>{stoppedReason='The launch action was canceled.';child.kill();};
    timeout=setTimeout(()=>{stoppedReason='The launch action exceeded its time limit.';child.kill();},valid.timeoutSeconds*1000);
    child.once('error',()=>finish('The launch action could not start. Check its executable and permissions.'));
    child.once('close',(code,exitSignal)=>finish(stoppedReason??(code===0?undefined:code!==null?`The launch action exited with code ${code}.`:exitSignal?`The launch action stopped with ${exitSignal}.`:'The launch action stopped before reporting an exit code.')));
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });
}
