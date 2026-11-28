import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';

const base=path.resolve(process.env.RAICHI_VERIFICATION_ROOT??'../verification');await fs.mkdir(base,{recursive:true});
const fixture=await fs.mkdtemp(path.join(base,'discovery-artwork-')),require=createRequire(import.meta.url),passed=[];
const fixtureFile=path.resolve('scripts/fixtures/minecraft-artwork-catalog.json');
if(process.argv.includes('--refresh-catalog')){
  const source='https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',response=await fetch(source,{signal:AbortSignal.timeout(30000)});assert.equal(response.ok,true);
  const data=await response.json();assert.ok(Array.isArray(data.versions)&&data.versions.length>500);
  await fs.mkdir(path.dirname(fixtureFile),{recursive:true});await fs.writeFile(fixtureFile,JSON.stringify({source,captured:new Date().toISOString(),latest:data.latest,versions:data.versions.map(({id,type})=>({id,type}))},null,2)+'\n');
}
await build({stdin:{contents:"export * from './src/shared/version-art';export * from './src/shared/discover-filters';",loader:'ts',resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(fixture,'shared.cjs'),logLevel:'silent'});
const {versionArtworkFor,versionKindFor,filtersForProfile,curseForgeBrowseUrl}=require(path.join(fixture,'shared.cjs'));
function dimensions(data){
  if(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return[data.readUInt32BE(16),data.readUInt32BE(20)];
  if(data[0]!==255||data[1]!==216)throw Error('Expected a PNG or JPEG');
  for(let pos=2;pos<data.length;){if(data[pos++]!==255)continue;let marker=data[pos++];while(marker===255)marker=data[pos++];if(marker===217||marker===218)break;const size=data.readUInt16BE(pos);if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))return[data.readUInt16BE(pos+5),data.readUInt16BE(pos+3)];pos+=size;}
  throw Error('JPEG has no dimensions');
}
const catalog=JSON.parse(await fs.readFile(fixtureFile,'utf8')),images=new Map();
for(const {id,type}of catalog.versions){
  const art=versionArtworkFor(id,type);assert.ok(art.image?.startsWith('/art/versions/'),id+' has bundled artwork');
  const file=path.resolve('public',art.image.slice(1));assert.ok(file.startsWith(path.resolve('public/art/versions')+path.sep));
  if(!images.has(file)){const bytes=await fs.readFile(file),[width,height]=dimensions(bytes);assert.ok(bytes.length>10000&&width>=256&&height>=256,'Full artwork, not a one-pixel placeholder: '+file);images.set(file,{bytes:bytes.length,width,height});}
}
passed.push(`Every one of ${catalog.versions.length} official catalog entries resolves to a bundled full-size image.`);
for(const [id,key]of [['1.18.2','caves-cliffs-2'],['1.19.4','wild-update'],['1.20.4','trails-tales'],['1.20.6','armored-paws'],['1.21.6','chase-the-skies'],['1.21.11','mounts-of-mayhem'],['1.21.11-pre2','mounts-of-mayhem']])assert.equal(versionArtworkFor(id).key,key,id);
assert.notEqual(versionArtworkFor('1.8.9').key,'caves-cliffs');assert.equal(versionArtworkFor('99.99').title,'Minecraft 99.99');assert.equal(versionKindFor('b1.7.3'),'old_beta');assert.equal(versionKindFor('24w14a'),'snapshot');
passed.push('Release families, prereleases, legacy versions and unknown versions keep truthful labels and correct artwork.');
assert.deepEqual(filtersForProfile({version:'1.21.11',loader:'Fabric'}),{version:'1.21.11',loader:'fabric'});
assert.deepEqual(filtersForProfile({version:'26.4-snapshot-7',loader:'vanilla'}),{version:'26.4-snapshot-7',loader:''});
assert.deepEqual(filtersForProfile(undefined),{version:'',loader:''});
passed.push('Profile filter defaults normalize loaders and never use Vanilla as a mod-loader facet.');
for(const kind of ['mod','modpack','resourcepack','shader','datapack']){const url=new URL(curseForgeBrowseUrl({kind,query:'sodium & lithium'}));assert.equal(url.origin,'https://www.curseforge.com');assert.equal(url.searchParams.get('search'),'sodium & lithium');}
for(const kind of ['__proto__','https://evil.test','../escape'])assert.throws(()=>curseForgeBrowseUrl({kind,query:'a'}));assert.throws(()=>curseForgeBrowseUrl({query:'x'.repeat(161)}));
passed.push('CurseForge website routes have a fixed official host, encoded queries and rejected unsupported categories.');

