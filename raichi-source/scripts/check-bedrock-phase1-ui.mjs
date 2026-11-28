import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'bedrock-phase1-ui-'));
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Bedrock} from './src/pages/Bedrock';
import {actions} from './src/state/workspace';

const workspace={profiles:[],preferences:{homeScene:'meadow',reducedMotion:true,animations:false},revision:0,runtime:{version:'fixture',home:'fixture',legacyDetected:false}};
let status={installed:true,version:'fixture',message:'Installed; license unverified',checked:'fixture-1',roots:[],previousTarget:'Android',savedServers:0,legacySettingsPresent:true,queryFailed:false,licenseState:'unverified',installationState:'installed'};
const calls=[],passed=[];
let helpFails=false,launchFails=false,releaseLaunch;
const ok=value=>({ok:true,value});
const failure=message=>({ok:false,error:{code:'FIXTURE',message}});
window.raichi={onWorkspaceChanged:()=>()=>{},onLaunchChanged:()=>()=>{},request:async(channel,input)=>{
  calls.push({channel,input});
  switch(channel){
    case 'workspace:get':return ok(workspace);
    case 'bedrock:status':return ok(structuredClone(status));
    case 'bedrock:servers':return ok({revision:0,rows:[]});
    case 'bedrock:launch':
      if(launchFails)return failure('Fixture game failed to start.');
      await new Promise(resolve=>{releaseLaunch=resolve;});
      return ok({runtime:'windows',status:'requested',message:'Opening Minecraft for Windows.'});
    case 'bedrock:help':return helpFails?failure('Fixture help page failed to open.'):ok(undefined);
    case 'bedrock:store':
    case 'bedrock:updates':return ok(undefined);
    default:throw new Error('Unexpected request '+channel);
  }
}};
const check=(condition,message)=>{if(!condition)throw new Error(message);passed.push(message);};
const root=createRoot(document.getElementById('root'));
const waitFor=async(predicate,message)=>{
  const deadline=Date.now()+4500;
  while(Date.now()<deadline){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20));}
  throw new Error(message+'; page='+document.body.textContent);
};
const button=text=>[...document.querySelectorAll('button')].find(row=>row.textContent.trim()===text);
const click=async text=>{
  await waitFor(()=>button(text)&&!button(text).disabled,'Missing enabled '+text);
  button(text).click();
  await new Promise(resolve=>setTimeout(resolve,25));
};
const count=channel=>calls.filter(row=>row.channel===channel).length;
const dialog=()=>document.querySelector('dialog[open]');
const capture=async name=>{window.fixtureCapture=name;await waitFor(()=>!window.fixtureCapture,'Screenshot was not captured');};
const render=tab=>root.render(<Bedrock activeTab={tab} onTabChange={render} onSwitchEdition={()=>{}}/>);

