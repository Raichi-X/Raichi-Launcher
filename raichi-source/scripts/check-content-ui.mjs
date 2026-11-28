import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'content-ui-'));
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {LaunchControl,ProfileLaunchSettings} from './src/pages/Launch';
import {Profiles,ProfileDetails,OfflineIdentityDialog} from './src/pages/Profiles';
import {actions} from './src/state/workspace';
const settings={memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:'',playerName:'FixturePlayer',jvmArguments:[]};
const profile={id:'fixture-profile',name:'Snapshot fixture',version:'26.4-snapshot-5',loader:'vanilla',group:'Minecraft',favorite:false,gameDirectory:'C:\\IsolatedFixture\\.minecraft',folderName:'fixture',source:'new',client:true,playtime:0,shareContent:true,launch:settings};
let workspace={profiles:[profile],preferences:{homeProfileId:profile.id,linkedDirectory:profile.gameDirectory},revision:0,runtime:{version:'fixture',home:'fixture',legacyDetected:false}};
let mods=[],reviewFails=false,disableFails=false,launchFails=false;const calls=[],passed=[];
const check=(condition,message)=>{if(!condition)throw new Error(message);passed.push(message);};
window.raichi={onWorkspaceChanged:()=>()=>{},onLaunchChanged:()=>()=>{},request:async(channel,input)=>{
  calls.push({channel,input});
  try{
    let value;
    switch(channel){
      case 'workspace:get':value=structuredClone(workspace);break;
      case 'launch:list':value=[];break;
      case 'launch:prepareExisting':value=structuredClone(profile);break;
      case 'content:list':value=input.kind==='mods'?mods:[];break;
      case 'content:icons':value={};break;
      case 'content:versionPlan':if(reviewFails)throw new Error('Compatibility catalog is offline');value={id:'plan',profileId:profile.id,profileName:profile.name,fromVersion:profile.version,toVersion:profile.version,loader:'vanilla',compatible:[],unavailable:[{file:'Fixture.jar',title:'Fixture mod',reason:'Vanilla does not load mods'}],unrecognized:[],totalBytes:0,expires:new Date(Date.now()+300000).toISOString()};break;
      case 'content:disableAllMods':if(disableFails)throw new Error('Fixture disable operation failed');value={disabled:mods.length};mods=[];break;
      case 'launch:start':if(launchFails)throw new Error('Fixture launch failed');value={id:'session',profileId:profile.id,state:'checking',stage:'Checking game files'};break;
      case 'launch:settings':profile.launch=input.settings;profile.client=input.client;value=structuredClone(profile);break;
      case 'profiles:remove':workspace={...workspace,profiles:[],revision:workspace.revision+1};value={id:input.id,activeProfileId:''};break;
      case 'content:import':value={imported:1,skipped:0,warnings:[]};break;
      default:throw new Error('Unexpected fixture channel '+channel);
    }
    return {ok:true,value};
  }catch(error){return {ok:false,error:{code:'FIXTURE',message:error.message}};}
}};
let root=createRoot(document.getElementById('root'));
const waitFor=async(predicate,message)=>{const deadline=Date.now()+4000;while(Date.now()<deadline){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error(message+'; page='+document.body.textContent);};
const button=(text)=>[...document.querySelectorAll('button')].find(row=>row.textContent.trim()===text);
const click=async(text)=>{await waitFor(()=>button(text)&&!button(text).disabled,'Missing enabled '+text);button(text).click();};
const mount=async(element)=>{root.unmount();document.getElementById('root').innerHTML='';root=createRoot(document.getElementById('root'));root.render(element);await new Promise(resolve=>setTimeout(resolve,30));};
const count=channel=>calls.filter(row=>row.channel===channel).length;
const activeMod=()=>({id:'Fixture.jar',name:'Fixture.jar',size:10,modified:new Date().toISOString(),directory:false,enabled:true});
async function preparePlay(failReview=false){mods=[activeMod()];reviewFails=failReview;disableFails=false;launchFails=false;await actions.refresh();await mount(<LaunchControl profile={profile}/>);await click('Play');await click('Start local session');await waitFor(()=>button('Disable all mods & play')&&!button('Disable all mods & play').disabled,'Preflight missing');}
async function run(){
  await preparePlay();let before=count('launch:start');await click('Disable all mods & play');await waitFor(()=>count('launch:start')===before+1&&!document.querySelector('dialog[open]'),'Disable-and-play did not launch');
  const disableIndex=calls.findIndex(row=>row.channel==='content:disableAllMods'),launchIndex=calls.findIndex(row=>row.channel==='launch:start');check(disableIndex>=0&&disableIndex<launchIndex&&mods.length===0,'The Vanilla snapshot button disables mods before requesting launch:start and closes after success.');
  check(calls[launchIndex].input.playerName==='FixturePlayer','The reviewed launch keeps the chosen local player identity.');
  await preparePlay(true);before=count('launch:start');await waitFor(()=>document.querySelector('[role=alert]')?.textContent.includes('offline'),'Offline review error missing');await click('Disable all mods & play');await waitFor(()=>count('launch:start')===before+1,'Offline fallback did not launch');check(true,'Disable-and-play remains functional when compatibility review is unavailable.');
  await preparePlay();disableFails=true;before=count('launch:start');await click('Disable all mods & play');await waitFor(()=>document.querySelector('[role=alert]')?.textContent.includes('disable operation failed'),'Disable error missing');check(count('launch:start')===before&&!!document.querySelector('dialog[open]'),'A failed disable keeps the dialog open, displays its error and does not launch.');disableFails=false;await click('Disable all mods & play');await waitFor(()=>count('launch:start')===before+1,'Disable retry did not launch');
  await preparePlay();launchFails=true;before=count('launch:start');await click('Disable all mods & play');await waitFor(()=>document.querySelector('[role=alert]')?.textContent.includes('launch failed'),'Launch error missing');check(!!document.querySelector('dialog[open]'),'A failed launch remains visible in the preflight dialog.');launchFails=false;await click('Disable all mods & play');await waitFor(()=>count('launch:start')===before+2,'Launch retry did not run');
  await actions.refresh();await mount(<ProfileLaunchSettings profile={profile}/>);await click('Save settings');await waitFor(()=>count('launch:settings')>0,'Settings did not save');check(calls.filter(row=>row.channel==='launch:settings').at(-1).input.client===true&&profile.client===true,'Saving Java and memory settings preserves the integrated client selection.');
  await mount(<OfflineIdentityDialog profile={profile} onClose={()=>{}}/>);const playerInput=document.querySelector('input[maxlength="16"]');const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(playerInput,'EditedPlayer');playerInput.dispatchEvent(new Event('input',{bubbles:true}));await click('Save identity');await waitFor(()=>calls.filter(row=>row.channel==='launch:settings').at(-1)?.input.settings.playerName==='EditedPlayer','Identity did not save');check(calls.filter(row=>row.channel==='launch:settings').at(-1).input.client===true,'Editing the offline player name also preserves the integrated client selection.');
  await mount(<ProfileDetails profile={profile} onBack={()=>{}}/>);await click('Worlds');await waitFor(()=>button('Import folders'),'World import controls missing');await click('Import folders');await waitFor(()=>count('content:import')===1,'Folder import did not run');await click('Import world files');await waitFor(()=>count('content:import')===2,'ZIP import did not run');check(calls.filter(row=>row.channel==='content:import').map(row=>row.input.mode).join(',')==='folders,files','Worlds exposes working folder and ZIP/file import actions.');
  await actions.refresh();await mount(<Profiles onOpen={()=>{}}/>);await waitFor(()=>document.querySelector('[aria-label="Remove profile Snapshot fixture"]'),'Remove profile action missing');before=count('profiles:remove');document.querySelector('[aria-label="Remove profile Snapshot fixture"]').click();await waitFor(()=>button('Keep profile'),'Removal confirmation missing');check(count('profiles:remove')===before&&document.querySelector('dialog').textContent.includes('game files stay where they are'),'The visible remove action opens a confirmation that explains file preservation.');await click('Keep profile');check(count('profiles:remove')===before,'Canceling profile removal sends no deletion request.');document.querySelector('[aria-label="Remove profile Snapshot fixture"]').click();await click('Remove profile');await waitFor(()=>count('profiles:remove')===before+1&&!document.querySelector('dialog'),'Confirmed removal did not finish');check(document.body.textContent.includes('Create a profile to get started.'),'Confirmed removal refreshes the empty profile library.');
  root.unmount();window.fixtureResult={result:'PASS',checks:passed.length,passed};
}
run().catch(error=>{window.fixtureResult={result:'FAIL',error:error.stack??error.message};});
`;
await build({stdin:{contents:renderer,sourcefile:'content-ui-fixture.tsx',resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(fixture,'renderer.js')});
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><html><body><div id="root"></div><script src="renderer.js"></script></body></html>');
await fs.writeFile(path.join(fixture,'main.cjs'),`
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');
app.setPath('userData',path.join(__dirname,'electron-data'));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});await win.loadFile(path.join(__dirname,'index.html'));const deadline=Date.now()+35000;while(Date.now()<deadline){const report=await win.webContents.executeJavaScript('window.fixtureResult');if(report){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(report,null,2));app.exit(report.result==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('UI fixture timed out');}).catch(error=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});
`);
const require=createRequire(import.meta.url),binary=require('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const execution=await new Promise((resolve,reject)=>{const child=spawn(binary,[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output=(output+chunk.toString()).slice(-6000));const timer=setTimeout(()=>{child.kill();reject(new Error('UI fixture process timed out. '+output));},45000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
const report=await fs.readFile(path.join(fixture,'report.json'),'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;return {result:'FAIL',error:'Electron exited before producing a fixture report. Native Electron startup must be permitted by the environment.',exitCode:execution.code,output:execution.output};});report.fixtureDirectory=fixture;report.scope='Real React controls in a hidden isolated Electron window with an in-memory bridge. No Minecraft data read, no game launched.';await fs.writeFile(path.join(verification,'content-ui.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(execution.code!==0||report.result!=='PASS')process.exitCode=1;
