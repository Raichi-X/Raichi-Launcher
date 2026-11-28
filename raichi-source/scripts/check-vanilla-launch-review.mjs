import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';

// Small, local fixtures exercise the real launch gate and migration transaction.
// They never use the player's Minecraft directory or contact a content provider.
const verification=path.resolve('../verification');
await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'vanilla-launch-review-'));
const compiled=path.join(fixture,'classes');
await build({entryPoints:['electron/repository.ts','electron/content/installations.ts','src/shared/mod-review.ts'],bundle:true,platform:'node',format:'cjs',outdir:compiled,outbase:'.',outExtension:{'.js':'.cjs'},logLevel:'silent'});
const require=createRequire(import.meta.url);
const {Repository}=require(path.join(compiled,'electron/repository.cjs'));
const {Installations}=require(path.join(compiled,'electron/content/installations.cjs'));
const {needsSharedModReview,shouldReviewLaunchMods,sharedModTargetStorageKey,sharedModTarget}=require(path.join(compiled,'src/shared/mod-review.cjs'));
const savedTargets=new Map();
globalThis.window={localStorage:{getItem:key=>savedTargets.get(key)??null,setItem:(key,value)=>savedTargets.set(key,value)}};
const passed=[];
const check=(condition,message)=>{assert.ok(condition,message);passed.push(message);};
const repositories=[],services=[];
let onlineCalls=0;
const offlineProvider={hashes:async hashes=>{if(hashes.length)onlineCalls++;return {};},fetcher:async()=>{throw Error('This fixture must not download files.');}};

async function setup(label,loader='vanilla',busy=()=>false,ownedBusy=busy){
  const root=path.join(fixture,label);
  const repository=new Repository(path.join(root,'data'),path.join(root,'local'),path.join(root,'roaming'),()=>{});
  repositories.push(repository);await repository.initialize();
  const profile=await repository.create({name:label,version:'1.21.11',loader,shared:true,playerName:'FixturePlayer'});
  await repository.updateProfile(profile.id,{launch:{...profile.launch,loaderVersion:'0.18.4'}});
  const service=new Installations(repository,offlineProvider,()=>{},busy,ownedBusy);services.push(service);
  return {root,repository,profile:repository.profile(profile.id),service,mods:repository.contentFolder(profile.id,'mods')};
}
async function absent(file){return await fs.lstat(file).then(()=>false,error=>{if(error.code==='ENOENT')return true;throw error;});}

