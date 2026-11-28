import {promises as fs,createReadStream} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {PassThrough} from 'node:stream';
import {StringDecoder} from 'node:string_decoder';
import {randomBytes,createHash} from 'node:crypto';
import type {ProcessWrapper} from '../../src/shared/java-controls';
import {windowsWrapperBroker} from './windows-wrapper-broker';

export function processWrapper(value:unknown):ProcessWrapper|undefined{
 if(value===undefined)return;
 if(!value||typeof value!=='object'||Object.keys(value).some(key=>!['enabled','executable','args','timeoutSeconds'].includes(key)))throw Error('Choose a valid game wrapper.');
 const row=value as ProcessWrapper;
 if(typeof row.enabled!=='boolean'||typeof row.executable!=='string'||row.executable.length>1000||/[\x00-\x1f]/.test(row.executable)||row.executable&&(!path.isAbsolute(row.executable)||!/^\w:[\\/]/.test(row.executable)||path.extname(row.executable).toLowerCase()!=='.exe')||row.enabled&&!row.executable)throw Error('Choose a local Windows executable for this game wrapper.');
 if(/^(?:cmd|powershell|pwsh|wscript|cscript|mshta|rundll32|regsvr32)\.exe$/i.test(path.basename(row.executable)))throw Error('Choose a transparent executable wrapper, not a shell or script host.');
 if(!Array.isArray(row.args)||row.args.length>32||row.args.some(arg=>typeof arg!=='string'||arg.length>2000||/[\0\r\n]/.test(arg))||!Number.isInteger(row.timeoutSeconds)||row.timeoutSeconds<10||row.timeoutSeconds>120)throw Error('Use up to 32 separate wrapper arguments and a startup limit between 10 and 120 seconds.');
 return {enabled:row.enabled,executable:row.executable,args:[...row.args],timeoutSeconds:row.timeoutSeconds};
}
const errors:Record<string,string>={argument_file_changed:'The managed Java arguments changed or could not be locked. No wrapped game was accepted.',java_exited_before_tracking:'Java closed before its process could be verified. Check this session’s game output.',java_not_started:'The wrapper exited without starting the exact Java game command.',startup_timeout:'The wrapper did not start the exact Java game before its startup limit.',multiple_java:'The wrapper started more than one matching game. Its owned process job was stopped.',process_limit:'The wrapper exceeded its 32-process job limit.',command_limit:'The wrapped Java command is too long for Windows.',windows_job_unavailable:'Windows could not establish the owned wrapper job. No untracked game is accepted.',wrapper_failed:'The transparent wrapper failed. Check its executable and forwarding arguments.'};
// A detached Node bootstrap preserves inherited pipes on Windows, unlike a
// detached powershell.exe, and keeps a running broker independent of app exit.
const wrapperBootstrap=String.raw`const{spawn}=require('node:child_process'),fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto');
const script=process.env.RAICHI_WRAPPER_SCRIPT,proof=[[script,process.env.RAICHI_WRAPPER_PS_SHA],[__filename,process.env.RAICHI_WRAPPER_JS_SHA]],env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const cleanup=async()=>{for(const[file,expected]of proof)try{if(createHash('sha256').update(await fs.readFile(file)).digest('hex')===expected)await fs.rm(file,{force:true});}catch{}};
const child=spawn(process.env.RAICHI_WRAPPER_POWERSHELL,['-NoProfile','-NonInteractive','-Command','& ([ScriptBlock]::Create([IO.File]::ReadAllText($env:RAICHI_WRAPPER_SCRIPT)))'],{windowsHide:true,shell:false,env,stdio:'inherit'});
let done=false;const finish=async code=>{if(done)return;done=true;await cleanup();process.exit(code);};child.once('error',()=>{process.stderr.write('The local Windows process broker could not start.\n');void finish(2);});child.once('close',code=>void finish(code??2));
`;

/** The helper owns a Windows job before the selected wrapper is resumed. Its
 * ready PID is an exact executable/argument-verified Java member, not the wrapper.
 * The broker exits only after that Java handle and the remaining job have ended.
 */
