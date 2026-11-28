import assert from 'node:assert/strict';
import path from 'node:path';
import {promises as fs} from 'node:fs';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const fixture=await fs.mkdtemp(path.resolve('../verification/toolscreen-release-'));
const compiled=path.join(fixture,'release.cjs');
await build({entryPoints:['electron/tool-screen-release.ts'],outfile:compiled,bundle:true,platform:'node',format:'cjs',logLevel:'silent'});
const {downloadToolscreenInstaller,verifyToolscreenInstaller,toolscreenRelease}=createRequire(import.meta.url)(compiled);
const input=process.argv[2];
const bad=path.join(fixture,'unrelated.exe');
await fs.writeFile(bad,'not the official installer');
await assert.rejects(verifyToolscreenInstaller(bad),/published .* size/);
const wrongDigest=path.join(fixture,'wrong-digest.exe');
const file=await fs.open(wrongDigest,'wx');
try{await file.truncate(toolscreenRelease.assets['.exe'].bytes);}finally{await file.close();}
await assert.rejects(verifyToolscreenInstaller(wrongDigest),/does not match the official/);
await fs.unlink(wrongDigest);
const rejected=path.join(fixture,'rejected.exe');
await assert.rejects(downloadToolscreenInstaller(rejected,'.exe',async()=>new Response('corrupt')),/failed verification/);
await assert.rejects(fs.stat(rejected),{code:'ENOENT'});
let original;
if(input){
  original=await verifyToolscreenInstaller(input);
  const kind=path.extname(input).toLowerCase();
  const output=path.join(fixture,'verified'+kind);
  const asset=await fs.readFile(input);
  const fetcher=async(url)=>{
    assert.match(url,/^https:\/\/github\.com\/jojoe77777\/Toolscreen\/releases\/download\/v1\.5\.2\//);
    return new Response(asset);
  };
  assert.equal((await downloadToolscreenInstaller(output,kind,fetcher)).sha256,original.sha256);
  await assert.rejects(downloadToolscreenInstaller(output,kind,fetcher),/already exists/);
  assert.equal((await verifyToolscreenInstaller(output)).sha256,original.sha256);
  await fs.unlink(output);
}
assert.ok(!(await fs.readdir(fixture)).some(name=>name.endsWith('.download')));
const report={status:'PASS',officialAssetVerified:Boolean(original),scope:'Verifier and download pipeline exercised with the official asset bytes. Rejected downloads leave no executable or staging file, and the downloader preserves an existing destination.'};
await fs.writeFile(path.resolve('../verification/toolscreen-release.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
