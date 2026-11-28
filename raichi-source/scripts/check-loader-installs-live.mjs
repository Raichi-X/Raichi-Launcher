import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const version=process.argv[2]??'26.2';
const loaders=process.argv[3]?.split(',').filter(value=>['forge','neoforge'].includes(value))??['forge','neoforge'];
if(!loaders.length)throw new Error('Choose Forge, NeoForge, or both.');
const linkedMinecraft=process.env.RAICHI_TEST_GAME_ROOT||path.join(process.env.APPDATA??'','.minecraft');
const sourceJar=path.join(linkedMinecraft,'versions',version,`${version}.jar`);
const runtime=version.startsWith('1.')?'java-runtime-delta':'java-runtime-epsilon';
const runtimeRoot=process.env.RAICHI_TEST_RUNTIME_ROOT||linkedMinecraft;
const javaPath=path.join(runtimeRoot,'runtime',runtime,'windows-x64',runtime,'bin','java.exe');
await build({stdin:{contents:"export * from './electron/game/launch';export * from './electron/repository';export * from './electron/catalog';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/loader-install-live-check.cjs'});
const {LaunchService,Repository,CatalogService,settingsFor}=createRequire(import.meta.url)('../dist-electron/loader-install-live-check.cjs');
const checksRoot=path.resolve('../checks');await fs.mkdir(checksRoot,{recursive:true});
const fixture=await fs.mkdtemp(path.join(checksRoot,'official-loader-install-'));
const results=[];
try{
  const sourceStat=await fs.stat(sourceJar);assert.ok(sourceStat.isFile(),'Verified local Minecraft client JAR is unavailable.');
  const javaStat=await fs.stat(javaPath);assert.ok(javaStat.isFile(),'Java 25 runtime is unavailable.');
  for(const loader of loaders){
    let repository,service;
    try{
      const lane=path.join(fixture,loader);
      repository=new Repository(path.join(lane,'workspace'),path.join(lane,'local'),path.join(lane,'roaming'),()=>{});
      await repository.initialize();await repository.chooseDirectory(linkedMinecraft);
      const catalog=new CatalogService(repository.directory,fetch);
      service=new LaunchService(repository,catalog,fetch,path.resolve('resources/client'),()=>{});
      const profile=await repository.create({name:`Isolated ${loader} ${version}`,version,loader,shared:false});
      const settings={...settingsFor(profile),javaPath};
      const signal=AbortSignal.timeout(180_000);
      const vanilla=await service.installer.resolveVanilla(version,signal);
      await service.installer.importClient(profile,sourceJar,signal);
      const stages=[];
      const selected=await service.installer.installPublishedLoader(profile,settings,javaPath,vanilla,signal,stage=>stages.push(stage),()=>{});
      const resolved=await service.installer.resolve(profile,{...settings,loaderVersion:selected},signal,vanilla);
      assert.ok(resolved.loader,`${loader} installer did not produce a usable Minecraft profile.`);
      const generated=resolved.loader.libraries.filter(row=>row.downloads?.artifact?.url==='');
      const missing=[];
      for(const row of generated){
        const libraryPath=String(row.downloads.artifact.path??'');
        if(!libraryPath||libraryPath.includes('..')){missing.push(row.name);continue;}
        try{await fs.access(path.join(service.installer.files.root,'libraries',libraryPath));}catch{missing.push(row.name);}
      }
      assert.deepEqual(missing,[],`${loader} generated game libraries are missing after install.`);
      results.push({version,loader,status:'PASS',loaderVersion:selected,profileId:resolved.loader.id,generatedLibraries:generated.length,installerStages:stages.length});
    }catch(error){
      results.push({version,loader,status:'FAIL',error:error instanceof Error?error.message:String(error)});
    }finally{service?.close();repository?.close();}
  }
  const keepFixture=process.env.RAICHI_KEEP_FIXTURE==='1';
  const report={checkedAt:new Date().toISOString(),version,results,fixture:keepFixture?fixture:'Disposable isolated R29 workspaces; removed after checks.',scope:'Runs the official Forge and NeoForge installers against an already verified local Minecraft client JAR; validates the generated profile and libraries in a temporary R29 cache. No Minecraft files or worlds are written.'};
  await fs.writeFile('docs/LOADER_INSTALL_LIVE_CHECKS.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
  if(results.some(row=>row.status!=='PASS'))process.exitCode=1;
  if(!keepFixture)await fs.rm(fixture,{recursive:true,force:true});
}finally{if(process.env.RAICHI_KEEP_FIXTURE!=='1')await fs.rm(fixture,{recursive:true,force:true});}