export async function spawnWrappedGame(input:{wrapper:ProcessWrapper;java:string;args:string[];directory:string;environment:NodeJS.ProcessEnv;script:string;signal:AbortSignal}){
 const wrapper=processWrapper(input.wrapper);if(!wrapper?.enabled)throw Error('Enable an explicitly chosen game wrapper first.');if(process.platform!=='win32')throw Error('Owned game wrappers currently require Windows.');input.signal.throwIfAborted();
 const stat=await fs.lstat(wrapper.executable);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Choose a regular local wrapper executable.');
 const script=path.resolve(input.script);if(!/^[\w-]+-wrapper\.ps1$/.test(path.basename(script)))throw Error('The wrapper helper requires its exact owned session path.');
 let argumentFile:{file:string;sha256:string;bytes:number}|undefined;
 if(input.args.length===1&&input.args[0].startsWith('@')){
  const file=path.resolve(input.directory,input.args[0].slice(1));if(file.toLowerCase()!==script.replace(/-wrapper\.ps1$/,'.args').toLowerCase())throw Error('Use the exact managed argument file for this wrapped session.');
  const before=await fs.lstat(file);if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size<1||before.size>4_000_000)throw Error('The managed Java argument file is not available.');const hash=createHash('sha256');let bytes=0;for await(const chunk of createReadStream(file,{signal:input.signal})){bytes+=(chunk as Buffer).length;if(bytes>before.size)throw Error('The managed Java arguments changed before launch.');hash.update(chunk as Buffer);}const after=await fs.lstat(file);if(bytes!==before.size||before.ino!==after.ino||before.dev!==after.dev||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs)throw Error('The managed Java arguments changed before launch.');argumentFile={file,sha256:hash.digest('hex'),bytes};
 }
 const bytes=Buffer.from(windowsWrapperBroker,'utf8'),bootstrap=script.replace(/\.ps1$/,'.cjs'),bootstrapBytes=Buffer.from(wrapperBootstrap,'utf8'),sha=(value:Buffer)=>createHash('sha256').update(value).digest('hex');await fs.writeFile(script,bytes,{flag:'wx',mode:0o600});
 try{await fs.writeFile(bootstrap,bootstrapBytes,{flag:'wx',mode:0o600});}catch(error){if(await fs.readFile(script).then(value=>sha(value)===sha(bytes),()=>false))await fs.rm(script,{force:true});throw error;}
 const stdout=new PassThrough(),stderr=new PassThrough(),token=randomBytes(32).toString('hex'),prefix='RAICHI_WRAPPER_EVENT '+token+' ';let ready=false,failure='',closed=false,canceled=false;
 let resolveReady:(pid:number)=>void,rejectReady:(error:Error)=>void;
 const started=new Promise<number>((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 const child=spawn(process.execPath,[bootstrap],{cwd:input.directory,shell:false,windowsHide:true,detached:true,env:{...input.environment,ELECTRON_RUN_AS_NODE:'1',RAICHI_WRAPPER_SCRIPT:script,RAICHI_WRAPPER_PS_SHA:sha(bytes),RAICHI_WRAPPER_JS_SHA:sha(bootstrapBytes),RAICHI_WRAPPER_POWERSHELL:path.join(process.env.SystemRoot??'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe')},stdio:['pipe','pipe','pipe']});
 const decoder=new StringDecoder('utf8');let pending='';
 const line=(text:string)=>{if(text.startsWith(prefix)){try{const event=JSON.parse(text.slice(prefix.length));if(event.event==='ready'&&Number.isSafeInteger(event.pid)&&event.pid>0&&!ready){ready=true;resolveReady(event.pid);}else if(event.event==='error'){failure=errors[event.code]??errors.wrapper_failed;if(ready)stdout.write('Raichi wrapper: '+failure+'\n');}}catch{failure=errors.wrapper_failed;}}else stdout.write(text+'\n');};
 child.stdout.on('data',(chunk:Buffer)=>{pending+=decoder.write(chunk);while(pending.includes('\n')){const at=pending.indexOf('\n');line(pending.slice(0,at).replace(/\r$/,''));pending=pending.slice(at+1);}if(pending.length>65536){stdout.write(pending.slice(0,-1024));pending=pending.slice(-1024);}});
 child.stderr.on('data',chunk=>stderr.write(chunk));
 const stop=()=>{canceled=true;if(!closed)child.stdin.write('cancel:'+token+'\n',()=>{});};
 child.stdin.on('error',()=>{});
 child.once('error',()=>{failure='The local Windows wrapper broker could not start.';});
 child.once('close',()=>{closed=true;input.signal.removeEventListener('abort',stop);pending+=decoder.end();if(pending)line(pending);stdout.end();stderr.end();if(!ready)rejectReady(Error(canceled?'The wrapped launch was canceled.':failure||'The wrapper did not produce a verified Java process.'));void fs.readFile(script).then(current=>{if(createHash('sha256').update(current).digest('hex')===createHash('sha256').update(bytes).digest('hex'))return fs.rm(script,{force:true});}).catch(()=>{});});
 child.stdin.write(JSON.stringify({executable:wrapper.executable,prefix:wrapper.args,java:input.java,args:input.args,directory:input.directory,environment:input.environment,token,timeout:wrapper.timeoutSeconds,...(argumentFile?{argumentFile:argumentFile.file,argumentSha256:argumentFile.sha256,argumentBytes:argumentFile.bytes}:{})})+'\n',()=>{});
 input.signal.addEventListener('abort',stop,{once:true});if(input.signal.aborted)stop();
 return {child,stdout,stderr,started,stop};
}
