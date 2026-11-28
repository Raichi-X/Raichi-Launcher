import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {constants, promises as fs} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {promisify} from 'node:util';
import {build} from 'esbuild';
import {clientArtifactIdentity} from './client-artifact-policy.mjs';
import {baselineFeatures,requirePremiumParity} from './client-feature-parity.mjs';
import {calendarRelease,legacyRelease} from './native-version-policy.mjs';

const root=path.resolve(import.meta.dirname,'..');
const catalogUrl='https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const fabricMeta='https://meta.fabricmc.net/v2/versions';
const fabricApiMetadata='https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/maven-metadata.xml';
const registryPath=path.join(root,'src/shared/client-builds.json');
const resourcePath=path.join(root,'resources/client');
const require=createRequire(import.meta.url);
const run=promisify(execFile);
const readJson=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const validTarget=value=>typeof value==='string'&&/^[\w.+-]{1,80}$/.test(value)&&value!=='.'&&value!=='..';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

async function metadata(url){
  const reply=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!reply.ok)throw Error(`Official metadata returned HTTP ${reply.status} for ${url}.`);
  let size=0;
  const chunks=[];
  for await(const chunk of reply.body){
    size+=chunk.byteLength;
    if(size>8*1024*1024)throw Error('Official metadata exceeded the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function officialReleases(){
  const manifest=JSON.parse(await metadata(catalogUrl));
  if(!Array.isArray(manifest.versions)||!validTarget(manifest.latest?.release))throw Error('Mojang’s release catalog was incomplete.');
  const ids=[...new Set(manifest.versions.filter(row=>row?.type==='release'&&validTarget(row.id)).map(row=>row.id))];
  if(!ids.includes(manifest.latest.release))throw Error('Mojang’s latest release is missing from the release catalog.');
  return {latest:manifest.latest.release,ids};
}

async function sourceFor(minecraft){
  const exact=path.resolve(root,`../native-client-${minecraft}`);
  if(/^1\.21\.(?:6|7|8)$/.test(minecraft)){
    const project=path.resolve(root,'../native-client-1.21.9-candidate');
    if(await fs.access(path.join(project,'build-premium-family.mjs')).then(()=>true,()=>false))return {project,task:'premium-family'};
  }
  if(calendarRelease(minecraft)){
    const project=path.resolve(root,'../native-client-26.3');
    if(await fs.access(path.join(project,'build-family.mjs')).then(()=>true,()=>false))return {project,task:'family'};
  }
  if(legacyRelease(minecraft)){
    const project=path.resolve(root,'../native-client-1.16.1');
    if(await fs.access(path.join(project,'build-family.mjs')).then(()=>true,()=>false))return {project,task:'legacy-family'};
  }
  if(await fs.access(path.join(exact,'build.mjs')).then(()=>true,()=>false))return {project:exact,task:'adapter'};
  const projects=[
    {project:exact,task:/^26\./.test(minecraft)?'jar':'remapJar'},
    ...(/^1\.21\.(?:9|10|11)$/.test(minecraft)?[{
      project:path.resolve(root,minecraft==='1.21.9'?'../native-client-1.21.9-candidate':'../native-client'),task:'remapJar',
    }]:[]),
    ...(/^26\.\d+(?:\.\d+)?$/.test(minecraft)?[{project:path.resolve(root,'../native-client-26'),task:'jar'}]:[]),
  ];
  for(const project of projects){
    if(await fs.access(path.join(project.project,'build.gradle')).then(()=>true,()=>false))return project;
  }
}

async function discoverTarget(minecraft,registry,getFabricApi,rebuild=false,fabricGames){
  const current=registry.builds.find(row=>row.minecraft===minecraft&&row.loader==='fabric');
  if(current&&!rebuild)return {minecraft,status:'already-verified',clientVersion:current.clientVersion,featureScope:current.clientVersion.includes('premium')?'premium-catalog':'limited-client',fullParityClaim:false};
  const source=await sourceFor(minecraft);
  if(!source)return {minecraft,status:fabricGames&&!fabricGames.has(minecraft)?'no-official-fabric-target':'needs-source-adapter'};
  if(source.task==='legacy-family'){
    const [rawLoader,rawYarn]=await Promise.all([metadata(`${fabricMeta}/loader/${encodeURIComponent(minecraft)}`),metadata(`${fabricMeta}/yarn/${encodeURIComponent(minecraft)}`)]);
    const loaders=JSON.parse(rawLoader),mappings=JSON.parse(rawYarn);
    if(!Array.isArray(loaders)||!Array.isArray(mappings))throw Error('Fabric returned incomplete legacy metadata.');
    const loader=loaders.find(row=>row?.loader?.stable===true&&/^\d+\.\d+\.\d+$/.test(row.loader.version))?.loader.version;
    const yarn=mappings.filter(row=>row?.gameVersion===minecraft&&typeof row.version==='string'&&row.version.startsWith(minecraft+'+build.')&&/^1\.16(?:\.[1-5])?\+build\.\d+$/.test(row.version)&&Number.isSafeInteger(row.build)).sort((a,b)=>b.build-a.build)[0]?.version;
    const upstream={loader:loader??null,yarn:yarn??null};
    if(!loader||!yarn)return {minecraft,status:'waiting-for-fabric',upstream};
    return {minecraft,status:'candidate-ready-to-build',upstream,row:{minecraft,project:source.project,task:source.task,upstream}};
  }
  const [rawLoader,rawApi]=await Promise.all([
    metadata(`${fabricMeta}/loader/${encodeURIComponent(minecraft)}`),
    getFabricApi(),
  ]);
  const loaderRows=JSON.parse(rawLoader);
  if(!Array.isArray(loaderRows))throw Error('Fabric returned invalid loader metadata.');
  const loader=loaderRows.find(row=>row?.loader?.stable===true&&validTarget(row.loader.version))?.loader.version;
  const fabricApi=[...rawApi.matchAll(/<version>([^<]+)<\/version>/g)].map(match=>match[1])
    .findLast(version=>validTarget(version)&&version.endsWith('+'+minecraft)&&/^\d+\.\d+\.\d+\+/.test(version));
  const upstream={loader:loader??null,fabricApi:fabricApi??null};
  if(!upstream.loader||!upstream.fabricApi)return {minecraft,status:'waiting-for-fabric',upstream};
  const {project,task}=source;
  if(task==='adapter')return {minecraft,status:'candidate-ready-to-build',upstream,row:{minecraft,project,task}};
  if(task==='family'||task==='premium-family')return {minecraft,status:'candidate-ready-to-build',upstream,row:{minecraft,project,task,upstream}};
  const properties=await fs.readFile(path.join(project,'gradle.properties'),'utf8');
  const baseVersion=/^mod_version=([\w.+-]+)$/m.exec(properties)?.[1]?.replace(/-mc\d[\d.]*$/,'');
  if(!baseVersion)throw Error('The native source does not declare a client version.');
  return {minecraft,status:'candidate-ready-to-build',upstream,row:{minecraft,project,task,overrides:{
    minecraft_version:minecraft,loader_version:upstream.loader,fabric_version:upstream.fabricApi,mod_version:`${baseVersion}-mc${minecraft}`,
  }}};
}

async function matrixTools(output){
  const compiled=path.join(output,'client-matrix-tools.cjs');
  await build({
    stdin:{contents:"export {fabricMetadata,BundledClientStage} from './electron/game/client';export {validateClientBuilds,loaderAtLeast} from './src/shared/client-builds';",resolveDir:root},
    bundle:true,platform:'node',format:'cjs',outfile:compiled,logLevel:'silent',
  });
  return require(compiled);
}

async function candidate(file,minecraft,tools){
  const metadata=await tools.fabricMetadata(file);
  const javaMajor=/^>=\s*(\d+)$/.exec(metadata.depends?.java)?.[1];
  const minimumLoader=/^>=\s*([\w.+-]+)$/.exec(metadata.depends?.fabricloader)?.[1];
  if(metadata.id!=='raichi-client'||metadata.environment!=='client'||metadata.depends?.minecraft!=='='+minecraft||!javaMajor||!minimumLoader){
    throw Error(`The compiled JAR did not declare exact compatibility with Minecraft ${minecraft}.`);
  }
  return {
    minecraft,loader:'fabric',file,sha256:digest(await fs.readFile(file)),clientVersion:metadata.version,
    minimumLoader,javaMajor:Number(javaMajor),capabilities:metadata.custom?.raichiCapabilities??[],
  };
}

async function buildMatrix(rows,output){
  if(!Array.isArray(rows)||!rows.length)throw Error('Supply a nonempty array of native build projects.');
  const tools=await matrixTools(output);
  const seen=new Set();
  for(const row of rows){
    if(!validTarget(row.minecraft)||seen.has(row.minecraft)||typeof row.project!=='string'||!path.isAbsolute(row.project)
      ||(row.task!==undefined&&!['jar','remapJar','adapter','family','legacy-family','premium-family'].includes(row.task))){
      throw Error('Use unique Minecraft versions and absolute Gradle project paths.');
    }
    seen.add(row.minecraft);
  }
  const results=[];
  for(const row of rows){
    const stage=path.join(output,row.minecraft);
    await fs.mkdir(stage);
    const project=path.resolve(row.project);
    if(row.task==='premium-family'){
      try{
        if(project!==path.resolve(root,'../native-client-1.21.9-candidate'))throw Error('Unexpected premium adapter source.');
        const {loader,fabricApi}=row.upstream??{};
        const [gradle,cache,java]=['RAICHI_NATIVE_LEGACY_GRADLE','RAICHI_NATIVE_LEGACY_GRADLE_HOME','RAICHI_NATIVE_JAVA21_HOME'].map(name=>process.env[name]);
        if(![gradle,cache,java].every(value=>value&&path.isAbsolute(value)))throw Error('Set the Gradle and Java 21 toolchain paths.');
        const target=path.join(stage,'adapter');
        const logs=await run(process.execPath,[path.join(project,'build-premium-family.mjs'),row.minecraft,fabricApi??'',loader??'',gradle,cache,java,target],{cwd:project,windowsHide:true,timeout:660000,maxBuffer:8*1024*1024});
        await fs.writeFile(path.join(stage,'build.log'),logs.stdout+'\n'+logs.stderr);
        const destination=path.join(stage,`raichi-client-${row.minecraft}.jar`);
        await fs.copyFile(path.join(target,path.basename(destination)),destination,constants.COPYFILE_EXCL);
        results.push({...await candidate(destination,row.minecraft,tools),status:'needs-gameplay-test'});
      }catch(error){
        await fs.appendFile(path.join(stage,'build.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));
        results.push({minecraft:row.minecraft,status:'failed',log:path.join(stage,'build.log')});
      }
      continue;
    }
    if(row.task==='legacy-family'){
      try{
        if(project!==path.resolve(root,'../native-client-1.16.1'))throw Error('Unexpected legacy adapter source.');
        const {loader,yarn}=row.upstream??{};
        const [gradle,cache,java]=['RAICHI_NATIVE_LEGACY_GRADLE','RAICHI_NATIVE_LEGACY_GRADLE_HOME','RAICHI_NATIVE_JAVA21_HOME'].map(name=>process.env[name]);
        if(![gradle,cache,java].every(value=>value&&path.isAbsolute(value)))throw Error('Set RAICHI_NATIVE_LEGACY_GRADLE, RAICHI_NATIVE_LEGACY_GRADLE_HOME and RAICHI_NATIVE_JAVA21_HOME.');
        const target=path.join(stage,'adapter');
        const logs=await run(process.execPath,[path.join(project,'build-family.mjs'),row.minecraft,yarn??'',loader??'',gradle,cache,java,target],{cwd:project,windowsHide:true,timeout:540000,maxBuffer:4*1024*1024});
        await fs.writeFile(path.join(stage,'build.log'),logs.stdout+'\n'+logs.stderr);
        const destination=path.join(stage,`raichi-client-${row.minecraft}.jar`);
        await fs.copyFile(path.join(target,path.basename(destination)),destination,constants.COPYFILE_EXCL);
        const item=await candidate(destination,row.minecraft,tools),verificationDirectory=path.join(stage,'verification');
        const verifier=await run(process.execPath,[path.join(project,'build-verification.mjs'),row.minecraft,yarn??'',loader??'',gradle,cache,java,verificationDirectory,destination,item.clientVersion],{cwd:project,windowsHide:true,timeout:360000,maxBuffer:4*1024*1024});
        await fs.appendFile(path.join(stage,'build.log'),verifier.stdout+'\n'+verifier.stderr);
        results.push({...item,status:'needs-gameplay-test',verificationDirectory});
      }catch(error){
        await fs.appendFile(path.join(stage,'build.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));
        results.push({minecraft:row.minecraft,status:'failed',log:path.join(stage,'build.log')});
      }
      continue;
    }
    if(row.task==='family'){
      try{
        if(project!==path.resolve(root,'../native-client-26.3'))throw Error('Unexpected shared adapter source.');
        const {loader,fabricApi}=row.upstream??{};
        const [jdk,cache]=['RAICHI_NATIVE_JAVA25_BIN','RAICHI_NATIVE_GAME_CACHE'].map(name=>process.env[name]);
        if(![jdk,cache].every(value=>value&&path.isAbsolute(value)))throw Error('Set RAICHI_NATIVE_JAVA25_BIN and RAICHI_NATIVE_GAME_CACHE.');
        const target=path.join(stage,'adapter');
        const logs=await run(process.execPath,[path.join(project,'build-family.mjs'),row.minecraft,jdk,cache,target,fabricApi??'',loader??'','--verification'],{
          cwd:project,windowsHide:true,timeout:360000,maxBuffer:4*1024*1024,
        });
        await fs.writeFile(path.join(stage,'build.log'),logs.stdout+'\n'+logs.stderr);
        const destination=path.join(stage,`raichi-client-${row.minecraft}.jar`);
        await fs.copyFile(path.join(target,path.basename(destination)),destination,constants.COPYFILE_EXCL);
        results.push({...await candidate(destination,row.minecraft,tools),status:'needs-gameplay-test',verificationDirectory:target});
      }catch(error){
        await fs.appendFile(path.join(stage,'build.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));
        results.push({minecraft:row.minecraft,status:'failed',log:path.join(stage,'build.log')});
      }
      continue;
    }
    if(row.task==='adapter'){
      try{
        const exact=path.resolve(root,`../native-client-${row.minecraft}`);
        if(project!==exact)throw Error('Use the checked-in native adapter for this exact version.');
        const inputs=['RAICHI_NATIVE_JAVA25_BIN','RAICHI_NATIVE_GAME_CACHE','RAICHI_NATIVE_FABRIC_LOADER_JAR'];
        const [jdk,cache,loader]=inputs.map(name=>process.env[name]);
        if(![jdk,cache,loader].every(value=>value&&path.isAbsolute(value)))throw Error('Set absolute paths for '+inputs.join(', ')+'.');
        const minecraft=path.join(cache,'versions',row.minecraft,row.minecraft+'.jar'),target=path.join(stage,'adapter');
        const logs=await run(process.execPath,[path.join(project,'build.mjs'),jdk,minecraft,path.join(cache,'libraries'),loader,target],{
          cwd:project,windowsHide:true,timeout:240000,maxBuffer:4*1024*1024,
        });
        await fs.writeFile(path.join(stage,'build.log'),logs.stdout+'\n'+logs.stderr);
        const destination=path.join(stage,`raichi-client-${row.minecraft}.jar`);
        await fs.copyFile(path.join(target,path.basename(destination)),destination,constants.COPYFILE_EXCL);
        results.push({...await candidate(destination,row.minecraft,tools),status:'needs-gameplay-test'});
      }catch(error){
        await fs.appendFile(path.join(stage,'build.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));
        results.push({minecraft:row.minecraft,status:'failed',log:path.join(stage,'build.log')});
      }
      continue;
    }
    const options=['--no-daemon','--console=plain','clean',row.task??'remapJar'];
    if(row.overrides){
      const keys=['minecraft_version','loader_version','fabric_version','mod_version'];
      for(const [key,value] of Object.entries(row.overrides)){
        if(!keys.includes(key)||!validTarget(value))throw Error(`Invalid Gradle override for ${row.minecraft}.`);
        options.push(`-P${key}=${value}`);
      }
      if(row.overrides.minecraft_version&&row.overrides.minecraft_version!==row.minecraft)throw Error('The build override must match the matrix version.');
    }
    if(process.argv.includes('--offline'))options.unshift('--offline');
    const env={...process.env};
    if(row.javaHome){
      if(!path.isAbsolute(row.javaHome))throw Error('The Java home must be absolute.');
      env.JAVA_HOME=row.javaHome;
    }
    try{
      const javaName=process.platform==='win32'?'java.exe':'java';
      const executable=env.JAVA_HOME?path.join(env.JAVA_HOME,'bin',javaName):javaName;
      const wrapper=path.join(project,'gradle/wrapper/gradle-wrapper.jar');
      const args=['-cp',wrapper,'org.gradle.wrapper.GradleWrapperMain',...options];
      const logs=await run(executable,args,{cwd:project,env,windowsHide:true,timeout:240000,maxBuffer:4*1024*1024});
      await fs.writeFile(path.join(stage,'build.log'),logs.stdout+'\n'+logs.stderr);
      const jars=(await fs.readdir(path.join(project,'build/libs'))).filter(name=>name.startsWith('raichi-client-')&&name.endsWith('.jar')&&!/-dev(?:-sources)?\.jar$|-sources\.jar$/.test(name));
      const selected=[];
      for(const jar of jars){
        const file=path.join(project,'build/libs',jar);
        try{
          const details=await candidate(file,row.minecraft,tools);
          if(!row.overrides?.mod_version||details.clientVersion===row.overrides.mod_version)selected.push(details);
        }catch{}
      }
      if(selected.length!==1)throw Error(`Expected one remapped JAR for Minecraft ${row.minecraft}; found ${selected.length}.`);
      const destination=path.join(stage,`raichi-client-${row.minecraft}.jar`);
      await fs.copyFile(selected[0].file,destination,constants.COPYFILE_EXCL);
      results.push({...selected[0],file:destination,status:'needs-gameplay-test'});
    }catch(error){
      await fs.appendFile(path.join(stage,'build.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));
      results.push({minecraft:row.minecraft,status:'failed',log:path.join(stage,'build.log')});
    }
  }
  return results;
}

async function verifiedRegistry(receiptPaths,output,allowReplacement=false,requireFullClient=false){
  const tools=await matrixTools(output);
  const featureBaseline=requireFullClient?await baselineFeatures():undefined;
  const bundled=await readJson(registryPath);
  const verified=new Map(bundled.builds.map(row=>[row.minecraft,row]));
  const resources=path.join(output,'resources');
  for(const row of bundled.builds){
    const source=path.join(resourcePath,row.file);
    const destination=path.join(resources,row.file);
    await fs.mkdir(path.dirname(destination),{recursive:true});
    await fs.copyFile(source,destination,constants.COPYFILE_EXCL);
  }
  for(const receiptPath of receiptPaths){
    const receipt=await readJson(receiptPath);
    if(!validTarget(receipt.minecraft)||!path.isAbsolute(receipt.artifact??'')||receipt.status!=='PASS'||receipt.native?.status!=='PASS'
      ||!Array.isArray(receipt.native.assertions)||!receipt.native.assertions.length||receipt.session?.state!=='exited'||receipt.session?.exitCode!==0){
      throw Error(`This receipt does not prove a completed in-game check: ${receiptPath}`);
    }
    const item=await candidate(receipt.artifact,receipt.minecraft,tools);
    if(item.sha256!==receipt.sha256||item.clientVersion!==receipt.native.nativeVersion||!tools.loaderAtLeast(receipt.loaderVersion??'',item.minimumLoader)){
      throw Error(`The gameplay receipt does not match the exact client artifact: ${receiptPath}`);
    }
    const previous=verified.get(item.minecraft);
    const {file,filename,unchanged}=clientArtifactIdentity(item,previous,allowReplacement);
    if(unchanged)continue;
    if(featureBaseline)requirePremiumParity(featureBaseline,receipt.premiumParity,item);
    const destination=path.join(resources,file);
    {
      await fs.mkdir(path.dirname(destination),{recursive:true});
      await fs.copyFile(item.file,destination,constants.COPYFILE_EXCL);
    }
    verified.set(item.minecraft,{...item,file,filename,status:'startup-verified'});
  }
  const registry={schema:1,builds:[...verified.values()]};
  const stage=new tools.BundledClientStage(resources,output,tools.validateClientBuilds(registry));
  for(const row of registry.builds)await stage.verify(row);
  await fs.writeFile(path.join(output,'client-builds.json'),JSON.stringify(registry,null,2)+'\n',{flag:'wx'});
  return registry.builds.map(({minecraft,loader,sha256})=>({minecraft,loader,sha256}));
}

async function promote(output,receiptPaths,allowReplacement=false){
  if(!receiptPaths.length)throw Error('Provide at least one passing gameplay receipt.');
  const lock=await fs.open(registryPath+'.promotion-lock','wx');
  try{return await promoteLocked(output,receiptPaths,allowReplacement);}
  finally{
    await lock.close();
    await fs.rm(registryPath+'.promotion-lock',{force:true});
  }
}

async function promoteLocked(output,receiptPaths,allowReplacement=false){
  const previous=await fs.readFile(registryPath,'utf8');
  // Full premium parity is mandatory for new public ports. Startup-only builds
  // may be staged for development, but cannot enter the public client registry.
  const builds=await verifiedRegistry(receiptPaths,output,allowReplacement,true);
  const stagedRegistry=path.join(output,'client-builds.json');
  const next=await fs.readFile(stagedRegistry,'utf8');
  const known=new Set(JSON.parse(previous).builds.map(row=>row.file));
  const additions=JSON.parse(next).builds.filter(row=>!known.has(row.file));
  if(!additions.length)return builds;
  await fs.writeFile(path.join(output,'previous-client-builds.json'),previous,{flag:'wx'});
  const pending=registryPath+'.'+process.pid+'.pending';
  const written=[];
  try{
    for(const row of additions){
      const destination=path.join(resourcePath,row.file);
      await fs.mkdir(path.dirname(destination),{recursive:true});
      try{
        await fs.copyFile(path.join(output,'resources',row.file),destination,constants.COPYFILE_EXCL);
        written.push(destination);
      }catch(error){
        if(error.code!=='EEXIST'||digest(await fs.readFile(destination))!==row.sha256)throw error;
      }
    }
    await fs.writeFile(pending,next,{flag:'wx'});
    if(await fs.readFile(registryPath,'utf8')!==previous)throw Error('The client registry changed during promotion. Retry from a fresh staging directory.');
    await fs.rename(pending,registryPath);
  }catch(error){
    const active=new Set((await readJson(registryPath)).builds.map(row=>path.join(resourcePath,row.file)));
    await Promise.all(written.filter(file=>!active.has(file)).map(file=>fs.rm(file,{force:true})));
    throw error;
  }finally{await fs.rm(pending,{force:true});}
  // The previous registry and its exact JARs already exist in the staging output.
  // Remove only superseded, unchanged copies after the new registry is committed.
  const active=new Set(JSON.parse(next).builds.map(row=>row.file));
  for(const row of JSON.parse(previous).builds.filter(row=>!active.has(row.file))){
    const oldFile=path.resolve(resourcePath,row.file),archived=path.resolve(output,'resources',row.file);
    if(!oldFile.startsWith(resourcePath+path.sep))throw Error('Unexpected superseded client path.');
    const stat=await fs.lstat(oldFile).catch(()=>null);
    if(stat?.isFile()&&!stat.isSymbolicLink()&&digest(await fs.readFile(oldFile))===row.sha256&&digest(await fs.readFile(archived))===row.sha256){
      await fs.unlink(oldFile).catch(error=>console.warn('Retained superseded client copy: '+error.message));
    }
  }
  return builds;
}

const [, , command, outputValue, ...inputs]=process.argv;
if(!['catalog','discover','prepare','scan','build','stage','promote'].includes(command)||!outputValue||!path.isAbsolute(outputValue)){
  throw Error('Usage: node scripts/client-release-matrix.mjs catalog|discover|prepare|scan|build|stage|promote <new absolute output folder> [release ID, matrix JSON or gameplay receipt paths]');
}
const output=path.resolve(outputValue);
await fs.mkdir(output);
let report;
if(command==='catalog'){
  const {ids,latest}=await officialReleases();
  const registry=await readJson(registryPath);
  const ready=new Set(registry.builds.filter(row=>row.loader==='fabric').map(row=>row.minecraft));
  report={latest,releaseCount:ids.length,verified:ids.filter(id=>ready.has(id)),withoutVerifiedClient:ids.filter(id=>!ready.has(id))};
}else if(command==='discover'||command==='prepare'||command==='scan'){
  const {ids,latest}=await officialReleases(),registry=await readJson(registryPath);
  let apiRequest;
  const getFabricApi=()=>apiRequest??=metadata(fabricApiMetadata);
  if(command==='scan'){
    // The catalog includes versions that predate Fabric. Distinguish the official
    // Fabric catalog from Raichi's remaining native adapter work.
    const fabricGames=await metadata(`${fabricMeta}/game`).then(raw=>{
      const entries=JSON.parse(raw);if(!Array.isArray(entries)||entries.length===0)throw Error('Invalid Fabric game catalog');
      return new Set(entries.map(row=>row.version).filter(validTarget));
    }).catch(()=>undefined);
    const targets=[];
    for(const minecraft of ids){
      try{targets.push(await discoverTarget(minecraft,registry,getFabricApi,false,fabricGames));}
      catch(error){targets.push({minecraft,status:'could-not-check',error:error.message});}
    }
    const rows=targets.flatMap(target=>target.row?[target.row]:[]);
    await fs.writeFile(path.join(output,'matrix.json'),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});
    report={latest,releaseCount:ids.length,targets};
    if(inputs.includes('--build')&&rows.length){
      report.candidates=await buildMatrix(rows,output);
      if(report.candidates.some(row=>row.status==='failed'))process.exitCode=1;
    }
  }else{
    const minecraft=inputs.find(input=>!input.startsWith('--'))??latest;
    if(!ids.includes(minecraft))throw Error('Choose an exact official Minecraft release.');
    report=await discoverTarget(minecraft,registry,getFabricApi,inputs.includes('--rebuild'));
  }
  if(report.row){
    await fs.writeFile(path.join(output,'matrix.json'),JSON.stringify([report.row],null,2)+'\n',{flag:'wx'});
    if(command==='prepare'){
      report.targets=await buildMatrix([report.row],output);
      report.status=report.targets[0].status;
      if(report.status==='failed')process.exitCode=1;
    }
  }
}else if(command==='build'){
  report={targets:await buildMatrix(await readJson(inputs[0]),output)};
  if(report.targets.some(row=>row.status==='failed'))process.exitCode=1;
}else{
  const allowReplacement=inputs.includes('--replace-verified'),receipts=inputs.filter(value=>value!=='--replace-verified');
  report={builds:await (command==='promote'?promote(output,receipts,allowReplacement):verifiedRegistry(receipts,output,allowReplacement))};
}
await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const coverage=command==='scan'?report.targets.reduce((counts,{status})=>({...counts,[status]:(counts[status]??0)+1}),{}):undefined;
console.log(JSON.stringify({command,output,latest:report.latest,releaseCount:report.releaseCount,verified:report.verified,
  coverage,targets:command==='scan'?undefined:report.targets,candidates:report.candidates,builds:report.builds,
  minecraft:report.minecraft,status:report.status,upstream:report.upstream},null,2));
