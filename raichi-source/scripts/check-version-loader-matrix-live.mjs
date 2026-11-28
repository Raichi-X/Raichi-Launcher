import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const versions=['1.21.6','1.21.7','1.21.8','1.21.9','1.21.10','1.21.11','26.1','26.1.1','26.1.2','26.2','26.3','26.4-snapshot-3'];
const loaders=['vanilla','fabric','forge','quilt','neoforge'];
await build({stdin:{contents:"export * from './electron/game/launch';export * from './electron/repository';export * from './electron/catalog';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/version-loader-live-check.cjs'});
const {LaunchService,Repository,CatalogService}=createRequire(import.meta.url)('../dist-electron/version-loader-live-check.cjs');
const fixture=await fs.mkdtemp(path.resolve('checks/version-loader-matrix-'));
const repository=new Repository(path.join(fixture,'workspace'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});
await repository.initialize();
const linkedMinecraft=process.env.APPDATA?path.join(process.env.APPDATA,'.minecraft'):'';
try{if(linkedMinecraft&&(await fs.stat(linkedMinecraft)).isDirectory())await repository.chooseDirectory(linkedMinecraft);}catch{/* Keep the empty fixture when no standard Minecraft folder exists. */}
const catalog=new CatalogService(repository.directory,fetch);
const service=new LaunchService(repository,catalog,fetch,()=>{},path.resolve('resources/client'));
// Include the active R29 cache as a read-only reuse root. The temp repository
// otherwise sees .minecraft but misses valid client JARs already downloaded
// by the current R29 installation (for example 26.3).
const activeR29Cache=process.env.APPDATA?path.join(process.env.APPDATA,'RaichiReferenceRebuild','minecraft'):'';
if(activeR29Cache&&(await fs.stat(activeR29Cache).then(()=>true,()=>false)))service.installer.files.reuseRoots.push(activeR29Cache);
const results=[];
for(const version of versions){
  for(const loader of loaders){
    try{results.push(await service.checkSupport(version,loader));}
    catch(error){results.push({version,loader,loaderStatus:'could-not-check',loaderMessage:error instanceof Error?error.message:String(error),clientStatus:'not-available',clientMessage:'Client readiness could not be checked.',gameFilesReady:false,gameFilesMessage:'Game file readiness could not be checked.'});}
  }
  console.log(`Checked Minecraft ${version} (${loaders.length} loaders)`);
}
const counts={};for(const row of results)counts[row.loaderStatus]=(counts[row.loaderStatus]??0)+1;
const report={checkedAt:new Date().toISOString(),linkedMinecraftChecked:repository.snapshot().preferences.linkedDirectory===linkedMinecraft,activeR29CacheChecked:Boolean(activeR29Cache&&service.installer.files.reuseRoots.includes(activeR29Cache)),fixture:'Disposable; removed after report generation.',scope:'Official catalog and local readiness preflight only. Reads verified client JARs and installed loader profiles from the selected .minecraft folder and active R29 cache; no player files are modified. This does not download original Minecraft client JARs, install missing loaders, build unregistered client adapters, or launch Minecraft.',versions,loaders,counts,results};
await fs.writeFile('docs/VERSION_LOADER_MATRIX_LIVE.json',JSON.stringify(report,null,2));
repository.close();service.close();
await fs.rm(fixture,{recursive:true,force:true});
console.log(JSON.stringify({result:'COMPLETE',fixture:'Disposable; removed',counts,report:'docs/VERSION_LOADER_MATRIX_LIVE.json',scope:report.scope},null,2));