async function verifyUi(){
  const ui=path.join(fixture,'ui');await fs.mkdir(ui);
  const renderer=String.raw`
import React,{StrictMode}from'react';import{createRoot}from'react-dom/client';import{Discover}from'./src/pages/Discover';
(async()=>{
const passed=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
const check=(value,label)=>{if(!value)throw Error(label);passed.push(label);};
const until=async test=>{for(let i=0;i<120;i++){if(test())return;await wait(30);}throw Error('UI condition timed out');};
const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
const click=async text=>{const b=button(text);if(!b)throw Error('Button missing '+text);b.click();await wait(10);};
const input=value=>{const node=document.querySelector('[aria-label="Minecraft version filter"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,value);node.dispatchEvent(new Event('input',{bubbles:true}));};
window.fixtureRequests=[];window.fixtureRequest=async(channel,input)=>{window.fixtureRequests.push({channel,input});if(channel==='discover:openSource')return;if(channel==='curseforge:status')return{configured:false,secureStorage:true,setupRequired:true,message:'Add your own registered API key.'};if(channel!=='discover:search')throw Error('Unexpected '+channel);const hits=input.version==='26.4-snapshot-7'?[]:[{project_id:'fixture1',title:'Fixture project',author:'Author',description:'Demo',downloads:100,follows:2,categories:['optimization'],project_type:'mod',versions:['1.21.11'],slug:'fixture1'}];return{hits,total_hits:hits.length,offset:input.offset,limit:24};};
const profile=(id,version,loader)=>({id,name:id,version,loader});const profiles=[profile('Fabric profile','1.21.11','fabric'),profile('Snapshot profile','26.4-snapshot-7','vanilla')];window.fixtureSetWorkspace({selected:profiles[0].id,workspace:{profiles}});
createRoot(document.getElementById('root')).render(<StrictMode><Discover/></StrictMode>);
try{
await until(()=>document.body.textContent.includes('Fixture project'));check(document.querySelector('[aria-label="Minecraft version filter"]').value==='1.21.11','Initial search follows selected profile.');
window.fixtureSetWorkspace({selected:profiles[1].id,workspace:{profiles}});await until(()=>document.body.textContent.includes('No projects match these filters'));check(document.querySelector('[aria-label="Loader filter"]').value==='','Switching profile clears the old Fabric facet for Vanilla.');
await click('Browse all versions');await until(()=>document.body.textContent.includes('Fixture project'));check(document.querySelector('[aria-label="Minecraft version filter"]').value==='','Empty results offer working all-version recovery.');
window.fixtureSetWorkspace({selected:profiles[0].id,workspace:{profiles}});await wait(350);check(document.querySelector('[aria-label="Minecraft version filter"]').value==='','Cleared manual filters stay cleared after profile change.');
await click('Use selected profile');await until(()=>document.querySelector('[aria-label="Minecraft version filter"]').value==='1.21.11');check(document.querySelector('[aria-label="Loader filter"]').value==='fabric','Use selected profile restores matching version and loader together.');
const sort=document.querySelector('[aria-label="Sort projects"]');sort.value='downloads';sort.dispatchEvent(new Event('change',{bubbles:true}));await wait(320);check(window.fixtureRequests.filter(r=>r.channel==='discover:search').at(-1).input.index==='downloads','Sort control requests the selected backend order.');
await click('Performance');await wait(320);check(window.fixtureRequests.filter(r=>r.channel==='discover:search').at(-1).input.category==='optimization','Prominent Performance category requests optimization mods.');
await click('Utility');await wait(320);check(window.fixtureRequests.filter(r=>r.channel==='discover:search').at(-1).input.category==='utility','Prominent Utility category requests utility mods.');
document.querySelectorAll('[aria-label="Content source"] button')[1].click();await until(()=>document.body.textContent.includes('Connect your own CurseForge access'));const searches=window.fixtureRequests.filter(r=>r.channel==='discover:search').length;await click('Browse official website');await wait(300);check(window.fixtureRequests.filter(r=>r.channel==='discover:search').length===searches&&window.fixtureRequests.at(-1).channel==='discover:openSource','Unconfigured CurseForge offers official website fallback and does not pretend to use Modrinth install results.');
window.fixtureResult={status:'PASS',passed};
}catch(error){window.fixtureResult={status:'FAIL',passed,error:error.stack};}
})();
`;
  const stub=String.raw`import{useSyncExternalStore}from'react';let state={},listeners=new Set();window.fixtureSetWorkspace=value=>{state=value;for(const fn of listeners)fn();};export function useWorkspace(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn);},()=>state);}export async function request(channel,input){return window.fixtureRequest(channel,input);}export const actions={run:async fn=>fn(),toast:()=>{}};`;
  await build({stdin:{contents:renderer,loader:'tsx',resolveDir:process.cwd()},bundle:true,format:'iife',platform:'browser',outfile:path.join(ui,'renderer.js'),logLevel:'silent',plugins:[{name:'fixture-workspace',setup(build){build.onResolve({filter:/state\/workspace$/},()=>({path:'workspace-stub',namespace:'fixture'}));build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:stub,loader:'js',resolveDir:process.cwd()}));}}]});
  await fs.writeFile(path.join(ui,'index.html'),'<!doctype html><meta charset="utf-8"><div id="root"></div><script src="renderer.js"></script>');
  await fs.writeFile(path.join(ui,'entry.cjs'),String.raw`const{app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');app.setPath('userData',path.join(__dirname,'data'));app.disableHardwareAcceleration();app.whenReady().then(async()=>{const window=new BrowserWindow({show:false,width:1100,height:780,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});await window.loadFile(path.join(__dirname,'index.html'));for(let i=0;i<1000;i++){const report=await window.webContents.executeJavaScript('window.fixtureResult');if(report){await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify(report));app.exit(report.status==='PASS'?0:1);return;}await new Promise(r=>setTimeout(r,30));}throw Error('Discovery UI timed out');}).catch(async error=>{await fs.writeFile(path.join(__dirname,'report.json'),JSON.stringify({status:'FAIL',error:error.stack}));app.exit(1);});`);
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const execution=await new Promise((resolve,reject)=>{const child=spawn(require('electron'),[path.join(ui,'entry.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of[child.stdout,child.stderr])stream.on('data',bytes=>output=(output+bytes).slice(-2000));const timer=setTimeout(()=>{child.kill();reject(Error('Discovery UI timed out '+output));},40000);child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
  const report=await fs.readFile(path.join(ui,'report.json'),'utf8').then(JSON.parse).catch(()=>({status:'FAIL',...execution}));assert.equal(report.status,'PASS',JSON.stringify(report));return report.passed;
}
if(process.argv.includes('--ui'))passed.push(...await verifyUi());
const report={status:'PASS',checks:passed.length,officialCatalogEntries:catalog.versions.length,uniqueBundledImages:images.size,passed,scope:'Offline source catalog fixture and real bundled artwork dimensions; optional actual React/Electron filter/source controls. No live mod download or Minecraft gameplay is exercised.'};await fs.writeFile('docs/DISCOVERY-ARTWORK-CHECKS.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
if(path.dirname(fixture)!==base||!path.basename(fixture).startsWith('discovery-artwork-'))throw Error('Unexpected fixture path');await fs.rm(fixture,{recursive:true,force:true});
