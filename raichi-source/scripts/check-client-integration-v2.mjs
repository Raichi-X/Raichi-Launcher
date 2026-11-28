import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const esbuild=await import(pathToFileURL(process.env.RAICHI_ESBUILD??require.resolve('esbuild')).href);
const fixtureRoot=path.resolve(process.env.RAICHI_VERIFY_ROOT??os.tmpdir());
await fs.mkdir(fixtureRoot,{recursive:true});const work=await fs.mkdtemp(path.join(fixtureRoot,'raichi-client-integration-'));
let checks=0;const check=(condition,label)=>{assert.ok(condition,label);checks++;};
const reject=async(fn,pattern)=>{await assert.rejects(fn,pattern);checks++;};
function crc32(data){let value=0xffffffff;for(const byte of data){value^=byte;for(let bit=0;bit<8;bit++)value=value&1?0xedb88320^(value>>>1):value>>>1;}return (value^0xffffffff)>>>0;}
function jar(id='raichi-client',version='test.1'){
  const name=Buffer.from('fabric.mod.json'),data=Buffer.from(JSON.stringify({schemaVersion:1,id,version,environment:'client',depends:{minecraft:'1.21.11',fabricloader:'>=0.18.0',java:'>=21'}}));
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt32LE(crc32(data),14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt32LE(crc32(data),16);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(data.length,24);directory.writeUInt16LE(name.length,28);
  const prefix=Buffer.concat([local,name,data]),central=Buffer.concat([directory,name]),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(prefix.length,16);return Buffer.concat([prefix,central,end]);
}
const digest=data=>createHash('sha256').update(data).digest('hex');
try{
  const compiled=path.join(work,'client.cjs');await esbuild.build({entryPoints:[path.join(root,'electron/game/client.ts')],bundle:true,platform:'node',format:'cjs',outfile:compiled,logLevel:'silent'});
  const {BundledClientStage}=require(compiled),resources=path.join(work,'resources'),state=path.join(work,'state'),game=path.join(work,'game'),mods=path.join(game,'mods');
  const payload=jar(),build={minecraft:'1.21.11',loader:'fabric',file:'fabric/1.21.11/raichi-client-1.21.11.jar',filename:'raichi-client-1.21.11.jar',sha256:digest(payload),clientVersion:'test.1',minimumLoader:'0.18.0',javaMajor:21,status:'startup-verified'};
  const registryModule=path.join(work,'registry.cjs');await esbuild.build({entryPoints:[path.join(root,'src/shared/client-builds.ts')],bundle:true,platform:'node',format:'cjs',outfile:registryModule,logLevel:'silent'});
  const {validateClientBuilds,loaderAtLeast,clientBuilds}=require(registryModule);
  check(validateClientBuilds({schema:1,builds:[build]}).length===1,'Registry accepts an exact complete build');
  for(const changed of [{file:'../escape.jar'},{sha256:'invalid'},{minimumLoader:'automatic'},{javaMajor:0},{loader:'quilt'},{status:'needs-gameplay-test'}]){assert.throws(()=>validateClientBuilds({schema:1,builds:[{...build,...changed}]}));checks++;}
  assert.throws(()=>validateClientBuilds({schema:1,builds:[build,build]}));checks++;
  check(!loaderAtLeast('0.18.0-beta.1','0.18.0'),'Prerelease loader cannot satisfy stable minimum');check(loaderAtLeast('0.18.1+build.2','0.18.0'),'Newer loader metadata satisfies minimum');
  for(const registered of clientBuilds){await new BundledClientStage(path.join(root,'resources/client'),state).verify(registered);checks++;}
  await fs.mkdir(path.dirname(path.join(resources,build.file)),{recursive:true});await fs.writeFile(path.join(resources,build.file),payload);await fs.mkdir(mods,{recursive:true});await fs.writeFile(path.join(mods,'third-party.jar'),'foreign mod');
  const stage=new BundledClientStage(resources,state,[build]),profile={id:'fixture',version:'1.21.11',loader:'fabric',gameDirectory:game,client:false},signal=new AbortController().signal;
  check(await stage.enabled(profile),'Supported legacy client:false profile defaults to automatic integration');
  check(!await stage.enabled({...profile,version:'1.21.10'}),'Adjacent version never selects the build');
  check(!await stage.enabled({...profile,loader:'quilt'}),'Other loader never selects the build');
  await stage.setEnabled(profile,false);check(!await stage.enabled(profile),'Explicit opt-out persists');await stage.setEnabled(profile,true);check(await stage.enabled(profile),'Opt-in restores integration');
  const launchModule=path.join(work,'launch.cjs');await esbuild.build({entryPoints:[path.join(root,'electron/game/launch.ts')],bundle:true,platform:'node',format:'cjs',outfile:launchModule,logLevel:'silent'});
  const {LaunchService}=require(launchModule),service=Object.create(LaunchService.prototype);let saved={...profile};
  service.active=new Map();service.client=stage;service.repository={profile:()=>saved,updateProfile:async(_id,patch)=>(saved={...saved,...patch})};
  const ordinarySettings={memoryMb:1024,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:'',playerName:'FixtureUser',jvmArguments:[]};
  await service.settings(profile.id,ordinarySettings,false);check(saved.client&&await stage.enabled(profile),'Actual identity/RAM settings caller with client:false cannot opt out');
  await service.setClientEnabled(profile.id,false);await service.settings(profile.id,ordinarySettings,false);check(!saved.client&&!await stage.enabled(profile),'Distinct explicit client toggle persists across ordinary settings saves');await service.setClientEnabled(profile.id,true);
  await reject(()=>stage.prepare(profile,'0.17.0',21,signal,true),/requires Fabric/);await reject(()=>stage.prepare(profile,'0.18.0',17,signal,true),/requires Fabric/);
  const bad=new BundledClientStage(resources,state,[{...build,sha256:'0'.repeat(64)}]);await reject(()=>bad.prepare(profile,'0.18.0',21,signal,true),/checksum/);
  check((await fs.readdir(mods)).join()==='third-party.jar','Rejected validation leaves mods untouched');
  const deployed=await stage.prepare(profile,'0.18.0',21,signal,true);check(deployed.enabled,'Registered client deploys');check(digest(await fs.readFile(path.join(mods,build.filename)))===build.sha256,'Deployed file matches bundled hash');check(await fs.readFile(path.join(mods,'third-party.jar'),'utf8')==='foreign mod','Third-party mod is unchanged');
  const nativeCopy=fs.copyFile,nativeWrite=fs.writeFile;
  let again;
  fs.copyFile=async()=>{throw Error('An unchanged verified client should not be staged again');};
  fs.writeFile=async()=>{throw Error('An unchanged verified client should not rewrite its deployment record');};
  try{again=await stage.prepare(profile,'0.19.0',21,signal,true);}
  finally{fs.copyFile=nativeCopy;fs.writeFile=nativeWrite;}
  check(again.enabled&&again.backups===0,'An unchanged verified client launches without a staging copy or deployment record rewrite');
  const interrupted=new AbortController(),nativeRename=fs.rename;
  fs.rename=async(from,to)=>{const result=await nativeRename(from,to);if(String(to).includes('raichi-client-backups'))interrupted.abort();return result;};
  try{await reject(()=>stage.prepare(profile,'',21,interrupted.signal,false),/abort/i);}finally{fs.rename=nativeRename;}
  check(digest(await fs.readFile(path.join(mods,build.filename)))===build.sha256,'Cancellation after backup rolls the active client back');
  await fs.writeFile(path.join(mods,'raichi-client-legacy.jar'),jar('raichi-client','old'));await fs.writeFile(path.join(mods,'raichi-client-other.jar'),jar('another-mod','old'));
  const migrated=await stage.prepare(profile,'0.18.0',21,signal,true);check(migrated.backups===1,'Embedded-ID-confirmed legacy Raichi JAR is backed up');check((await fs.readdir(mods)).includes('raichi-client-other.jar'),'Raichi-like filename with different embedded ID is preserved');
  const canceled=new AbortController();canceled.abort();await reject(()=>stage.prepare(profile,'0.18.0',21,canceled.signal,true),/abort/i);check((await fs.readdir(mods)).includes(build.filename),'Cancellation preserves the active client');
  await fs.writeFile(path.join(mods,build.filename),'user modified');await reject(()=>stage.prepare(profile,'0.18.0',21,signal,true),/changed outside/);check(await fs.readFile(path.join(mods,build.filename),'utf8')==='user modified','Modified managed files are never overwritten');
  await fs.writeFile(path.join(mods,build.filename),payload);const disabled=await stage.prepare({...profile,version:'1.20.4'},'',21,signal,false);check(!disabled.enabled&&!((await fs.readdir(mods)).includes(build.filename)),'Unsupported profile removes only managed active client into backups');check((await fs.readdir(mods)).includes('third-party.jar'),'Unsupported profile preserves third-party mods');
  await fs.writeFile(path.join(mods,build.filename),jar('another-mod'));await reject(()=>stage.prepare(profile,'0.18.0',21,signal,true),/different mod/);check((await fs.readFile(path.join(mods,build.filename))).equals(jar('another-mod')),'Filename collision is preserved');
  const source=await fs.readFile(path.join(root,'electron/game/launch.ts'),'utf8');check(source.includes('await this.client.prepare(profile,resolved.loaderVersion,java.major,signal,profile.client)'),'Preparation is wired into the actual launch pipeline');const preparation=source.indexOf('await this.client.prepare('),directSpawn=source.indexOf('const child=wrapped?.child??spawn('),wrapperSpawn=source.indexOf('await spawnWrappedGame({');check(preparation>=0&&directSpawn>preparation&&wrapperSpawn>preparation,'Client preparation completes before either direct or wrapped Java starts');check(!source.includes('client has been removed'),'Support status no longer claims client removal');
  const finalBuild=clientBuilds.find(row=>row.minecraft==='1.21.11'&&row.loader==='fabric');assert.ok(finalBuild,'The supported client build must be present in the verified registry');
  console.log(JSON.stringify({status:'PASS',checks,verifiedRealArtifacts:clientBuilds.length,clientVersion:finalBuild.clientVersion,nativeSha256:finalBuild.sha256,scope:'Registry schema; exact selection; real bundled artifacts when staged; explicit opt-out and actual settings caller; hash/identity; minimum Fabric/Java; auto-deployment before spawn; idempotence; legacy backup; modified-file/third-party preservation; cancellation/rollback; unsupported-profile cleanup. Deployment tests use isolated fixtures.'},null,2));
}finally{const resolved=path.resolve(work);if(!resolved.startsWith(fixtureRoot+path.sep)||!path.basename(resolved).startsWith('raichi-client-integration-'))throw new Error('Refusing cleanup outside the fixture directory.');await fs.rm(resolved,{recursive:true,force:true});}
