import {build}from'esbuild';import{promises as fs}from'node:fs';import path from'node:path';import{spawn}from'node:child_process';import{createRequire}from'node:module';
const fixture=await fs.mkdtemp(path.resolve('../verification/client-preset-ui-')),require=createRequire(import.meta.url);
const renderer=String.raw`
import React from'react';import{createRoot}from'react-dom/client';import{CreateProfile}from'./src/pages/ProfileCreation';import{actions}from'./src/state/workspace';import{clientBuildFor}from'./src/shared/client-builds';
const root=createRoot(document.getElementById('root')),calls=[],passed=[],pause=ms=>new Promise(r=>setTimeout(r,ms??30));let created,failClient=false,counter=0;
const existing={id:'existing',name:'Existing',launch:{playerName:'FixturePlayer'}},profiles=[existing],preferences={homeProfileId:'existing',linkedDirectory:'C:/OwnedFixture',animations:false},disabledClients=new Set();
const versions=['1.21.11','1.21.10','1.12.2'].map(id=>({id,type:'release',released:'2025-12-09'}));
window.raichi={request:async(channel,input)=>{
  calls.push({channel,input});
  let value;
  if(channel==='workspace:get')value={profiles:profiles.map(p=>({...p,client:!!clientBuildFor(p)&&!disabledClients.has(p.id)})),revision:counter,preferences};
  else if(channel==='preferences:set')value=Object.assign(preferences,input);
  else if(channel==='catalog:versions')value={latest:{release:'1.21.11',snapshot:'26.4-snapshot-6'},cached:false,versions};
  else if(channel==='versions:checkSupport')value={loaderStatus:'available',loaderMessage:'Available',gameFilesMessage:'Not installed',clientMessage:'Exact bundled client only',javaMajor:21};
  else if(channel==='profiles:create'){value={...input,id:'new-'+(++counter),client:false,launch:{playerName:input.playerName},gameDirectory:'C:/OwnedFixture'};profiles.push(value);}
  else if(channel==='launch:client'){
    if(failClient)return{ok:false,error:{message:'Controlled client preference failure'}};
    if(input.enabled)disabledClients.delete(input.profileId);else disabledClients.add(input.profileId);
    value={...profiles.find(p=>p.id===input.profileId),client:input.enabled};
  }
  return{ok:true,value};
}};
const check=(v,m)=>{if(!v)throw Error(m);passed.push(m)},button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text),wait=async(fn,m)=>{const end=Date.now()+8000;while(Date.now()<end){if(fn())return;await pause()}throw Error(m)},click=async text=>{const b=button(text);if(!b||b.disabled)throw Error('Unavailable '+text);b.click();await pause()};
const clientSwitch=()=>document.querySelector('[aria-label="Include Raichi in-game client"]');
const currentLoader=()=>document.querySelector('.loader-picker [aria-pressed="true"] strong')?.textContent;
async function mount(preset=true){
  created=undefined;calls.length=0;root.render(null);await pause();
  root.render(<CreateProfile {...(preset?{initialVersion:'1.21.11',initialLoader:'fabric',includeClient:true}:{})} onClose={()=>{}} onCreated={p=>created=p}/>);
  await wait(()=>document.querySelector('input[maxlength="80"]'),'Name missing');
  if(!preset){
    const name=document.querySelector('input[maxlength="80"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(name,'Ordinary profile');
    name.dispatchEvent(new Event('input',{bubbles:true}));
  }
  await pause();
}
const versionButton=id=>[...document.querySelectorAll('.version-picker button')].find(b=>b.querySelector('strong')?.textContent.trim()===id);
async function chooseVersion(id){await wait(()=>versionButton(id),'Version missing: '+id);versionButton(id).click();await pause();await click('Continue');}
async function create(){await click('Create offline profile');await wait(()=>created,'Creation missing');}
async function run(){
  await actions.refresh();
  await mount();
  check(document.querySelector('input[maxlength="80"]').value==='Raichi Client','The preset starts with a clear client profile name');
  check(document.querySelector('input[maxlength="16"]').value==='FixturePlayer','The preset retains the existing player identity');
  await click('Continue');await chooseVersion('1.21.11');
  check(currentLoader()==='Fabric'&&clientSwitch().getAttribute('aria-checked')==='true','The compatible preset includes the client');
  await create();
  check(created.client===true&&!calls.some(c=>c.channel==='launch:client'),'The preset uses the automatic launch default without saving an explicit preference');

  await mount(false);await click('Continue');await chooseVersion('1.21.11');
  check(currentLoader()==='Fabric'&&clientSwitch().getAttribute('aria-checked')==='true','Ordinary creation automatically selects the verified loader');
  await click('Back');await chooseVersion('1.12.2');
  check(currentLoader()==='Vanilla'&&!clientSwitch(),'An unverified release defaults to Vanilla');
  await click('Back');await chooseVersion('1.21.10');
  check(currentLoader()==='Fabric'&&clientSwitch().getAttribute('aria-checked')==='true','Returning to a supported release restores the automatic setup');
  await create();
  check(created.version==='1.21.10'&&created.loader==='fabric'&&created.client&&!calls.some(c=>c.channel==='launch:client'),'The ordinary profile uses the refreshed automatic client state');

  await mount(false);await click('Continue');await chooseVersion('1.21.11');await click('Vanilla');
  check(currentLoader()==='Vanilla'&&!clientSwitch(),'Explicit Vanilla remains available on a version supported by the client');
  await click('Back');await chooseVersion('1.21.10');
  check(currentLoader()==='Vanilla'&&!clientSwitch(),'The wizard preserves explicit Vanilla across version changes');
  await click('Use verified loader');
  check(versionButton('1.21.10')===undefined&&currentLoader()==='Fabric','The verified loader shortcut returns to the supported loader');
  await create();
  check(created.version==='1.21.10'&&created.loader==='fabric','The verified loader shortcut keeps the selected Minecraft version');

  await mount();await click('Continue');await chooseVersion('1.21.11');clientSwitch().click();await pause();
  await click('Back');await chooseVersion('1.21.10');
  check(clientSwitch().getAttribute('aria-checked')==='false','An explicit opt-out is retained when the Minecraft version changes');
  await create();
  check(created.client===false&&calls.some(c=>c.channel==='launch:client'&&c.input.enabled===false),'An explicit opt-out is saved for the created profile');

  await mount(false);await click('Continue');await chooseVersion('1.12.2');await create();
  check(created.loader==='vanilla'&&created.client===false&&!calls.some(c=>c.channel==='launch:client'),'An unsupported release remains playable without a client preference');

  failClient=true;
  await mount();await click('Continue');await chooseVersion('1.21.11');clientSwitch().click();await pause();await create();
  check(calls.filter(c=>c.channel==='profiles:create').length===1&&created.client===true,'A preference failure preserves one profile and reflects the effective default');
  root.unmount();
  window.fixtureResult={status:'PASS',checks:passed.length,passed};
}
run().catch(e=>window.fixtureResult={status:'FAIL',passed,error:e.stack});`;
await build({stdin:{contents:renderer,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',jsx:'automatic',outfile:path.join(fixture,'renderer.js'),logLevel:'silent'});await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><div id="root"></div><script src="renderer.js"></script>');
await fs.writeFile(path.join(fixture,'main.cjs'),`const{app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');app.setPath('userData',path.join(__dirname,'browser'));app.whenReady().then(async()=>{const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false}});await w.loadFile(path.join(__dirname,'index.html'));const end=Date.now()+50000;while(Date.now()<end){const r=await w.webContents.executeJavaScript('window.fixtureResult');if(r){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(r,null,2));app.exit(r.status==='PASS'?0:1);return}await new Promise(r=>setTimeout(r,30))}throw Error('Preset fixture timed out')}).catch(e=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({status:'FAIL',error:e.stack}));app.exit(1)});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const code=await new Promise((resolve,reject)=>{const child=spawn(require('electron'),[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:'ignore'});const timer=setTimeout(()=>{child.kill();reject(Error('Preset test timed out'))},60000);child.once('error',reject);child.once('close',c=>{clearTimeout(timer);resolve(c)})});const report=JSON.parse(await fs.readFile(path.join(fixture,'report.json'),'utf8'));report.fixture=fixture;report.scope='Actual React profile wizard with controlled typed backend replies. Tests preset/optout/incompatibleversion/enablefailure; actual game deployment remains a separate native/launch proof.';await fs.writeFile(path.resolve('../verification/client-preset-ui.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(code!==0||report.status!=='PASS')process.exitCode=1;
