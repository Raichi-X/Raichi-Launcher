import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'mission-ui-v67-'));
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Mission} from './src/pages/Mission';
import {actions} from './src/state/workspace';
const profile=id=>({id,name:id==='first'?'Survival':'Creative',version:'1.21.11',loader:'fabric',gameDirectory:'C:\\Private Fixture\\.minecraft',folderName:id,source:'new',client:true,playtime:0});
const profiles=['first','second'].map(profile);
const workspace={profiles,preferences:{homeProfileId:'first',linkedDirectory:'private'},revision:0,runtime:{version:'fixture',home:'fixture',legacyDetected:false}};
const privateLog='[12:24:00] [Render thread/INFO]: Opened C:\\Users\\Private Person\\.minecraft\\logs\\latest.log\n[12:24:01] [Render thread/WARN]: Connecting to private-server.example, 25565\n[12:24:02] [Render thread/ERROR]: Authorization: Bearer fixture-secret-token UUID 12345678-1234-1234-1234-123456789abc\n    at fixture.Mod.load(Mod.java:12)';
const calls=[],passed=[];let concurrent=0,maxConcurrent=0,copied='',notes=[{id:'note1',title:'Build ideas',body:'Original note',modified:new Date().toISOString()}];
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text;}}});
window.raichi={onWorkspaceChanged:()=>()=>{},onLaunchChanged:()=>()=>{},request:async(channel,input)=>{
  calls.push({channel,input});
  let value;
  switch(channel){
    case 'workspace:get':value=workspace;break;
    case 'preferences:set':value=workspace.preferences;break;
    case 'logs:read':concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent);await new Promise(resolve=>setTimeout(resolve,input.profileId==='first'?250:20));concurrent--;value=input.profileId==='first'?'Old profile must not appear':privateLog;break;
    case 'logs:export':value={saved:true};break;
    case 'notes:list':value=notes;break;
    case 'notes:save':notes=[input];value=input;break;
    case 'notes:delete':notes=[];break;
    default:throw new Error('Unexpected channel '+channel);
  }
  return {ok:true,value};
}};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const wait=async(predicate,message)=>{const deadline=Date.now()+5000;while(Date.now()<deadline){if(predicate())return;await sleep(20);}throw new Error(message+' '+document.body.textContent);};
const check=(condition,message)=>{if(!condition)throw new Error(message);passed.push(message);};
const button=text=>[...document.querySelectorAll('button')].find(row=>row.textContent.trim()===text);
const click=async text=>{await wait(()=>button(text)&&!button(text).disabled,'Missing enabled '+text);button(text).click();await sleep(20);};
const change=(selector,value)=>{const element=document.querySelector(selector),proto=element instanceof HTMLSelectElement?HTMLSelectElement.prototype:element instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(element,value);element.dispatchEvent(new Event(element instanceof HTMLSelectElement?'change':'input',{bubbles:true}));};
const count=channel=>calls.filter(call=>call.channel===channel).length;
async function run(){
  await actions.refresh();createRoot(document.getElementById('root')).render(<Mission/>);
  await wait(()=>count('logs:read')===1,'Initial read missing');change('[aria-label="Profile console"]','second');
  await wait(()=>document.querySelectorAll('.mission-log-line').length===4,'Second profile did not render');
  check(maxConcurrent===1&&!document.body.textContent.includes('Old profile must not appear'),'Profile switching serializes reads and hides stale results.');
  check(!document.body.textContent.includes('fixture-secret-token')&&!document.body.textContent.includes('Private Person')&&!document.body.textContent.includes('private-server.example'),'The initial console view hides credentials, local paths and server addresses.');
  change('[aria-label="Filter game log"]','warn');await wait(()=>document.querySelectorAll('.mission-log-line').length===1,'Text filter missing');
  check(document.querySelector('.mission-log-line').classList.contains('level-warn'),'Text filtering updates immediately without another log read.');
  const before=count('logs:read');change('[aria-label="Log severity"]','error');await wait(()=>document.body.textContent.includes('No matching messages'),'Combined filter empty state missing');
  check(count('logs:read')===before,'Severity and text filtering run locally.');
  change('[aria-label="Filter game log"]','');await wait(()=>document.querySelectorAll('.mission-log-line').length===2,'Error stack trace not grouped');
  check(document.querySelector('.console-frame-footer').textContent.includes('2 of 4 lines'),'Filtered line counts include the error stack trace.');
  document.querySelector('.console-private input').click();await wait(()=>document.body.textContent.includes('fixture-secret-token'),'Original local view missing');
  await click('Copy matching lines');
  check(copied.includes('ERROR')&&!copied.includes('fixture-secret-token')&&!copied.includes('12345678-1234'),'Copy is redacted even while the original local view is selected.');
  await click('Save diagnostics');await wait(()=>count('logs:export')===1,'Export request missing');
  check(!calls.find(call=>call.channel==='logs:export').input.text.includes('fixture-secret-token'),'Save diagnostics requests bounded redacted content.');
  const labels=[...document.querySelectorAll('.console-view-options label')];labels.find(row=>row.textContent.includes('Wrap lines')).querySelector('input').click();labels.find(row=>row.textContent.includes('Compact')).querySelector('input').click();await sleep(20);
  check(document.querySelector('.mission-log').classList.contains('is-compact')&&!document.querySelector('.mission-log').classList.contains('is-wrapped'),'Density and wrapping controls update the view.');
  await click('Live updates off');await wait(()=>count('logs:read')>before,'Live initial read missing');const afterEnable=count('logs:read');await wait(()=>count('logs:read')>afterEnable,'Live repeat missing');
  check(maxConcurrent===1,'Live updates refresh repeatedly without overlapping reads.');
  await click('Notes');await wait(()=>document.querySelector('.notes-list button strong')?.textContent==='Build ideas','Saved notes missing');document.querySelector('.notes-list button strong').closest('button').click();await sleep(20);change('[aria-label="Note contents"]','Draft with new build ideas');await sleep(20);
  check(sessionStorage.getItem('raichi-note-draft').includes('Draft with new build ideas'),'Note edits keep their existing local draft behavior.');
  const stopped=count('logs:read');await sleep(2200);check(count('logs:read')===stopped,'Opening Notes pauses console polling.');
  await click('Save note');await wait(()=>count('notes:save')===1,'Note save missing');check(!sessionStorage.getItem('raichi-note-draft'),'Saving a note clears its draft.');
  await click('Console');await wait(()=>document.querySelectorAll('.mission-log-line').length===2,'Console did not return');
  document.querySelector('.console-private input').click();await sleep(30);change('[aria-label="Log severity"]','all');change('[aria-label="Filter game log"]','');
  await wait(()=>document.querySelector('.console-private input').checked&&document.querySelectorAll('.mission-log-line').length===4&&!document.body.textContent.includes('fixture-secret-token'),'Private final screenshot state missing');
  await sleep(200);window.fixtureReadyForCapture=true;
  await sleep(200);window.fixtureResult={result:'PASS',checks:passed.length,passed};
}
run().catch(error=>{window.fixtureResult={result:'FAIL',error:error.stack??error.message};});
`;
await build({stdin:{contents:renderer,sourcefile:'mission-ui-fixture.tsx',resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(fixture,'renderer.js')});
const styleFiles=['tokens','app','phase1','r29-visual-refresh','r29-premium-system','r29-clarity-polish','incident-layout-fixes','v65-refinement'];
const css=(await Promise.all(styleFiles.map(name=>fs.readFile(`src/styles/${name}.css`,'utf8')))).join('\n').replaceAll('url(/fonts/','url(fonts/');
await fs.writeFile(path.join(fixture,'baseline.css'),css);await fs.cp('public/fonts',path.join(fixture,'fonts'),{recursive:true});
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="baseline.css"><link rel="stylesheet" href="renderer.css"></head><body style="margin:0;padding:32px 40px;overflow:auto"><div id="root"></div><script src="renderer.js"></script></body></html>');
await fs.writeFile(path.join(fixture,'main.cjs'),`
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');
app.setPath('userData',path.join(__dirname,'electron-data'));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{const win=new BrowserWindow({width:1280,height:1080,show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});await win.loadFile(path.join(__dirname,'index.html'));const deadline=Date.now()+35000;let captured=false;while(Date.now()<deadline){if(!captured&&await win.webContents.executeJavaScript('window.fixtureReadyForCapture')){fs.writeFileSync(path.join(__dirname,'mission-console.png'),(await win.webContents.capturePage()).toPNG());captured=true;}const report=await win.webContents.executeJavaScript('window.fixtureResult');if(report){report.captured=captured;fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(report,null,2));app.exit(report.result==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,40));}throw new Error('Mission UI fixture timed out');}).catch(error=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});
`);
const require=createRequire(import.meta.url),binary=require('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const execution=await new Promise((resolve,reject)=>{const child=spawn(binary,[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output=(output+chunk.toString()).slice(-6000));const timer=setTimeout(()=>{child.kill();reject(new Error('Mission UI fixture timed out. '+output));},45000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
const report=await fs.readFile(path.join(fixture,'report.json'),'utf8').then(JSON.parse).catch(error=>({result:'FAIL',error:error.message,output:execution.output}));report.fixtureDirectory=fixture;report.scope='Real Mission Control React UI in a hidden isolated Electron window, in-memory bridge and synthetic logs only. No user Minecraft data read.';
await fs.writeFile(path.join(verification,'mission-ui-v67.json'),JSON.stringify(report,null,2));
if(report.captured)await fs.copyFile(path.join(fixture,'mission-console.png'),path.join(verification,'mission-console-v67.png'));
console.log(JSON.stringify(report,null,2));if(execution.code!==0||report.result!=='PASS')process.exitCode=1;

