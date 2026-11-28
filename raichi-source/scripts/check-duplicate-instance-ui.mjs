import {build} from 'esbuild';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url),fixture=await fs.mkdtemp(path.resolve('../verification/instance-ui-'));
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProfileCard} from './src/pages/Profiles';
const profile={id:'first',name:'Speedrun Main',version:'1.16.1',loader:'fabric',group:'Minecraft',favorite:false,source:'new',gameDirectory:'C:/Test/game1',client:false,playtime:0};
const cloned={...profile,id:'second',name:'Speedrun Main copy',gameDirectory:'C:/Test/game2'};
const messages=[],passed=[];let opened;
window.raichi={request:async(channel,input)=>{
 messages.push({channel,input});
 if(channel==='profileDuplication:review')return {ok:true,value:{...input,ticket:'test-ticket',version:profile.version,loader:profile.loader,source:profile.gameDirectory,destination:cloned.gameDirectory,files:1,bytes:128,worlds:0}};
 if(channel==='profileDuplication:apply')return {ok:true,value:cloned};
 if(channel==='workspace:get')return {ok:true,value:{profiles:[profile,cloned],preferences:{homeProfileId:profile.id}}};
 return {ok:true};
}};
const check=(value,label)=>{if(!value)throw Error(label);passed.push(label);};
const wait=async(fn)=>{for(let i=0;i<150;i++){const result=fn();if(result)return result;await new Promise(r=>setTimeout(r,30));}throw Error('Timed out waiting for the instance card');};
const button=text=>[...document.querySelectorAll('button')].find(node=>node.textContent.trim()===text);
async function run(){
 const root=createRoot(document.getElementById('root'));
 root.render(<ProfileCard profile={profile} onOpen={()=>{}} onDuplicated={result=>{opened=result;}}/>);
 (await wait(()=>document.querySelector('summary[aria-label="Instance options for Speedrun Main"]'))).click();
 check(document.querySelector('details').open,'Instance actions open from the profile card');
 button('Duplicate instance').click();
 await wait(()=>document.querySelector('dialog[open]'));
 const selected=label=>[...document.querySelectorAll('dialog fieldset label')].find(row=>row.textContent===label).querySelector('input').checked;
 check(selected('Mods')&&!selected('Worlds')&&!selected('Saved servers'),'Safe copy choices are visible with worlds and servers off');
 button('Review copy').click();
 await wait(()=>button('Create copy'));
 check(document.querySelector('dialog').textContent.includes(cloned.gameDirectory),'Review shows the new instance directory');
 check(messages.find(row=>row.channel==='profileDuplication:review').input.groups.includes('options'),'Review sends selected control files');
 button('Create copy').click();await wait(()=>opened);
 check(opened.id===cloned.id&&messages.filter(row=>row.channel==='profileDuplication:apply').length===1,'A confirmed review creates and opens the separate instance');
 root.unmount();return {status:'PASS',passed};
}
run().then(result=>window.fixtureResult=result,error=>window.fixtureResult={status:'FAIL',error:error.stack,passed});`;
await build({stdin:{contents:renderer,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',jsx:'automatic',outfile:path.join(fixture,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><div id="root"></div><script src="renderer.js"></script>');
await fs.writeFile(path.join(fixture,'main.cjs'),`const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');app.setPath('userData',path.join(__dirname,'browser'));app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,webPreferences:{offscreen:true,sandbox:true,backgroundThrottling:false}});await win.loadFile(path.join(__dirname,'index.html'));for(let i=0;i<250;i++){const result=await win.webContents.executeJavaScript('window.fixtureResult');if(result){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(result));app.exit(result.status==='PASS'?0:1);return;}await new Promise(r=>setTimeout(r,50));}app.exit(2);}).catch(()=>app.exit(3));`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
let startupOutput='';
const code=await new Promise((resolve,reject)=>{const child=spawn(require('electron'),[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{startupOutput=(startupOutput+chunk).slice(-3000);});const timer=setTimeout(()=>{child.kill();reject(Error('Instance UI check timed out'));},20000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('close',code=>{clearTimeout(timer);resolve(code);});});
const report=JSON.parse(await fs.readFile(path.join(fixture,'report.json'),'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;throw Error(`Electron exited before the instance UI check (code ${code}). ${startupOutput}`);}));
await fs.writeFile(path.resolve('../verification/duplicate-instance-ui.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(code!==0||report.status!=='PASS')process.exitCode=1;
