import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
await build({entryPoints:['electron/catalog.ts'],bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/catalog-check.cjs'});
const {CatalogService}=createRequire(import.meta.url)('../dist-electron/catalog-check.cjs');
const directory=await fs.mkdtemp(path.resolve('../checks/reference-catalog-live-'));
try{
  const catalog=await new CatalogService(directory).versions();
  if(catalog.cached||!catalog.versions.length)throw new Error('The live catalog was not fetched.');
  const result={result:'PASS',source:'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',versions:catalog.versions.length,latest:catalog.latest,checked:new Date().toISOString(),scope:'Real public Mojang catalog request and schema validation. Does not download or launch Minecraft.'};
  await fs.writeFile('docs/CATALOG_LIVE_CHECK.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}catch(error){const result={result:'UNAVAILABLE',error:error.message,checked:new Date().toISOString(),scope:'Public catalog request only. Offline cache logic is covered by isolated checks.'};await fs.writeFile('docs/CATALOG_LIVE_CHECK.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));process.exitCode=1;}
