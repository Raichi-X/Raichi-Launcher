import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(import.meta.dirname,'..'),checksRoot=path.resolve(root,'../checks');
await fs.mkdir(checksRoot,{recursive:true});
const fixture=await fs.mkdtemp(path.join(checksRoot,'automatic-install-v65-'));
const bundle=path.join(fixture,'installer.cjs');let assertions=0;
const check=(condition,message)=>{assert.ok(condition,message);assertions++;};
const sha=bytes=>createHash('sha1').update(bytes).digest('hex');
const client=Buffer.from('Verified official-client download fixture'),index=Buffer.from(JSON.stringify({objects:{}}));
const clientUrl='https://piston-data.mojang.com/v1/objects/'+sha(client)+'/client.jar';
const indexUrl='https://piston-meta.mojang.com/v1/packages/'+sha(index)+'/index.json';
const profile={id:'fixture',version:'1.21.11',loader:'vanilla',gameDirectory:path.join(fixture,'game')};
const vanilla={id:profile.version,type:'release',libraries:[],downloads:{client:{url:clientUrl,sha1:sha(client),size:client.length}},assetIndex:{id:'fixture',url:indexUrl,sha1:sha(index),size:index.length}};
try{
  await build({stdin:{contents:"export {GameInstaller} from './electron/game/installer';export {GameFiles,validFile} from './electron/game/files';",resolveDir:root},bundle:true,platform:'node',format:'cjs',outfile:bundle,logLevel:'silent'});
  const {GameInstaller,GameFiles,validFile}=createRequire(import.meta.url)(bundle);
  let requests=[],wrong=false;
  const fetcher=async(url,init)=>{init.signal.throwIfAborted();requests.push(url);if(url===clientUrl)return new Response(wrong?Buffer.alloc(client.length):client);if(url===indexUrl)return new Response(index);throw Error('Unexpected fixture download: '+url);};
  const files=new GameFiles(path.join(fixture,'cache'),fetcher),installer=new GameInstaller(files,{}),stages=[],signal=new AbortController().signal;
  const prepared=await installer.prepare(profile,{vanilla,loaderVersion:''},signal,(stage,completed,total)=>stages.push({stage,completed,total}),()=>{});
  check(requests.includes(clientUrl),'A missing original client downloads through the official URL path');
  check(await validFile(prepared.classpath[0],sha(client),client.length,signal),'The committed client matches its official hash and size');
  check(stages.some(s=>s.stage==='Preparing Minecraft 1.21.11'&&s.completed===1),'The game-file preparation stage completes');
  check(prepared.game===profile.gameDirectory,'Preparation keeps the selected game folder');
  const prior=requests.length;await installer.prepare(profile,{vanilla,loaderVersion:''},signal,()=>{},()=>{});
  check(requests.length===prior,'A second preparation reuses verified client and index files');
  const reuseFiles=new GameFiles(path.join(fixture,'reuse-cache'),async()=>{throw Error('Network should not be needed');},[files.root]);
  const reused=await new GameInstaller(reuseFiles,{}).prepare(profile,{vanilla,loaderVersion:''},signal,()=>{},()=>{});
  check(await validFile(reused.classpath[0],sha(client),client.length,signal),'An existing verified install is reused without a download');
  wrong=true;const badFiles=new GameFiles(path.join(fixture,'bad-cache'),fetcher);
  await assert.rejects(()=>new GameInstaller(badFiles,{}).prepare(profile,{vanilla,loaderVersion:''},signal,()=>{},()=>{}),/Checksum verification/);assertions++;
  check(!await fs.stat(path.join(badFiles.root,'versions/1.21.11/1.21.11.jar')).then(()=>true,()=>false),'A corrupt original game download is never committed');
  const canceled=new AbortController();canceled.abort();const beforeCancel=requests.length;
  await assert.rejects(()=>installer.prepare(profile,{vanilla,loaderVersion:''},canceled.signal,()=>{},()=>{}));assertions++;
  check(requests.length===beforeCancel,'Canceled preparation does not start a download');
  await assert.rejects(()=>files.ensure('bad.jar','https://example.com/client.jar',sha(client),client.length,signal));assertions++;
  check((await fs.readdir(path.join(badFiles.root,'versions/1.21.11'))).every(name=>!name.endsWith('.part')),'Failed download temporary files are cleaned');
  const report={status:'PASS',assertions,scope:'Production GameInstaller + GameFiles with disposable official-host byte fixtures: first download, hash/size commit, reuse, corruption, cancellation and foreign-host rejection. No game or account was launched.'};
  await fs.writeFile(path.join(root,'docs/AUTOMATIC_INSTALL_V65.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{
  if(path.dirname(path.resolve(fixture))!==checksRoot||!path.basename(fixture).startsWith('automatic-install-v65-'))throw Error('Unsafe fixture cleanup');
  await fs.rm(fixture,{recursive:true,force:true});
}
