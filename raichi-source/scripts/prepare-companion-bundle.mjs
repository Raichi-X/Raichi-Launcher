import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
const output=process.argv[2];
if(!output||!path.isAbsolute(output))throw Error('Choose an absolute folder for the bundled local AI.');
const compiled=path.resolve('../checks/companion-bundle-build.cjs');
await fs.mkdir(path.dirname(compiled),{recursive:true});
await build({entryPoints:['electron/companion-runtime.ts'],bundle:true,platform:'node',format:'cjs',outfile:compiled});
const {CompanionRuntime}=createRequire(import.meta.url)(compiled);
for(const quality of ['compact','balanced']){
  const runtime=new CompanionRuntime(output,fetch,()=>{},quality);
  let last=-1;
  try{await runtime.install(AbortSignal.timeout(60*60_000),progress=>{const percent=Math.floor(progress.received/progress.total*100);if(percent>=last+10||percent===100){console.log(`${quality}: ${progress.phase} · ${percent}%`);last=percent;}});}
  finally{runtime.close();}
}
console.log(JSON.stringify({status:'PASS',folder:output,models:['compact','balanced'],scope:'Pinned engine and model bytes verified; no inference run yet.'}));
