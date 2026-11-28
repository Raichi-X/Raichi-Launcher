import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {companionBundlePins,verifyCompanionBundle} from './verify-companion-bundle.mjs';
import {companionResourceOverrides} from './companion-package-config.mjs';

const source=process.env.RAICHI_COMPANION_BUNDLE;if(!source||!path.isAbsolute(source))throw Error('Set RAICHI_COMPANION_BUNDLE to the verified source assets.');
const checks=[],base=path.resolve('../verification');await fs.mkdir(base,{recursive:true});const fixture=await fs.mkdtemp(path.join(base,'companion-package-'));
try{
  await build({stdin:{contents:"export{compactModel,localModel,runtimeAsset}from'./electron/companion-runtime';",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:path.join(fixture,'runtime-pins.cjs'),logLevel:'silent'});
  const {compactModel,localModel,runtimeAsset}=createRequire(import.meta.url)(path.join(fixture,'runtime-pins.cjs'));
  assert.deepEqual(companionBundlePins.runtime,runtimeAsset);
  for(const model of[compactModel,localModel]){const pin=companionBundlePins.models.find(row=>row.file===model.file);for(const key of['bytes','sha256','revision'])assert.equal(pin[key],model[key]);}
  checks.push('Packaging pins match both production model pins and the production engine pin.');
  const verified=verifyCompanionBundle(source);assert.equal(verified.status,'PASS');assert.equal(verified.models.length,2);assert.ok(verified.engineFilesVerified>20);assert.equal(verified.modelDownloadRequired,false);
  checks.push('The actual source bundle verifies both complete model hashes, the engine archive, 31 extracted files and license texts without inference or downloads.');
  assert.throws(()=>verifyCompanionBundle('relative/path'),/absolute/);checks.push('Relative bundle paths are refused.');
  const copy=path.join(fixture,'copy');await fs.mkdir(copy);
  for(const file of['installed.json','RAICHI_OWNED_COMPANION_MODELS',...companionBundlePins.licenses.map(row=>row.file),companionBundlePins.runtime.file])await fs.copyFile(path.join(source,file),path.join(copy,file));
  await fs.cp(path.join(source,'engine-'+runtimeAsset.tag),path.join(copy,'engine-'+runtimeAsset.tag),{recursive:true});
  await assert.rejects(async()=>verifyCompanionBundle(copy),/missing|ENOENT/);checks.push('A bundle with models missing cannot pass and never falls back to a model download.');
  const receiptFile=path.join(copy,'installed.json'),originalReceipt=await fs.readFile(receiptFile),receipt=JSON.parse(originalReceipt);receipt.models=[localModel.sha256];await fs.writeFile(receiptFile,JSON.stringify(receipt));
  assert.throws(()=>verifyCompanionBundle(copy),/both pinned models/);await fs.writeFile(receiptFile,originalReceipt);checks.push('An editable receipt cannot omit the second model.');
  const archiveFile=path.join(copy,runtimeAsset.file),handle=await fs.open(archiveFile,'r+');const first=Buffer.alloc(1);await handle.read(first,0,1,100);await handle.write(Buffer.from([first[0]^1]),0,1,100);await handle.close();
  assert.throws(()=>verifyCompanionBundle(copy),/pinned official release/);await fs.copyFile(path.join(source,runtimeAsset.file),archiveFile);checks.push('A same-size changed engine archive fails the pinned SHA-256 check.');
  const engine=path.join(copy,'engine-'+runtimeAsset.tag),engineFile=path.join(engine,'llama-server.exe'),originalEngine=await fs.readFile(engineFile),engineReceiptFile=path.join(engine,'files.json'),originalEngineReceipt=await fs.readFile(engineReceiptFile),engineReceipt=JSON.parse(originalEngineReceipt),changed=Buffer.from(originalEngine);changed[100]^=1;await fs.writeFile(engineFile,changed);engineReceipt['llama-server.exe']=createHash('sha256').update(changed).digest('hex');await fs.writeFile(engineReceiptFile,JSON.stringify(engineReceipt));
  assert.throws(()=>verifyCompanionBundle(copy),/receipt differs from the pinned ZIP/);await fs.writeFile(engineReceiptFile,originalEngineReceipt);
  assert.throws(()=>verifyCompanionBundle(copy),/differs from the pinned official ZIP/);await fs.writeFile(engineFile,originalEngine);checks.push('Changing extracted engine bytes fails even when the attacker updates its editable checksum receipt.');
  const extra=path.join(engine,'unverified.dll');await fs.writeFile(extra,'not official');assert.throws(()=>verifyCompanionBundle(copy),/unexpected executable or file/);await fs.unlink(extra);checks.push('Extra DLLs/executables cannot enter the engine search directory unnoticed.');
  const licenseFile=path.join(copy,companionBundlePins.licenses[0].file),license=await fs.readFile(licenseFile);await fs.writeFile(licenseFile,Buffer.alloc(license.length,32));assert.throws(()=>verifyCompanionBundle(copy),/checksum mismatch/);checks.push('Required distribution license text is checksum verified.');
  const meta=JSON.parse(await fs.readFile('package.json','utf8'));assert.equal(meta.raichiBundledAi,true);assert.equal(meta.version,'2.0.0-preview.75');checks.push('Preview 75 declares its required bundled-AI policy in packaged metadata.');
  const {getConfig}=createRequire(import.meta.url)('app-builder-lib/out/util/config/config.js');
  const merged=await getConfig(process.cwd(),undefined,{extraResources:companionResourceOverrides(source)}),resources=merged.extraResources;
  assert.equal(resources.length,meta.build.extraResources.length+1);
  const resourceKey=row=>String(row.from)+'\0'+String(row.to),keys=resources.map(resourceKey);assert.equal(new Set(keys).size,keys.length);
  const destinations=resources.map(row=>String(row.to).replaceAll('\\','/').toLowerCase());assert.equal(new Set(destinations).size,destinations.length,'Every resource copy destination must be unique');
  for(const base of meta.build.extraResources)assert.equal(resources.filter(row=>resourceKey(row)===resourceKey(base)).length,1,base.to+' must be copied exactly once');
  assert.equal(resources.filter(row=>row.from===source&&row.to==='companion-ai').length,1);
  checks.push('The actual electron-builder getConfig merge preserves each base resource once and adds AI once without duplicate copy destinations.');
  const report={status:'PASS',checks:checks.length,passed:checks,sourceBundle:verified,scope:'Real pinned bundle integrity and isolated tamper rejection. No model inference, game launch, installer execution or network operation.'};await fs.writeFile('docs/BUNDLED_AI_PACKAGING_CHECKS.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{if(path.dirname(fixture)!==base||!path.basename(fixture).startsWith('companion-package-'))throw Error('Unexpected cleanup path.');await fs.rm(fixture,{recursive:true,force:true});}
