import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {prepareBatch,recheckBatchEntry,supported} from './native-batch-plan.mjs';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'raichi-native-plan-test-'));
const sha=content=>createHash('sha256').update(content).digest('hex');
const make=async(version)=>{
  const folder=path.join(root,version);await fs.mkdir(folder);
  const candidate=path.join(folder,`raichi-client-${version}.jar`),verify=path.join(folder,'verification.jar');
  await fs.writeFile(candidate,version);await fs.writeFile(verify,`verify-${version}`);
  return {minecraft:version,file:candidate,sha256:sha(version),status:'needs-gameplay-test',verificationDirectory:folder,verifierSha256:sha(`verify-${version}`)};
};
const write=async(name,content)=>{const file=path.join(root,name);await fs.writeFile(file,JSON.stringify(content));return file;};
let checks=0;
try{
  const legacy=await make('1.16.5'),modern=await make('26.3');
  const old=await write('legacy.json',{status:'compiled-verifier-needs-gameplay',minecraft:legacy.minecraft,artifact:legacy.file,sha256:legacy.sha256,verifier:path.join(legacy.verificationDirectory,'verification.jar'),verifierSha256:legacy.verifierSha256});
  const next=await write('modern.json',{targets:[modern]});
  const entries=await prepareBatch([old,next]);assert.deepEqual(entries.map(row=>row.javaMajor),[8,25]);checks++;
  assert.ok(entries.every(row=>path.isAbsolute(row.artifact)));checks++;
  assert.ok(supported('1.16')&&supported('26.11.1')&&!supported('1.21.11')&&!supported('../26.3'));checks++;
  await assert.rejects(prepareBatch([next,next]),/unique/);checks++;
  await assert.rejects(prepareBatch([await write('failed.json',{targets:[{...modern,status:'failed'}]})]));checks++;
  await assert.rejects(prepareBatch([await write('changed.json',{targets:[{...modern,sha256:'0'.repeat(64)}]})]),/changed/);checks++;
  await assert.rejects(prepareBatch([await write('unsupported.json',{targets:[{...modern,minecraft:'1.7.10'}]})]),/supported/);checks++;
  await recheckBatchEntry(entries[0]);checks++;
  await fs.writeFile(entries[0].verifier,'modified');await assert.rejects(recheckBatchEntry(entries[0]),/Verifier changed/);checks++;
  await assert.rejects(prepareBatch([old]),/Verification JAR changed/);checks++;
  await fs.writeFile(entries[1].artifact,'modified');await assert.rejects(recheckBatchEntry(entries[1]),/Candidate changed/);checks++;
  console.log(JSON.stringify({status:'PASS',checks,scope:'Batch preparation and artifact integrity; no Minecraft process started.'}));
}finally{
  assert.equal(path.dirname(root),os.tmpdir());assert.match(path.basename(root),/^raichi-native-plan-test-/);
  await fs.rm(root,{recursive:true,force:true});
}