async function run(){
  await actions.refresh();
  render('Home');
  await waitFor(()=>button('Play Bedrock')&&!button('Play Bedrock').disabled,'Windows play did not become ready');
  check(document.querySelectorAll('.bedrock-home-hero .hero-actions button').length===2&&
    !/Pocket Edition|Android|emulator/i.test(document.body.textContent),
    'Bedrock Home has one native Play action beside Open worlds and no Android setup.');
  await capture('bedrock-windows-home.png');
  const play=button('Play Bedrock');
  play.click();
  play.click();
  await waitFor(()=>play.disabled&&!!releaseLaunch,'Native launch was not guarded while starting');
  check(count('bedrock:launch')===1&&calls.find(row=>row.channel==='bedrock:launch').input.mode==='local'&&count('bedrock:store')===0,
    'A double click requests the installed Windows game once without opening another launcher or the Store.');
  releaseLaunch();
  await waitFor(()=>!play.disabled,'Play did not recover after the request was accepted');
  launchFails=true;
  await click('Play Bedrock');
  await waitFor(()=>!play.disabled,'Play did not recover after Windows returned an error');
  check(count('bedrock:launch')===2&&count('bedrock:store')===0,'A rejected Windows activation leaves Play usable without redirecting.');

  await click('Sign-in & license help');
  await waitFor(()=>dialog()?.getAttribute('aria-label')==='Windows sign-in & license','License help did not open');
  check(/Unlock full game/.test(dialog().textContent)&&count('bedrock:help')===0,'Windows licensing and offline instructions open inside Raichi.');
  await capture('bedrock-license-help.png');
  helpFails=true;
  await click('Official trial help');
  await waitFor(()=>dialog()?.querySelector('[role="alert"]'),'Help failure did not become visible');
  helpFails=false;
  await click('Offline setup guide');
  check(calls.filter(row=>row.channel==='bedrock:help').map(row=>row.input).join(',')==='trial,offline'&&
    !dialog().querySelector('[role="alert"]'),'Explicit help actions open fixed Windows resources and clear an earlier error.');
  dialog().dispatchEvent(new Event('cancel',{cancelable:true}));
  await waitFor(()=>!dialog(),'Escape did not dismiss the license dialog');
  await click('Open worlds');
  await waitFor(()=>document.querySelector('h1')?.textContent==='Worlds','Worlds shortcut did not navigate');
  render('Settings');
  await waitFor(()=>document.querySelector('h1')?.textContent==='Settings','Settings did not render');
  check(!/Previous launch target|Android/i.test(document.body.textContent),'Saved legacy setup does not expose a retired Android setting.');
  render('Home');
  await waitFor(()=>button('Play Bedrock'),'Home did not return to native play');

  status={...status,installed:false,queryFailed:true,installationState:'unverified',message:'Fixture discovery failed',checked:'fixture-2'};
  await click('Refresh');
  await click('Check installation');
  check(count('bedrock:store')===0&&count('bedrock:launch')===2,'An uncertain installation displays a retry without opening the Store.');
  status={...status,queryFailed:false,installationState:'not-detected',checked:'fixture-3'};
  await click('Retry');
  await click('Get Minecraft for Windows');
  check(count('bedrock:store')===1&&count('bedrock:launch')===2,'The Store opens on request when Windows confirms the game is absent.');
  status={...status,installed:true,queryFailed:true,installationState:'installed',message:'Previously detected game remains available',checked:'fixture-4'};
  launchFails=false;
  releaseLaunch=undefined;
  await click('Refresh');
  await click('Play Bedrock');
  check(count('bedrock:launch')===3,'A previously detected app stays launchable after a temporary discovery error.');
  await waitFor(()=>releaseLaunch,'Cached installation did not invoke Windows play');
  releaseLaunch();
  await waitFor(()=>!button('Play Bedrock').disabled,'Cached installation action did not resolve');
  root.unmount();
  window.fixtureResult={result:'PASS',checks:passed.length,passed};
}
run().catch(error=>{window.fixtureResult={result:'FAIL',error:error.stack??error.message};});
`;
await build({stdin:{contents:renderer,sourcefile:'bedrock-launch-ui-fixture.tsx',resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(fixture,'renderer.js'),plugins:[{name:'no-preview-fixture',setup(build){
  build.onResolve({filter:/\/components\/PlayerPreview$/},()=>({path:'player',namespace:'fixture'}));
  build.onResolve({filter:/\/components\/WorldScene$/},()=>({path:'scene',namespace:'fixture'}));
  build.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='player'?'export function PlayerPreview(){return null;}':"export const worldPresets=[{id:'meadow'}];export function WorldScene(){return null;}",loader:'js'}));
}}]});
const css=(await Promise.all(['tokens','app','phase1','r29-visual-refresh','r29-premium-system','r29-clarity-polish','bedrock-workspace','incident-layout-fixes','edition-refinement','v65-refinement'].map(name=>fs.readFile(`src/styles/${name}.css`,'utf8')))).join('\n').replaceAll('url(/fonts/','url(fonts/').replaceAll('url(/landscape.svg)','url(landscape.svg)');
await fs.writeFile(path.join(fixture,'baseline.css'),css);await fs.cp('public/fonts',path.join(fixture,'fonts'),{recursive:true});await fs.copyFile('public/landscape.svg',path.join(fixture,'landscape.svg'));
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><html><head><link rel="stylesheet" href="baseline.css"><link rel="stylesheet" href="renderer.css"></head><body><div id="root"></div><script src="renderer.js"></script></body></html>');
await fs.writeFile(path.join(fixture,'main.cjs'),`
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');app.setPath('userData',path.join(__dirname,'electron-data'));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,width:1282,height:900,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});await win.loadFile(path.join(__dirname,'index.html'));const deadline=Date.now()+35000;while(Date.now()<deadline){const capture=await win.webContents.executeJavaScript('window.fixtureCapture');if(capture){win.webContents.invalidate();await win.webContents.capturePage();await new Promise(resolve=>setTimeout(resolve,400));fs.writeFileSync(path.join(__dirname,capture),(await win.webContents.capturePage()).toPNG());await win.webContents.executeJavaScript('window.fixtureCapture=undefined');}const result=await win.webContents.executeJavaScript('window.fixtureResult');if(result){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(result,null,2));app.exit(result.result==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('UI fixture timed out');}).catch(error=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});
`);
const require=createRequire(import.meta.url),binary=require('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const execution=await new Promise((resolve,reject)=>{const child=spawn(binary,[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output=(output+chunk.toString()).slice(-6000));const timer=setTimeout(()=>{child.kill();reject(new Error('UI fixture process timed out. '+output));},45000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
const report=await fs.readFile(path.join(fixture,'report.json'),'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;return{result:'FAIL',error:'Electron exited before producing its report.',exitCode:execution.code,output:execution.output};});
report.fixtureDirectory=fixture;report.scope='Actual React Windows Bedrock Home and license dialog in an isolated Electron window with an in-memory bridge; 3D previews are substituted. No accounts, games, external pages or purchases were opened.';
report.screenshots=['bedrock-windows-home.png','bedrock-license-help.png'].map(name=>path.join(fixture,name));
await fs.writeFile(path.join(verification,'bedrock-phase1-ui.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(execution.code!==0||report.result!=='PASS')process.exitCode=1;
