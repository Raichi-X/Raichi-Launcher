/** The 1.21.11 module catalog is the canonical full-client contract. */
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const baselineSource=path.resolve(import.meta.dirname,'../../native-client/src/client/java/in/raichi/client/module/ModuleManager.java');
export function parseFeatureCatalog(source){
  assert.equal(typeof source,'string');
  const modules=[...source.matchAll(/new Module\(\s*"([a-z][a-z0-9_]*)"\s*,\s*"([^"\r\n]+)"\s*,\s*"([^"\r\n]+)"\s*,/g)].map(([,id,name,category])=>({id,name,category}));
  assert.ok(modules.length&&modules.length===(source.match(/\bnew Module\(/g)??[]).length,'An unrecognized module declaration must be reviewed.');
  assert.equal(new Set(modules.map(row=>row.id)).size,modules.length,'Duplicate module IDs in feature contract.');
  return modules;
}
export async function baselineFeatures(){
  const source=await fs.readFile(baselineSource,'utf8');
  return {catalog:parseFeatureCatalog(source),sourceSha256:createHash('sha256').update(source).digest('hex')};
}
export function compareFeatures(catalog,implemented,verified=[]){
  const all=new Set(catalog.map(row=>row.id)),present=new Set(implemented),tested=new Set(verified);
  for(const id of present)assert.ok(all.has(id),`Unknown baseline feature ${id}`);
  for(const id of tested)assert.ok(present.has(id),`Cannot verify missing feature ${id}`);
  return {baseline:all.size,implemented:present.size,verified:tested.size,missing:catalog.filter(row=>!present.has(row.id)),awaitingVerification:catalog.filter(row=>present.has(row.id)&&!tested.has(row.id)),
    status:tested.size===all.size?'full-parity-verified':present.size===all.size?'full-catalog-needs-gameplay-parity':'partial-client'};
}

/** A startup receipt is not sufficient evidence to publish a full-client port. */
export function requirePremiumParity(baseline, receipt, identity){
  assert.equal(receipt?.minecraft,identity.minecraft,'Feature receipt game version mismatch.');
  assert.equal(receipt?.sha256,identity.sha256,'Feature receipt artifact mismatch.');
  assert.equal(receipt?.baselineSha256,baseline.sourceSha256,'Feature receipt is stale relative to the baseline catalog.');
  assert.ok(Array.isArray(receipt?.features),'Missing per-feature gameplay evidence.');
  assert.equal(new Set(receipt.features.map(row=>row?.id)).size,receipt.features.length,'Duplicate feature evidence.');
  const verified=receipt.features.filter(row=>row?.status==='PASS'&&typeof row.assertion==='string'&&row.assertion.trim().length>0).map(row=>row.id);
  const parity=compareFeatures(baseline.catalog,receipt.features.map(row=>row.id),verified);
  assert.equal(parity.status,'full-parity-verified',`Only ${parity.verified} of ${parity.baseline} modules have gameplay parity evidence.`);
  return parity;
}