async function verifyContinuationUi(){
  const ui=path.join(fixture,'ui');await fs.mkdir(ui);
  const renderer=String.raw`
import React,{StrictMode} from 'react';import {createRoot} from 'react-dom/client';import {VersionSwitchDialog} from './src/components/VersionSwitchDialog';
const root=createRoot(document.querySelector('#root')),passed=[];
const profile={id:'ui-profile',name:'Fixture',version:'1.21.11',loader:'fabric',gameDirectory:'C:\\isolated-fixture',launch:{playerName:'FixturePlayer'}};
let mode='empty',continueCount=0,closeCount=0,applyCount=0,applyFails=false,launchFails=false,resolveApply;
const pause=()=>new Promise(resolve=>setTimeout(resolve,30));
const plan=()=>({id:'fixture-plan',profileId:profile.id,profileName:profile.name,fromVersion:profile.version,toVersion:profile.version,loader:profile.loader,compatible:[],unavailable:[],unrecognized:mode==='empty'?[]:['fixture.jar'],totalBytes:0,expires:new Date(Date.now()+300000).toISOString()});
window.raichi={request:async(channel,input)=>{
  if(channel==='content:versionPlan')return mode==='review-error'?{ok:false,error:{message:'Fixture catalog unavailable'}}:{ok:true,value:plan()};
  if(channel==='content:list')return{ok:false,error:{message:'Fixture pack artwork unavailable'}};
  if(channel==='content:versionApply'){applyCount++;if(mode==='delayed')await new Promise(resolve=>resolveApply=resolve);return applyFails?{ok:false,error:{message:'Fixture apply failed'}}:{ok:true,value:{updated:0,disabled:1,unrecognized:['fixture.jar']}};}
  if(channel==='workspace:get')return{ok:true,value:{profiles:[profile],preferences:{homeProfileId:profile.id}}};
  return{ok:false,error:{message:'Unexpected fixture request '+channel}};
}};
function check(value,label){if(!value)throw Error(label);passed.push(label);}
async function wait(test,label){for(let count=0;count<160;count++){if(test())return;await pause();}throw Error(label);}
const button=label=>Array.from(document.querySelectorAll('button')).find(row=>row.textContent.trim()===label);
async function mount(nextMode){root.render(null);await pause();mode=nextMode;continueCount=0;closeCount=0;applyCount=0;applyFails=false;launchFails=false;resolveApply=undefined;
  root.render(<StrictMode><VersionSwitchDialog profile={profile} preflight onClose={()=>{closeCount++;root.render(null);}} onContinue={async()=>{continueCount++;if(launchFails)throw Error('Fixture launch failed');root.render(null);}}/></StrictMode>);await pause();
}
async function run(){
  await mount('empty');await wait(()=>continueCount===1&&!document.querySelector('dialog'),'Empty plan did not start');await pause();
  check(continueCount===1&&closeCount===0&&applyCount===0,'An empty review auto-launches once under React StrictMode despite failed pack artwork requests.');
  await mount('delayed');await wait(()=>button('Apply compatible mods & play')&&!button('Apply compatible mods & play').disabled,'Apply not ready');
  const apply=button('Apply compatible mods & play');apply.click();apply.click();await wait(()=>!!resolveApply,'Delayed apply missing');
  check(applyCount===1&&continueCount===0,'Rapid duplicate Apply clicks produce exactly one migration request.');
  resolveApply();await wait(()=>continueCount===1&&!document.querySelector('dialog'),'Applied plan did not start');
  check(applyCount===1&&continueCount===1&&closeCount===0,'Successful Apply launches once without firing Cancel/close afterward.');
  await mount('apply-error');await wait(()=>button('Apply compatible mods & play')&&!button('Apply compatible mods & play').disabled,'Apply error case not ready');
  applyFails=true;button('Apply compatible mods & play').click();await wait(()=>document.querySelector('[role=alert]')?.textContent.includes('Fixture apply failed'),'Apply error was not shown');
  check(continueCount===0&&!!button('Apply compatible mods & play'),'An apply failure remains visible and retains its review for retry.');
  applyFails=false;button('Apply compatible mods & play').click();await wait(()=>continueCount===1&&!document.querySelector('dialog'),'Apply retry did not start');
  check(applyCount===2&&continueCount===1,'Retrying a failed apply starts the game after one successful transaction.');
  await mount('launch-error');await wait(()=>button('Apply compatible mods & play')&&!button('Apply compatible mods & play').disabled,'Launch error case not ready');
  launchFails=true;button('Apply compatible mods & play').click();await wait(()=>document.querySelector('[role=alert]')?.textContent.includes('Fixture launch failed'),'Launch error was not shown');
  check(applyCount===1&&continueCount===1&&!!button('Launch without mod review'),'A launch failure after successful apply preserves the error and offers a fresh launch instead of reusing the consumed plan.');
  launchFails=false;button('Launch without mod review').click();await wait(()=>continueCount===2&&!document.querySelector('dialog'),'Launch-only retry did not start');
  check(applyCount===1,'Retrying the launch does not apply the already-consumed migration again.');
  await mount('review-error');await wait(()=>document.querySelector('[role=alert]')?.textContent.includes('Fixture catalog unavailable'),'Review error was not shown');
  button('Launch without mod review').click();await wait(()=>continueCount===1&&!document.querySelector('dialog'),'Review fallback did not start');
  check(applyCount===0&&continueCount===1,'A failed optional compatibility lookup keeps the direct-launch fallback usable.');
  root.unmount();window.fixtureResult={status:'PASS',checks:passed.length,observations:passed};
}
run().catch(error=>window.fixtureResult={status:'FAIL',checks:passed.length,observations:passed,error:error.stack});
`;
  await build({stdin:{contents:renderer,resolveDir:process.cwd(),sourcefile:'vanilla-review-ui.tsx',loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(ui,'renderer.js'),logLevel:'silent'});
  await fs.writeFile(path.join(ui,'index.html'),'<!doctype html><html><body><div id="root"></div><script src="renderer.js"></script></body></html>');
  await fs.writeFile(path.join(ui,'entry.cjs'),String.raw`const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');app.setPath('userData',path.join(__dirname,'data'));app.disableHardwareAcceleration();app.whenReady().then(async()=>{const window=new BrowserWindow({show:false,width:1100,height:780,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});await window.loadFile(path.join(__dirname,'index.html'));const deadline=Date.now()+30000;while(Date.now()<deadline){const report=await window.webContents.executeJavaScript('window.fixtureResult');if(report){await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify(report));app.exit(report.status==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,35));}throw Error('Continuation UI timed out');}).catch(async error=>{await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify({status:'FAIL',error:error.stack}));app.exit(1);});`);
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const execution=await new Promise((resolve,reject)=>{
    const child=spawn(require('electron'),[path.join(ui,'entry.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',bytes=>{output=(output+bytes).slice(-2000);});
    const timer=setTimeout(()=>{child.kill();reject(Error('Continuation UI process timed out: '+output));},40000);
    child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});
  });
  const report=await fs.readFile(path.join(ui,'report.json'),'utf8').then(JSON.parse).catch(()=>({status:'FAIL',...execution}));
  assert.equal(report.status,'PASS',JSON.stringify(report));assert.equal(execution.code,0,execution.output);
  return report.observations;
}

try{
  const empty=await setup('empty-vanilla');
  const vanilla=empty.profile;
  const fabric={...vanilla,id:'fabric-profile',loader:'fabric',lastPlayed:'2026-11-05T01:00:00.000Z'};
  savedTargets.set(sharedModTargetStorageKey(vanilla),sharedModTarget(fabric));
  check(!needsSharedModReview(vanilla,[fabric,vanilla]),'Vanilla ignores a previous Fabric target in the same Minecraft folder.');
  for(const [label,checkResult] of [
    ['active Fabric JARs',{hasAnyMods:true,hasActiveMods:true,hasActiveContent:true,vanillaMods:true}],
    ['disabled JARs',{hasAnyMods:true,hasActiveMods:false,hasActiveContent:false,vanillaMods:false}],
    ['resource packs and shaders only',{hasAnyMods:false,hasActiveMods:false,hasActiveContent:true,vanillaMods:false}],
    ['an empty content folder',{hasAnyMods:false,hasActiveMods:false,hasActiveContent:false,vanillaMods:false}]
  ])check(!shouldReviewLaunchMods(vanilla,checkResult,[fabric,vanilla]),`Vanilla launches directly with ${label}.`);

  const modded={...fabric,id:'modded-current',lastPlayed:undefined};
  savedTargets.set(sharedModTargetStorageKey(modded),'1.20.1|fabric');
  check(!shouldReviewLaunchMods(modded,{hasAnyMods:false},[modded]),'A modded profile with no mod files skips historical compatibility review.');
  check(shouldReviewLaunchMods(modded,{hasAnyMods:true},[modded]),'A changed modded target with disabled saved mods still reviews restoration.');
  savedTargets.set(sharedModTargetStorageKey(modded),sharedModTarget(modded));
  check(!shouldReviewLaunchMods(modded,{hasAnyMods:true},[modded]),'The unchanged modded target does not repeat a completed review.');
  check(shouldReviewLaunchMods({...modded,version:'1.20.1'},{hasAnyMods:true},[modded]),'Changing the Minecraft version still reviews existing mods.');
  check(shouldReviewLaunchMods({...modded,loader:'quilt'},{hasAnyMods:true},[modded]),'Changing the mod loader still reviews existing mods.');
  savedTargets.clear();
  check(shouldReviewLaunchMods({...modded,version:'1.20.1'},{hasAnyMods:true},[fabric]),'Last-played workspace history remains a fallback when no target is saved.');

  let ownsFileLease=false,gameRunning=false;
  const leased=await setup('owned-change-lease','vanilla',()=>ownsFileLease||gameRunning,()=>gameRunning);
  await fs.mkdir(leased.mods,{recursive:true});
  await fs.writeFile(path.join(leased.mods,'fabric-fixture.jar'),'original mod bytes');
  const leasedPlan=await leased.service.planVersionSwitch({profileId:leased.profile.id,version:leased.profile.version});
  ownsFileLease=true;
  const applied=await leased.service.applyVersionSwitch({planId:leasedPlan.id,profileId:leased.profile.id,strategy:'update'});
  ownsFileLease=false;
  check(applied.disabled===1&&await absent(path.join(leased.mods,'fabric-fixture.jar'))&&await fs.readFile(path.join(leased.mods,'fabric-fixture.jar.disabled'),'utf8')==='original mod bytes','Apply succeeds while holding its own content lease and preserves the disabled JAR bytes.');
  check(leased.repository.profile(leased.profile.id).launch.loaderVersion==='0.18.4','A same-version content change keeps the saved loader selection.');

  await fs.writeFile(path.join(leased.mods,'another-fixture.jar'),'untouched while running');
  const guardedPlan=await leased.service.planVersionSwitch({profileId:leased.profile.id,version:leased.profile.version});
  ownsFileLease=true;gameRunning=true;
  await assert.rejects(()=>leased.service.applyVersionSwitch({planId:guardedPlan.id,profileId:leased.profile.id,strategy:'update'}),/Close Minecraft/);
  check(await fs.readFile(path.join(leased.mods,'another-fixture.jar'),'utf8')==='untouched while running','A real game lock still blocks apply and leaves every mod unchanged.');
  ownsFileLease=false;gameRunning=false;

  const noOp=await setup('no-op-fabric','fabric');
  const noOpPlan=await noOp.service.planVersionSwitch({profileId:noOp.profile.id,version:noOp.profile.version});
  const beforeRevision=noOp.repository.snapshot().revision;
  const noOpResult=await noOp.service.applyVersionSwitch({planId:noOpPlan.id,profileId:noOp.profile.id,strategy:'update'});
  check(noOpResult.updated===0&&noOpResult.disabled===0&&await absent(path.join(noOp.repository.directory,'migration-staging'))&&await absent(path.join(noOp.repository.directory,'backups')),'An empty same-target review completes without creating staging or backup folders.');
  check(noOp.repository.profile(noOp.profile.id).launch.loaderVersion==='0.18.4'&&noOp.repository.snapshot().revision===beforeRevision,'A no-op review keeps both the loader selection and workspace revision unchanged.');

  const stale=await setup('stale-review');
  const stalePlan=await stale.service.planVersionSwitch({profileId:stale.profile.id,version:stale.profile.version});
  await fs.mkdir(stale.mods,{recursive:true});await fs.writeFile(path.join(stale.mods,'new-after-review.jar'),'new contents');
  await assert.rejects(()=>stale.service.applyVersionSwitch({planId:stalePlan.id,profileId:stale.profile.id,strategy:'update'}),/mods changed after review/i);
  check(await fs.readFile(path.join(stale.mods,'new-after-review.jar'),'utf8')==='new contents','An out-of-date review still rejects files added after inspection.');
  check(onlineCalls===0,'Vanilla planning and empty-folder reviews complete without any online provider request.');
  if(process.argv.includes('--ui'))passed.push(...await verifyContinuationUi());
  console.log(JSON.stringify({status:'PASS',checks:passed.length,observations:passed,ui:process.argv.includes('--ui')?'PASS':'Run with --ui to exercise actual React continuation in isolated Electron.'},null,2));
}finally{
  for(const service of services)service.close();
  for(const repository of repositories)repository.close();
  delete globalThis.window;
  if(path.dirname(fixture)!==verification||!path.basename(fixture).startsWith('vanilla-launch-review-'))throw Error('Unexpected fixture cleanup path.');
  await fs.rm(fixture,{recursive:true,force:true});
}
