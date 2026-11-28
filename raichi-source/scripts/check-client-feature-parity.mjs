import assert from 'node:assert/strict';
import path from 'node:path';
import {promises as fs} from 'node:fs';
import {baselineFeatures,compareFeatures,parseFeatureCatalog,requirePremiumParity} from './client-feature-parity.mjs';
const base=await baselineFeatures();
const same=await fs.readFile(path.resolve(import.meta.dirname,'../../native-client-1.21.9-candidate/src/client/java/in/raichi/client/module/ModuleManager.java'),'utf8');
const full=base.catalog.map(row=>row.id),modern=['fps','coordinates','armor','potions'],legacy=['fps','coordinates'];
assert.ok(full.length>=120);assert.deepEqual(parseFeatureCatalog(same),base.catalog);
assert.equal(compareFeatures(base.catalog,full).status,'full-catalog-needs-gameplay-parity');
assert.equal(compareFeatures(base.catalog,full,full).status,'full-parity-verified');
assert.equal(compareFeatures(base.catalog,modern).missing.length,full.length-modern.length);
assert.equal(compareFeatures(base.catalog,legacy).missing.length,full.length-legacy.length);
assert.throws(()=>compareFeatures(base.catalog,legacy,['armor']),/missing feature/);
assert.throws(()=>compareFeatures(base.catalog,['fake_feature']),/Unknown/);
assert.throws(()=>parseFeatureCatalog('new Module("a", "A", "x", "a"), new Module("a", "A", "x", "a")'),/Duplicate/);
// Synthetic unit fixture only; never generated or accepted as real gameplay evidence.
const identity={minecraft:'fixture',sha256:'0'.repeat(64)},receipt={...identity,baselineSha256:base.sourceSha256,features:full.map(id=>({id,status:'PASS',assertion:'unit fixture'}))};
assert.equal(requirePremiumParity(base,receipt,identity).status,'full-parity-verified');
assert.throws(()=>requirePremiumParity(base,{...receipt,features:receipt.features.slice(0,-1)},identity),/Only 125/);
assert.throws(()=>requirePremiumParity(base,{...receipt,sha256:'1'.repeat(64)},identity),/artifact mismatch/);
assert.throws(()=>requirePremiumParity(base,{...receipt,baselineSha256:'2'.repeat(64)},identity),/stale/);
assert.throws(()=>requirePremiumParity(base,{...receipt,features:[receipt.features[0],receipt.features[0]]},identity),/Duplicate/);
const report={baseline:'Minecraft 1.21.11 Fabric',sourceSha256:base.sourceSha256,modules:base.catalog,ports:{
  '1.21.9–1.21.11':compareFeatures(base.catalog,full),
  '1.21.6–1.21.8 premium source family':{...compareFeatures(base.catalog,full),note:'The complete source catalog is preserved; individual exact artifacts must still compile, pass static Mixin audits and prove gameplay parity.'},
  '1.16 family lightweight adapter':compareFeatures(base.catalog,legacy),
  '26.x revised HUD and local appearance adapter':{...compareFeatures(base.catalog,modern),note:'Local skin overrides now share the premium committed-file parser. This is not the full cosmetics module, so it does not increase the complete baseline module count.'},
},note:'Module declarations are not proof of feature execution. Existing reports cannot be converted to per-feature parity receipts.'};
await fs.writeFile(path.resolve(import.meta.dirname,'../docs/CLIENT_FEATURE_PARITY.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',checks:14,baselineFeatures:full.length,legacyImplemented:legacy.length,modernImplemented:modern.length,fullCatalogTargets:['1.21.9','1.21.10','1.21.11']}));
