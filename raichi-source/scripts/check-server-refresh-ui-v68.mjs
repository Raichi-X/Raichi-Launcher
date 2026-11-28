import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'server-refresh-ui-v68-'));
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Servers} from './src/pages/Servers';
import {actions} from './src/state/workspace';
const workspace={profiles:['A','B','C'].map(id=>({id,name:'Profile '+id,gameDirectory:'fixture-'+id})),preferences:{homeProfileId:'A'},revision:0,runtime:{version:'fixture'}};
const row=(name,address,index=0)=>({name,address,index,favorite:false});
const lists={A:{revision:'same-revision',rows:[row('A home','shared.example')]},B:{revision:'same-revision',rows:[row('B home','shared.example')]},C:{revision:'same-revision',rows:Array.from({length:6},(_,index)=>row('C'+index,'c'+index+'.example',index))}};
const calls=[],pending=[],passed=[];let active=0,maxActive=0,workspaceChanged;
const check=(condition,message)=>{if(!condition)throw new Error(message);passed.push(message);};
window.raichi={onWorkspaceChanged:callback=>{workspaceChanged=callback;return()=>{workspaceChanged=undefined;};},onLaunchChanged:()=>()=>{},request:async(channel,input)=>{calls.push({channel,input});if(channel==='workspace:get')return{ok:true,value:structuredClone(workspace)};if(channel==='servers:list')return{ok:true,value:structuredClone(lists[input.profileId])};if(channel==='servers:status'){active++;maxActive=Math.max(maxActive,active);return new Promise(resolve=>pending.push({input,finish:value=>{active--;resolve({ok:true,value});}}));}throw new Error('Unexpected fixture channel '+channel);}};
let root=createRoot(document.getElementById('root'));
const waitFor=async(predicate,message)=>{const deadline=Date.now()+4000;while(Date.now()<deadline){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error(message+'; page='+document.body.textContent);};
const mount=async()=>{root.render(<React.StrictMode><Servers/></React.StrictMode>);await new Promise(resolve=>setTimeout(resolve,30));};
const remount=async()=>{root.unmount();document.getElementById('root').innerHTML='';root=createRoot(document.getElementById('root'));await mount();};
const statusCount=profile=>calls.filter(call=>call.channel==='servers:status'&&call.input.profileId===profile).length;
const statusPending=profile=>pending.find(item=>item.input.profileId===profile);
const finish=(item,value)=>{const index=pending.indexOf(item);if(index<0)throw new Error('Missing pending status');pending.splice(index,1);item.finish(value);};
const button=label=>document.querySelector('button[aria-label="'+label+'"]');
const click=async label=>{await waitFor(()=>button(label)&&!button(label).disabled,'Missing enabled '+label);button(label).click();await new Promise(resolve=>setTimeout(resolve,25));};
const select=async profile=>{const element=document.querySelector('[aria-label="Server list profile"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(element,profile);element.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(resolve=>setTimeout(resolve,25));};
const online=motd=>({online:true,players:7,maxPlayers:20,latency:12,motd});
async function run(){
  await actions.refresh();await mount();await waitFor(()=>statusPending('A'),'StrictMode mount never started its auto check');
  check(statusCount('A')===1,'StrictMode mount starts one usable auto scan after effect cleanup.');finish(statusPending('A'),online('Initial A'));await waitFor(()=>document.body.textContent.includes('Initial A'),'Initial auto result missing');
  await remount();await waitFor(()=>statusPending('A'),'Revisit did not auto check unchanged revision');check(statusCount('A')===2,'Revisiting Servers auto-checks even when the list revision is unchanged.');finish(statusPending('A'),{online:false,error:'Cached offline fixture'});await waitFor(()=>document.body.textContent.includes('Cached offline fixture'),'Offline result missing');
  await click('Refresh status for A home');let manual=statusPending('A');check(manual?.input.forceRefresh===true,'A row Refresh explicitly requests cache bypass.');finish(manual,online('Fresh A'));await waitFor(()=>document.body.textContent.includes('Fresh A'),'Manual online result missing');check(!button('Refresh status for A home').disabled,'A completed manual check releases its visible checking state.');
  const beforeRefresh=statusCount('A');await click('Refresh server list');await waitFor(()=>statusCount('A')===beforeRefresh+1&&statusPending('A'),'List Refresh did not restart scan');const staleAuto=statusPending('A');check(staleAuto.input.forceRefresh===true,'List Refresh rechecks unchanged saved servers and bypasses status cache.');
  await select('B');await waitFor(()=>statusPending('B'),'Profile B auto check missing');check(!document.body.textContent.includes('Fresh A'),'Switching profiles immediately clears the prior profile’s displayed status.');finish(statusPending('B'),online('Correct B'));await waitFor(()=>document.body.textContent.includes('Correct B'),'Profile B result missing');finish(staleAuto,online('STALE AUTO A'));await new Promise(resolve=>setTimeout(resolve,35));check(!document.body.textContent.includes('STALE AUTO A')&&document.body.textContent.includes('Correct B'),'A late auto result from another profile cannot overwrite the current profile.');
  await select('A');await waitFor(()=>statusPending('A'),'Profile A recheck missing');finish(statusPending('A'),online('A before manual'));await waitFor(()=>document.body.textContent.includes('A before manual'),'A result missing');await click('Refresh status for A home');const staleManual=statusPending('A');await select('B');await waitFor(()=>statusPending('B'),'Second B check missing');finish(staleManual,online('STALE MANUAL A'));await new Promise(resolve=>setTimeout(resolve,35));check(!document.body.textContent.includes('STALE MANUAL A')&&button('Refresh status for B home').disabled,'A late manual result is ignored and cannot clear a different profile’s active spinner.');finish(statusPending('B'),online('Final B'));await waitFor(()=>document.body.textContent.includes('Final B'),'Final B missing');check(!button('Refresh status for B home').disabled,'The current profile’s own completion releases its spinner.');
  const beforeBackground=statusCount('B');workspaceChanged();await waitFor(()=>statusCount('B')===beforeBackground+1&&statusPending('B'),'Workspace refresh scan missing');check(statusPending('B').input.forceRefresh===false,'Background workspace refresh reuses the short backend cache.');finish(statusPending('B'),online('Background B'));await waitFor(()=>document.body.textContent.includes('Background B'),'Background status missing');
  await select('C');await waitFor(()=>pending.filter(item=>item.input.profileId==='C').length===2,'C initial batch missing');for(const index of [2,3,4,5])button('Refresh status for C'+index).click();await new Promise(resolve=>setTimeout(resolve,30));check(active===4&&maxActive===4,'Rapid manual clicks alongside auto discovery never exceed four active checks.');
  const deadline=Date.now()+3000;while(Date.now()<deadline){while(pending.length)finish(pending[0],online('C online'));await new Promise(resolve=>setTimeout(resolve,35));if(!pending.length&&document.querySelectorAll('.server-card .online').length===6)break;}
  check(active===0&&document.querySelectorAll('.server-card .online').length===6,'Automatic batches and manual checks finish without leaving a stuck checking row.');
  root.unmount();window.fixtureResult={result:'PASS',checks:passed.length,passed,maxActive};
}
run().catch(error=>{window.fixtureResult={result:'FAIL',error:error.stack??error.message,active,pending:pending.map(item=>item.input)};});
`;
await build({stdin:{contents:renderer,sourcefile:'server-refresh-ui-fixture.tsx',resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(fixture,'renderer.js')});
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><html><body><div id="root"></div><script src="renderer.js"></script></body></html>');
await fs.writeFile(path.join(fixture,'main.cjs'),`
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');app.setPath('userData',path.join(__dirname,'electron-data'));app.disableHardwareAcceleration();app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});await win.loadFile(path.join(__dirname,'index.html'));const deadline=Date.now()+35000;while(Date.now()<deadline){const result=await win.webContents.executeJavaScript('window.fixtureResult');if(result){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(result,null,2));app.exit(result.result==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('UI fixture timed out');}).catch(error=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});
`);
const require=createRequire(import.meta.url),binary=require('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const execution=await new Promise((resolve,reject)=>{const child=spawn(binary,[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output=(output+chunk.toString()).slice(-6000));const timer=setTimeout(()=>{child.kill();reject(new Error('UI fixture timed out. '+output));},45000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
const report=await fs.readFile(path.join(fixture,'report.json'),'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;return{result:'FAIL',error:'Electron exited before producing its report.',exitCode:execution.code,output:execution.output};});
report.fixtureDirectory=fixture;report.scope='Actual Servers React controls under StrictMode with deferred in-memory status responses. Covers mount/revisit, explicit cache bypass, profile isolation, stale auto/manual completions, background reload and bounded concurrency. No public server, Minecraft file or account was accessed.';
await fs.writeFile(path.join(verification,'server-refresh-ui-v68.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(execution.code!==0||report.result!=='PASS')process.exitCode=1;
