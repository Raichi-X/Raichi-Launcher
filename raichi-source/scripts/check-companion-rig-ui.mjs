import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const root=path.resolve(process.env.RAICHI_VERIFY_ROOT??'../verification');
const fixture=await fs.mkdtemp(path.join(root,'companion-rig-ui-'));
const source=String.raw`
import React,{useState} from 'react';import{createRoot}from'react-dom/client';
import{PlayerPreview,loadPlayerLibrary}from'./src/components/PlayerPreview';import{actions}from'./src/state/workspace';
window.raichi={request:async channel=>({ok:true,value:channel==='workspace:get'?{profiles:[],preferences:{animations:true,homeLife:false},runtime:{home:'Disposable rig'} }:undefined})};
Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true});
Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});
let viewer;const passed=[];const wait=async(test,label)=>{for(let i=0;i<220;i++){if(test())return;await new Promise(r=>setTimeout(r,35));}throw Error(label);};
const check=(value,label)=>{if(!value)throw Error(label);passed.push(label);};
async function capture(name){window.fixtureCapture=name;await wait(()=>!window.fixtureCapture,'Screenshot capture failed');}
function Host(){const[mini,setMini]=useState(false),[reduce,setReduce]=useState(false);return <main><h1>Raichi character</h1><div className={'model '+(mini?'compact':'normal')}><PlayerPreview variant="companion" miniModel={mini} interactionDisabled={mini} animation="idle" rotating={false} layers motionReduced={reduce}/></div><p>{mini?'Mini character':'Regular character'}</p><button id="toggle" onClick={()=>setMini(v=>!v)}>Toggle form</button><button id="reduce" onClick={()=>setReduce(v=>!v)}>Reduce motion</button></main>;}
async function run(){await actions.refresh();const library=await loadPlayerLibrary();window.skinview3d={...library,SkinViewer:class extends library.SkinViewer{constructor(options){super(options);viewer=this;}}};createRoot(document.querySelector('#root')).render(<Host/>);
 await wait(()=>viewer?.playerObject?.skin?.map&&!document.querySelector('.player-loading'),'Real skin did not load');window.dispatchEvent(new Event('focus'));const skin=viewer.playerObject.skin,map=skin.map.uuid;
 check(!!viewer.renderer.getContext()&&skin.head.scale.x===1&&skin.leftLeg.scale.y===1,'Regular form uses real WebGL and the original Minecraft proportions.');await capture('regular.png');
 document.querySelector('#toggle').click();await wait(()=>skin.head.scale.x>1.275&&skin.leftLeg.scale.y<.665,'The actual rendered model did not compact');
 check(skin.body.scale.x>1.13&&skin.rightLeg.scale.y<.67&&skin.map.uuid===map,'Mini form is wider and shorter, with a bigger head and the identical skin texture.');
 check(Math.abs(skin.body.position.y+4.68)<.05&&Math.abs(skin.leftLeg.position.y+9.36)<.05,'The real model joints stay connected after compaction.');await capture('mini.png');
 document.querySelector('#toggle').click();await wait(()=>skin.head.scale.x===1&&skin.leftLeg.scale.y===1,'Restoring regular form failed');
 check(skin.map.uuid===map&&Math.abs(skin.body.position.y+6)<.01,'Regular form and texture restore without accumulating transformations.');
 document.querySelector('#reduce').click();document.querySelector('#toggle').click();await wait(()=>skin.head.scale.x===1.28,'Reduced-motion miniature failed');check(skin.leftLeg.scale.y===.66,'Reduced motion selects the exact compact pose without a transition.');await capture('mini-reduced.png');
 window.fixtureResult={result:'PASS',passed};}
run().catch(error=>window.fixtureResult={result:'FAIL',error:error.stack,passed,body:document.body.textContent.slice(-700)});`;
await build({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},bundle:true,jsx:'automatic',platform:'browser',format:'iife',outfile:path.join(fixture,'renderer.js')});
await fs.cp('public/skinviewer',path.join(fixture,'skinviewer'),{recursive:true});
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><meta charset="utf-8"><style>body{background:#12131e;color:#ebe7f6;font:16px Segoe UI,sans-serif;margin:20px}main{display:flex;align-items:center;flex-direction:column}.model.normal{width:260px;height:370px}.model.compact{width:108px;height:138px}.model .player-stage{width:100%;height:100%;position:relative}.model canvas{width:100%;height:100%;display:block}.studio-light,.studio-floor,.player-shadow{display:none}</style><div id="root"></div><script src="renderer.js"></script>');
await fs.writeFile(path.join(fixture,'entry.cjs'),String.raw`const{app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');app.setPath('userData',path.join(__dirname,'data'));app.commandLine.appendSwitch('use-angle','swiftshader');app.commandLine.appendSwitch('enable-unsafe-swiftshader');app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,width:480,height:580,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false}});await win.loadFile(path.join(__dirname,'index.html'));const end=Date.now()+45000;while(Date.now()<end){const name=await win.webContents.executeJavaScript('window.fixtureCapture');if(name){await fs.writeFile(path.join(__dirname,name),(await win.webContents.capturePage()).toPNG());await win.webContents.executeJavaScript('window.fixtureCapture=undefined');}const result=await win.webContents.executeJavaScript('window.fixtureResult');if(result){await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify(result,null,2));app.exit(result.result==='PASS'?0:1);return;}await new Promise(r=>setTimeout(r,75));}throw Error('Rig UI timed out');}).catch(async error=>{await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});`);
const require=createRequire(import.meta.url),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const code=await new Promise((resolve,reject)=>{const child=spawn(require('electron'),[path.join(fixture,'entry.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let log='';for(const stream of[child.stdout,child.stderr])stream.on('data',bytes=>log=(log+bytes).slice(-3000));const timer=setTimeout(()=>{child.kill();reject(Error('Rig UI timeout '+log));},55000);child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);resolve(code);});});
const result=JSON.parse(await fs.readFile(path.join(fixture,'report.json'),'utf8'));console.log(JSON.stringify({...result,fixture,scope:'Actual production PlayerPreview and bundled SkinViewer in an isolated offscreen software WebGL window. No Minecraft process or model inference.'},null,2));assert.equal(result.result,'PASS');assert.equal(code,0);
