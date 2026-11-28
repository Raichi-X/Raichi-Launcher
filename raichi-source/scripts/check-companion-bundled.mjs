import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

// Exercise the real packaged-folder selection/installation policy using tiny,
// never-executed asset constants. Pinned engine byte verification is covered by
// check-companion-runtime.mjs against the actual official archive.
const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'companion-bundled-')),module=path.join(fixture,'bundled.cjs');
const balanced=Buffer.from('Fixture balanced model; never inferred.'),compact=Buffer.from('Fixture compact model; never inferred.'),engine=Buffer.from('Fixture engine marker; never executed.');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await build({stdin:{contents:"export {CompanionRuntime,localModel,compactModel,runtimeAsset} from './electron/companion-runtime';export {CompanionAI} from './electron/companion-ai';",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:module,logLevel:'silent',plugins:[{name:'isolated-tiny-asset-constants',setup(builder){builder.onLoad({filter:/[\\/]electron[\\/]companion-runtime\.ts$/},async args=>{
  let source=await fs.readFile(args.path,'utf8');
  for(const [needle,bytes]of[["bytes:1117320736,sha256:'6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'",balanced],["bytes:491400032,sha256:'74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'",compact],["bytes:24408914,sha256:'626dd4136947fb9cdf755523fefcad3d414858a4beca06ce424fcd3ee0a948c9'",engine]]){
    assert.equal(source.split(needle).length,2,'Only the expected pinned test constant is substituted.');source=source.replace(needle,`bytes:${bytes.length},sha256:'${sha(bytes)}'`);
  }
  return {contents:source,loader:'ts'};
});}}]});
const {CompanionRuntime,CompanionAI,localModel,compactModel,runtimeAsset}=createRequire(import.meta.url)(module),bundle=path.join(fixture,'shipped'),personal=path.join(fixture,'personal-cache');
const runtimes=[],services=[],passed=[];let networkCalls=0;
const offline=async()=>{networkCalls++;throw Error('Bundled companion must not use the network.');};
const check=(value,message)=>{assert.ok(value,message);passed.push(message);};
const factory=(folder,quality)=>{const runtime=new CompanionRuntime(folder,offline,()=>{},quality,bundle);runtimes.push(runtime);return runtime;};
const present=file=>fs.lstat(file).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
try{
  await fs.mkdir(bundle);await fs.writeFile(path.join(bundle,'RAICHI_OWNED_COMPANION_MODELS'),'Raichi owned local companion runtime and model cache v1\n');
  await fs.writeFile(path.join(bundle,localModel.file),balanced);await fs.writeFile(path.join(bundle,compactModel.file),compact);await fs.writeFile(path.join(bundle,runtimeAsset.file),engine);
  await fs.writeFile(path.join(bundle,'installed.json'),JSON.stringify({schema:1,models:[localModel.sha256,compactModel.sha256],runtime:runtimeAsset.sha256}));
  for(const quality of['balanced','compact']){
    const runtime=factory(personal,quality);check(runtime.bundled&&await runtime.installed(),`The packaged ${quality} model is detected from the read-only shipped-folder location.`);
    const progress=[];await runtime.install(new AbortController().signal,row=>progress.push(row));
    check(progress.length===1&&progress[0].received===progress[0].total&&progress[0].phase.includes('included'),`Install for an included ${quality} model reports ready immediately without a download.`);
  }
  check(!await present(personal),'Detecting included models never copies gigabytes into a per-user cache.');
  const first=new CompanionAI(path.join(fixture,'first-run'),()=>({}),()=>{},factory);services.push(first);const initial=await first.initialize();
  check(initial.ready&&initial.bundled&&initial.settings.enabled&&initial.settings.muted&&!initial.settings.ambientGreetings&&!initial.settings.remember,'A ready packaged companion starts enabled on first run, with voice, unsolicited greetings and persistent memory still optional.');
  await first.update({enabled:false});const restarted=new CompanionAI(first.directory,()=>({}),()=>{},factory);services.push(restarted);const restored=await restarted.initialize();
  check(restored.ready&&restored.bundled&&!restored.settings.enabled,'The player’s saved disabled preference is honored after a packaged-launcher restart.');
  await restarted.update({quality:'compact'});check(restarted.status().ready&&restarted.status().modelName===compactModel.name&&!restarted.status().settings.enabled,'Switching to the other included model stays offline and retains the player’s visibility preference.');
  await fs.unlink(path.join(bundle,compactModel.file));const missingCompact=factory(path.join(fixture,'repair-cache'),'compact');
  check(!await missingCompact.installed(),'A missing included model is never reported ready.');
  await assert.rejects(()=>missingCompact.install(new AbortController().signal,()=>{}),/included AI files need repair/);passed.push('A missing shipped model requests reinstall and never starts a fallback network download.');
  check(!await present(path.join(fixture,'repair-cache')),'Missing shipped files do not create or populate a fallback cache.');
  await fs.writeFile(path.join(bundle,compactModel.file),compact);await fs.unlink(path.join(bundle,runtimeAsset.file));const missingEngine=factory(path.join(fixture,'missing-engine-cache'),'balanced');
  check(!await missingEngine.installed(),'A missing shipped engine archive prevents ready status.');
  await assert.rejects(()=>missingEngine.install(new AbortController().signal,()=>{}),/included AI files need repair/);passed.push('A missing shipped engine does not download replacement assets silently.');
  const unavailable=new CompanionAI(path.join(fixture,'broken-first-run'),()=>({}),()=>{},factory);services.push(unavailable);const missingStatus=await unavailable.initialize();
  check(missingStatus.bundled&&!missingStatus.ready&&!missingStatus.settings.enabled,'An incomplete packaged installation stays disabled and truthfully reports its missing model state.');
  check(networkCalls===0,'All packaged detection, install, settings and repair scenarios made zero network requests.');
  const report={result:'PASS',checks:passed.length,passed,scope:'Real CompanionRuntime bundled-folder and CompanionAI first-run/settings behavior with tiny synthetic asset constants; no model inference, executable launch, network or real user data.'};
  await fs.writeFile(path.join(verification,'companion-bundled.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{
  for(const service of services)service.close();for(const runtime of runtimes)runtime.close();
  if(path.dirname(fixture)!==verification||!path.basename(fixture).startsWith('companion-bundled-'))throw Error('Unexpected companion fixture cleanup location.');await fs.rm(fixture,{recursive:true,force:true});
}
