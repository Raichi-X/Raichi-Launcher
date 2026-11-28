import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
await build({entryPoints:['src/shared/client-builds.ts'],bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/client-builds-check.cjs'});
const {clientBuilds,clientBuildFor,clientBuildMessage,loaderAtLeast}=createRequire(import.meta.url)('../dist-electron/client-builds-check.cjs');
let checks=0;const check=(fn)=>{fn();checks++;};
for(const artifact of clientBuilds){
  check(()=>assert.equal(clientBuildFor({version:artifact.minecraft,loader:artifact.loader}).sha256,artifact.sha256));
  check(()=>assert.match(artifact.file,/^[\w.+-]+\/[\w.+-]+\/[\w.+-]+\.jar$/));
  const payload=await fs.readFile(path.resolve('resources/client',artifact.file));
  check(()=>assert.equal(createHash('sha256').update(payload).digest('hex'),artifact.sha256));
}
for(const version of ['26.3','26.4-snapshot-3','1.21.10','1.21.8','1.21.1','1.20.4','1.19.4','1.18.2','1.16.5','1.14','1.12.2','1.8.9','1.7.10']){
  if(clientBuilds.some(artifact=>artifact.minecraft===version&&artifact.loader==='fabric'))continue;
  check(()=>assert.equal(clientBuildFor({version,loader:'fabric'}),undefined));
  check(()=>assert.ok(clientBuildMessage({version,loader:'fabric'}).includes(version)));
}
for(const loader of ['vanilla','quilt','forge','neoforge'])check(()=>assert.equal(clientBuildFor({version:'1.21.11',loader}),undefined));
check(()=>assert.equal(loaderAtLeast('0.18.0','0.18.0'),true));
check(()=>assert.equal(loaderAtLeast('0.19.5','0.18.0'),true));
check(()=>assert.equal(loaderAtLeast('0.17.4','0.18.0'),false));
check(()=>assert.equal(loaderAtLeast('1.0','0.18.0'),true));
check(()=>assert.equal(loaderAtLeast('automatic','0.18.0'),false));
const report={status:'PASS',checks,artifacts:clientBuilds.length,scope:'Exact version and loader selection; bundled checksum; minimum loader comparison. Additional ports remain pending and cannot be selected as playable artifacts.'};
await fs.writeFile('docs/CLIENT_BUILD_CHECKS.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
