/** Normalize exact candidate compiler receipts; no Minecraft or installer is launched. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {calendarRelease,legacyRelease} from './native-version-policy.mjs';

export const isLegacy = legacyRelease;
export const supported = minecraft => isLegacy(minecraft) || calendarRelease(minecraft);
const sha = async file => createHash('sha256').update(await fs.readFile(file)).digest('hex');
const digest = value => typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const ordinaryFile = async file => {
  assert.ok(path.isAbsolute(file));
  const stat=await fs.lstat(file);
  assert.ok(stat.isFile()&&!stat.isSymbolicLink(), `Expected an ordinary compiler output: ${file}`);
  return file;
};

export async function prepareBatch(reports) {
  assert.ok(Array.isArray(reports)&&reports.length,'Supply compiler reports.');
  const entries=[],seen=new Set();
  for(const report of reports){
    await ordinaryFile(report);
    const content=JSON.parse(await fs.readFile(report,'utf8'));
    const rows=content.status==='compiled-verifier-needs-gameplay'?[{
      minecraft:content.minecraft,file:content.artifact,sha256:content.sha256,verificationDirectory:path.dirname(content.verifier),
      verifierSha256:content.verifierSha256,status:'needs-gameplay-test',
    }]:content.targets;
    assert.ok(Array.isArray(rows)&&rows.length, `No compiler results in ${report}`);
    for(const row of rows){
      assert.equal(row.status,'needs-gameplay-test');
      assert.ok(typeof row.minecraft==='string'&&supported(row.minecraft)&&!seen.has(row.minecraft),'Expected unique exact supported release IDs.');
      assert.ok(digest(row.sha256)&&typeof row.verificationDirectory==='string'&&path.isAbsolute(row.verificationDirectory));
      const dir=await fs.realpath(row.verificationDirectory);
      const artifact=await ordinaryFile(path.join(dir,`raichi-client-${row.minecraft}.jar`));
      const verifier=await ordinaryFile(path.join(dir,'verification.jar'));
      assert.equal(await sha(await ordinaryFile(row.file)), row.sha256,'Candidate compiler artifact changed.');
      assert.equal(await sha(artifact),row.sha256,'Gameplay candidate differs from compiled artifact.');
      const verifierSha256=await sha(verifier);
      if(row.verifierSha256!==undefined)assert.equal(verifierSha256,row.verifierSha256,'Verification JAR changed.');
      entries.push({minecraft:row.minecraft,javaMajor:isLegacy(row.minecraft)?8:25,artifact,sha256:row.sha256,verifier,verifierSha256,verificationDirectory:dir,report});
      seen.add(row.minecraft);
    }
  }
  return entries;
}

export async function recheckBatchEntry(entry){
  assert.equal(await sha(await ordinaryFile(entry.artifact)),entry.sha256,'Candidate changed after batch planning.');
  assert.equal(await sha(await ordinaryFile(entry.verifier)),entry.verifierSha256,'Verifier changed after batch planning.');
}
