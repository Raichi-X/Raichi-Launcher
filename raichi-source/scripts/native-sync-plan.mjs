import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const sha=value=>createHash('sha256').update(value).digest('hex');
const safeId=value=>typeof value==='string'&&/^[\w.+-]{1,80}$/.test(value)&&!['.','..'].includes(value);
const buildable=new Set(['family','legacy-family','premium-family','adapter','remapJar','jar']);

/** Attempt an unchanged failed source/upstream combination once, rather than rebuilding it every scan. */
export function planNativeSync(scan,previous={},sourceDigests={},limit=1,{retry=false,now=Date.now(),toolchain}={}){
  assert.ok(Number.isInteger(limit)&&limit>=0&&limit<=20);
  assert.ok(safeId(scan?.latest)&&Array.isArray(scan.targets));
  const seen=new Set(),queue=[],coverage=[];
  for(const item of scan.targets){
    assert.ok(safeId(item.minecraft)&&!seen.has(item.minecraft),'Invalid or duplicate catalog target');seen.add(item.minecraft);
    const row={minecraft:item.minecraft,status:item.status,...(item.reason?{reason:item.reason}:{}),...(item.featureScope?{featureScope:item.featureScope,fullParityClaim:false}:{})};
    if(item.status==='candidate-ready-to-build'&&item.row&&buildable.has(item.row.task)){
      assert.equal(item.row.minecraft,item.minecraft);
      const source=sourceDigests[item.row.project];assert.match(source??'',/^[a-f0-9]{64}$/);
      const fingerprint=sha(JSON.stringify({minecraft:item.minecraft,task:item.row.task,source,upstream:item.row.upstream??item.upstream,overrides:item.row.overrides??{}}));
      const prior=previous[item.minecraft];
      row.fingerprint=fingerprint;
      if(prior?.fingerprint===fingerprint&&prior.status==='compiled'&&prior.artifactPresent){
        row.status=prior.gameplay?.status==='PASS'?'smoke-tested-awaiting-parity':prior.gameplay?.status==='FAIL'?'gameplay-needs-adapter':'compiled-awaiting-verification';
      }
      else if(prior?.fingerprint===fingerprint&&prior.status==='failed'&&!retry&&(!toolchain||prior.toolchain===toolchain)&&!(prior.retryable&&Number.isFinite(prior.retryAfter)&&now>=prior.retryAfter))row.status=prior.retryable?'waiting-to-retry':'blocked-unchanged-build';
      else{row.status='queued';queue.push({...row,build:item.row});}
    }
    coverage.push(row);
  }
  // Latest released version is always tried first. Remaining work follows the
  // official manifest's newest-to-oldest order, no per-release list to edit.
  queue.sort((a,b)=>Number(b.minecraft===scan.latest)-Number(a.minecraft===scan.latest));
  return {latest:scan.latest,coverage,selected:queue.slice(0,limit),remaining:queue.slice(limit).map(item=>item.minecraft),counts:coverage.reduce((acc,row)=>(acc[row.status]=(acc[row.status]??0)+1,acc),{})};
}

/** Run at most the requested number of isolated gameplay checks for valid candidates. */
export function pendingNativeVerification(plan,attempts,limit=1){
  return plan.coverage.filter(row=>row.status==='compiled-awaiting-verification').flatMap(row=>{
    const entry=attempts[row.minecraft];
    return entry?.artifactPresent&&entry.verificationDirectory&&entry.report?[{minecraft:row.minecraft,entry}]:[];
  }).slice(0,limit);
}

/** Retry transient network failures on later scheduled runs, but not compiler errors. */
export function retryableBuildFailure(log){
  return typeof log==='string'&&/fetch failed|ECONNRESET|ETIMEDOUT|ENETUNREACH|HTTP (?:429|5\d\d)|network is unreachable|could not GET|read timed out|connection reset/i.test(log);
}

/** Hash maintained source and build definitions only; ignore generated outputs and caches. */
export async function fingerprintProject(project,extra=[]){
  assert.ok(path.isAbsolute(project));
  const files=[];
  const walk=async folder=>{
    for(const row of await fs.readdir(folder,{withFileTypes:true})){
      if(row.isSymbolicLink())continue;
      const file=path.join(folder,row.name);
      if(row.isDirectory())await walk(file);else if(row.isFile())files.push(file);
    }
  };
  for(const name of ['src','resources','verification','compat','tools']){
    const target=path.join(project,name);if((await fs.stat(target).catch(()=>null))?.isDirectory())await walk(target);
  }
  for(const name of ['build.gradle','settings.gradle','gradle.properties','build.mjs','build-family.mjs','build-premium-family.mjs','build-verification.mjs']){
    const target=path.join(project,name);if((await fs.stat(target).catch(()=>null))?.isFile())files.push(target);
  }
  assert.ok(files.length,'Native project contains no maintained source.');
  const hash=createHash('sha256');
  for(const file of files.sort()){hash.update(path.relative(project,file).replaceAll('\\','/')).update('\0').update(await fs.readFile(file)).update('\0');}
  for(const file of extra){hash.update(path.basename(file)).update('\0').update(await fs.readFile(file)).update('\0');}
  return hash.digest('hex');
}
