/** Restartable catalog-driven native-client build queue. No builds are installed or published. */
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {planNativeSync,fingerprintProject,retryableBuildFailure,pendingNativeVerification} from './native-sync-plan.mjs';

const [storage,...flags]=process.argv.slice(2);
assert.ok(storage&&path.isAbsolute(storage),'Usage: node scripts/sync-native-clients.mjs <absolute build-cache folder> [--plan] [--verify] [--limit=N] [--retry-failed]');
assert.ok(flags.every(flag=>flag==='--plan'||flag==='--verify'||flag==='--retry-failed'||/^--limit=\d+$/.test(flag)),'Unknown client synchronization option.');
const limit=Number(flags.find(flag=>flag.startsWith('--limit='))?.split('=')[1]??1);
assert.ok(Number.isInteger(limit)&&limit>=1&&limit<=20);
const planOnly=flags.includes('--plan');
assert.ok(!planOnly||!flags.includes('--verify'),'A plan must not start gameplay verification.');
const project=path.resolve(import.meta.dirname,'..'),matrix=path.join(project,'scripts/client-release-matrix.mjs');
const base=path.resolve(storage);assert.notEqual(base,path.parse(base).root);
await fs.mkdir(base,{recursive:true});
assert.equal(await fs.realpath(base),base,'Use a non-linked storage directory.');
const lockFile=path.join(base,'sync.lock');
const lock=await fs.open(lockFile,'wx').catch(error=>{throw Error(error.code==='EEXIST'?'Another catalog synchronization owns this cache. If it crashed, inspect sync.lock before retrying.':error.message);});
const stateFile=path.join(base,'state.json');
const read=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const atomic=async(file,content)=>{
  const pending=file+'.'+randomUUID()+'.pending';
  await fs.writeFile(pending,JSON.stringify(content,null,2)+'\n',{flag:'wx'});
  try{await fs.rename(pending,file);}finally{await fs.rm(pending,{force:true});}
};
const launch=(script,args)=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[script,...args],{cwd:project,stdio:'inherit',shell:false,windowsHide:true});
  child.once('error',reject);child.once('close',code=>resolve(code===0));
});
const run=args=>launch(matrix,args);
const now=()=>new Date().toISOString();
try{
  await lock.writeFile(JSON.stringify({pid:process.pid,started:now()}));
  const state=await read(stateFile).catch(error=>{if(error.code==='ENOENT')return {schema:1,attempts:{}};throw error;});
  assert.equal(state.schema,1);assert.ok(state.attempts&&typeof state.attempts==='object'&&!Array.isArray(state.attempts));
  const scanPath=path.join(base,'scan-'+randomUUID());
  if(!await run(['scan',scanPath]))throw Error('Official catalog synchronization failed. Prior build records and registry remain unchanged.');
  const scan=await read(path.join(scanPath,'report.json'));
  const digests={};
  const sourceRoots=new Set(scan.targets.flatMap(row=>row.row?[row.row.project]:[]));
  const common=[matrix,path.join(import.meta.dirname,'native-version-policy.mjs'),path.join(import.meta.dirname,'client-feature-parity.mjs')];
  const toolchainKeys=['RAICHI_NATIVE_JAVA25_BIN','RAICHI_NATIVE_GAME_CACHE','RAICHI_NATIVE_LEGACY_GRADLE','RAICHI_NATIVE_LEGACY_GRADLE_HOME','RAICHI_NATIVE_JAVA21_HOME'];
  const toolchain=createHash('sha256').update(JSON.stringify(toolchainKeys.map(key=>process.env[key]??''))).digest('hex');
  for(const dir of sourceRoots)digests[dir]=await fingerprintProject(dir,path.basename(dir)==='native-client-26.3'?[...common,path.resolve(dir,'../native-client/src/client/java/in/raichi/client/cosmetic/LocalSkinFiles.java')]:common);
  for(const attempt of Object.values(state.attempts)){
    if(attempt.status!=='compiled'||typeof attempt.artifact!=='string'||!attempt.artifact.startsWith(base+path.sep)||!/^[a-f0-9]{64}$/.test(attempt.sha256??'')){attempt.artifactPresent=false;continue;}
    const resolved=await fs.realpath(attempt.artifact).catch(()=>null);
    if(resolved!==path.resolve(attempt.artifact)||!resolved.startsWith(base+path.sep)){attempt.artifactPresent=false;continue;}
    const bytes=await fs.readFile(resolved).catch(()=>null);
    attempt.artifactPresent=Boolean(bytes&&createHash('sha256').update(bytes).digest('hex')===attempt.sha256);
  }
  const plan=planNativeSync(scan,state.attempts,digests,limit,{retry:flags.includes('--retry-failed'),toolchain});
  await atomic(path.join(base,'latest-plan.json'),{...plan,generatedAt:now(),planOnly});
  const attempted=[],gameplay=[];
  if(!planOnly)for(const row of plan.selected){
    const attemptRoot=path.join(base,'candidate-'+row.minecraft+'-'+row.fingerprint.slice(0,16)+'-'+randomUUID().slice(0,8));
    await fs.mkdir(attemptRoot);
    const input=path.join(attemptRoot,'matrix.json');await fs.writeFile(input,JSON.stringify([row.build],null,2),{flag:'wx'});
    const output=path.join(attemptRoot,'build');const ok=await run(['build',output,input]);
    const result=await read(path.join(output,'report.json')).then(report=>report.targets?.[0]).catch(()=>undefined);
    const valid=ok&&result?.minecraft===row.minecraft&&result.status==='needs-gameplay-test'&&typeof result.file==='string'&&result.file.startsWith(attemptRoot+path.sep)&&/^[a-f0-9]{64}$/.test(result.sha256??'');
    const failureLog=!valid&&typeof result?.log==='string'&&path.resolve(result.log).startsWith(attemptRoot+path.sep)?await fs.readFile(result.log,'utf8').catch(()=>''):'';
    const retryable=!valid&&retryableBuildFailure(failureLog);
    const retries=state.attempts[row.minecraft]?.fingerprint===row.fingerprint?(Number(state.attempts[row.minecraft].retries)||0)+1:0;
    const entry={fingerprint:row.fingerprint,toolchain,status:valid?'compiled':'failed',attemptedAt:now(),root:attemptRoot,
      ...(!valid?{retryable,retries,...(retryable?{retryAfter:Date.now()+Math.min(24,2**Math.min(retries,5))*3600_000}:{})}:{}),
      ...(valid?{artifact:result.file,sha256:result.sha256,artifactPresent:true,verificationDirectory:result.verificationDirectory}:{}),report:path.join(output,'report.json')};
    state.attempts[row.minecraft]=entry;attempted.push({minecraft:row.minecraft,...entry});
    await atomic(stateFile,state);
  }
  if(flags.includes('--verify')){
    const next=planNativeSync(scan,state.attempts,digests,limit,{toolchain});
    for(const {minecraft,entry} of pendingNativeVerification(next,state.attempts,limit)){
      const holder=await fs.realpath(entry.root);
      assert.equal(path.dirname(holder),base);assert.match(path.basename(holder),/^candidate-[\w.+-]+-[a-f0-9]{16}-[a-f0-9]{8}$/);
      assert.equal(await fs.realpath(entry.report),path.join(holder,'build','report.json'),'Verification report must be the exact owned compiler receipt.');
      const testRoot=path.join(holder,'gameplay-'+randomUUID());
      const ok=await launch(path.join(import.meta.dirname,'verify-native-batch.mjs'),[testRoot,entry.report,'--verify']);
      const result=await read(path.join(testRoot,'batch-report.json')).catch(()=>undefined);
      const testDir=path.join(testRoot,minecraft);
      const fixtures=await fs.readdir(testDir,{withFileTypes:true}).catch(()=>[]);
      const fixture=fixtures.find(row=>row.isDirectory()&&!row.isSymbolicLink()&&row.name.startsWith('native-'));
      const receipt=fixture?path.join(testDir,fixture.name,'gameplay-receipt.json'):undefined;
      const actual=receipt?await read(receipt).catch(()=>undefined):undefined;
      const passed=ok&&actual?.minecraft===minecraft&&actual.status==='PASS'&&actual.sha256===entry.sha256&&result?.passed===1;
      entry.gameplay={status:passed?'PASS':actual?'FAIL':'DEFERRED',testedAt:now(),...(actual&&receipt?{receipt}:{})};
      gameplay.push({minecraft,...entry.gameplay});await atomic(stateFile,state);
      // A busy game or low-RAM host must not start more test processes.
      if(entry.gameplay.status==='DEFERRED')break;
    }
  }
  await atomic(path.join(base,'latest-result.json'),{generatedAt:now(),latest:plan.latest,counts:plan.counts,planned:plan.selected.map(row=>row.minecraft),attempted,gameplay,registryChanged:false,note:'Candidates require real gameplay and full premium feature parity before promotion.'});
  // Save useful scan details in the plan; remove only this newly created small scan folder.
  assert.equal(path.dirname(scanPath),base);assert.match(path.basename(scanPath),/^scan-[a-f0-9-]{36}$/);
  assert.equal(await fs.realpath(scanPath),scanPath);
  await fs.rm(scanPath,{recursive:true,force:true});
  console.log(JSON.stringify({latest:plan.latest,counts:plan.counts,attempted:attempted.map(row=>({minecraft:row.minecraft,status:row.status})),gameplay,queued:plan.remaining.length,registryChanged:false},null,2));
}finally{await lock.close();await fs.rm(lockFile,{force:true});}
