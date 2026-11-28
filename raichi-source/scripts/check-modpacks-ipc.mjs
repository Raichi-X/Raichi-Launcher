import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const project=path.resolve(import.meta.dirname,'..'),verification=path.resolve(project,'../verification');
await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'modpacks-ipc-')),built=path.join(fixture,'built'),checks=[];
const check=(value,message)=>{assert.ok(value,message);checks.push(message);};
let repository,service;
try{
  await build({absWorkingDir:project,entryPoints:['electron/repository.ts','electron/modpacks-service.ts','electron/modpacks-io.ts'],bundle:true,platform:'node',format:'cjs',outdir:built,outbase:'electron',outExtension:{'.js':'.cjs'},logLevel:'silent'});
  await build({absWorkingDir:project,entryPoints:['electron/main.ts'],bundle:true,platform:'node',format:'cjs',outfile:path.join(built,'dispatcher.cjs'),logLevel:'silent',plugins:[{name:'modpacks-ipc-fixture',setup(build){
    build.onResolve({filter:/^electron$/},()=>({path:'electron',namespace:'fixture'}));
    build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`export const app={getVersion:()=>"fixture",getPath:()=>${JSON.stringify(fixture)},setPath(){},whenReady:()=>new Promise(()=>{}),on(){}};export const protocol={registerSchemesAsPrivileged(){}};export const BrowserWindow=class{};export const ipcMain={};export const net={};export const screen={};export const session={};export const dialog={};export const shell={};export const safeStorage={};export const nativeImage={};`,loader:'js'}));
    build.onLoad({filter:/[\\/]electron[\\/]main\.ts$/},async args=>({contents:await fs.readFile(args.path,'utf8')+`\nexport function modpackFixture(services:any){repository=services.repository;launches=services.launches;installations=services.installations;modpacks=services.modpacks;return {request,changeContent};}`,loader:'ts'}));
  }}]});
  const require=createRequire(import.meta.url),{Repository}=require(path.join(built,'repository.cjs')),{ModpackService}=require(path.join(built,'modpacks-service.cjs')),{writeModpack}=require(path.join(built,'modpacks-io.cjs'));
  repository=new Repository(path.join(fixture,'workspace'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});await repository.initialize();
  const source=path.join(fixture,'fixture.mrpack'),payload=Buffer.from('verified disposable Java mod'),sha=algorithm=>createHash(algorithm).update(payload).digest('hex');
  await writeModpack(source,{formatVersion:1,game:'minecraft',versionId:'ipc-fixture-1',name:'IPC pack',files:[{path:'mods/ipc.jar',hashes:{sha1:sha('sha1'),sha512:sha('sha512')},downloads:['https://cdn.modrinth.com/data/fixture/ipc.jar'],fileSize:payload.length}],dependencies:{minecraft:'1.21.11','fabric-loader':'0.18.4'}},[]);
  let archive=source,destination,gameBusy=false,installBusy=false,slow=false,bodyStarted;
  let bridge;
  service=new ModpackService(repository,{pickArchive:async()=>archive,pickDirectory:async()=>undefined,save:async()=>destination},(id,run)=>bridge.changeContent(id,run),{fetcher:async()=>slow?new Response(new ReadableStream({start(stream){stream.enqueue(payload.subarray(0,2));bodyStarted?.();},cancel(){}})):new Response(payload)});
  bridge=require(path.join(built,'dispatcher.cjs')).modpackFixture({repository,modpacks:service,launches:{busyDirectory:()=>gameBusy},installations:{list:()=>installBusy?[{state:'installing',profileId:repository.snapshot().profiles.find(row=>row.privateContent)?.id}]:[]}});
  const dispatch=bridge.request,wait=async id=>{for(let n=0;n<200;n++){const view=await dispatch('modpacks:status',{jobId:id});if(view.state!=='running')return view;await new Promise(resolve=>setTimeout(resolve,10));}throw Error('Import fixture timed out');};
  archive=undefined;check(await dispatch('modpacks:inspect',{format:'modrinth'})===undefined,'Real dispatcher preserves native picker cancellation without starting an import');archive=source;
  await assert.rejects(dispatch('modpacks:inspect',{format:'unknown'}),/supported/);checks.push('Real dispatcher rejects unsupported formats');
  const review=await dispatch('modpacks:inspect',{format:'modrinth'});check(review.ticket&&!('source'in review)&&!JSON.stringify(review).includes('https://'),'Real dispatcher exposes opaque review choices without source paths or download authority');
  const started=await dispatch('modpacks:import',{ticket:review.ticket,name:'Imported through IPC',optionalPaths:[]}),done=await wait(started.jobId);
  check(done.state==='complete'&&done.profile.privateContent&&!done.profile.shareContent&&done.profile.launch.loaderVersion==='0.18.4','Real dispatcher imports and registers an isolated profile with exact loader metadata');
  check((await fs.readFile(path.join(done.profile.gameDirectory,'mods/ipc.jar'))).equals(payload),'Dispatcher completion corresponds to the actual verified file');
  await assert.rejects(dispatch('modpacks:status',{jobId:'x'.repeat(81)}),/Invalid input/);await assert.rejects(dispatch('modpacks:status',{jobId:'missing-job'}),/no longer available/);checks.push('Status validates untrusted job IDs and handles missing jobs');
  check((await dispatch('modpacks:export',{profileId:done.profile.id,selectedPaths:[]})).saved===false,'Real dispatcher preserves export save cancellation');
  destination=path.join(fixture,'exported.mrpack');gameBusy=true;await assert.rejects(dispatch('modpacks:export',{profileId:done.profile.id,selectedPaths:['mods/ipc.jar']}),/Close Minecraft/);check(!await fs.stat(destination).then(()=>true,()=>false),'Real export dispatcher blocks file access while the destination profile is running');gameBusy=false;
  installBusy=true;await assert.rejects(dispatch('modpacks:export',{profileId:done.profile.id,selectedPaths:['mods/ipc.jar']}),/installation/);checks.push('Real export dispatcher also blocks active content installation');installBusy=false;
  const exported=await dispatch('modpacks:export',{profileId:done.profile.id,selectedPaths:['mods/ipc.jar']});check(exported.saved&&exported.files===1,'Real dispatcher exports explicitly selected content after file-change guards clear');
  slow=true;const canceledReview=await dispatch('modpacks:inspect',{format:'modrinth'}),entered=new Promise(resolve=>bodyStarted=resolve),cancelJob=await dispatch('modpacks:import',{ticket:canceledReview.ticket,name:'Canceled through IPC',optionalPaths:[]});await entered;
  await dispatch('modpacks:cancel',{jobId:cancelJob.jobId});const canceled=await wait(cancelJob.jobId);check(canceled.state==='canceled','Real cancel dispatcher reaches the service with the validated string job ID');
  check(!(await fs.readdir(path.join(repository.directory,'profiles'))).some(name=>name.startsWith('.raichi-modpack-import-')),'Dispatcher cancellation cleans owned staging files and retains completed imported profiles');
  check((await dispatch('modpacks:status',{jobId:started.jobId})).profile.id===done.profile.id,'Previously completed job status survives cancellation of another import');
  const invalidJob=await dispatch('modpacks:import',{ticket:canceledReview.ticket,name:'Invalid choices',optionalPaths:['mods/unreviewed.jar']}),invalid=await wait(invalidJob.jobId);check(invalid.state==='error'&&invalid.error.includes('reviewed optional'),'Service validates optional file choices even when reached through the real request switch');
  const report={result:'PASS',checks:checks.length,passed:checks,scope:'Real bundled main request switch, ModpackService, Repository and filesystem. Only Electron startup/pickers, game/install state and network responses use isolated fixtures.',timestamp:new Date().toISOString()};
  await fs.writeFile(path.join(verification,'modpacks-ipc.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{
  service?.close();repository?.close();
  if(path.dirname(fixture)!==verification||!path.basename(fixture).startsWith('modpacks-ipc-'))throw Error('Refused fixture cleanup outside its generated directory');
  // Imports are awaited above; no user profile or Minecraft directory is involved.
  await fs.rm(fixture,{recursive:true,force:true});
}
