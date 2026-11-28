import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {build} from 'esbuild';

const [root, cache, jdk21, java8, mixin] = process.argv.slice(2);
if (process.platform !== 'win32' || ![root, cache, jdk21, java8, mixin].every(p => p && path.isAbsolute(p))) {
  throw Error('Pass absolute Windows paths for the test output, verified game cache, JDK 21 directory, Java 8 executable and Fabric Mixin JAR.');
}
const run = promisify(execFile);
const fixture = await fs.mkdtemp(path.join(await fs.realpath(root), 'controls-live-'));
console.log('Disposable game settings test: ' + fixture);
const jar = path.join(fixture, 'raichi-keybind-fixture.jar');
const classes = path.join(fixture, 'classes');
await fs.mkdir(classes);
await run(path.join(jdk21, 'bin', 'javac.exe'), ['--release','8','-proc:none','-cp',mixin,'-d',classes,
  path.resolve('scripts/fixtures/LiveKeybindFixture.java')], {windowsHide:true});
await fs.writeFile(path.join(classes, 'fabric.mod.json'), JSON.stringify({
  schemaVersion:1, id:'raichi-keybind-fixture', version:'1.0.0', environment:'client', mixins:['keybind-fixture.mixins.json'],
}));
await fs.writeFile(path.join(classes, 'keybind-fixture.mixins.json'), JSON.stringify({
  required:true, minVersion:'0.8', package:'raichi.verification', compatibilityLevel:'JAVA_8', client:['LiveKeybindFixture'],
}));
await run(path.join(jdk21, 'bin', 'jar.exe'), ['cf',jar,'-C',classes,'.'], {windowsHide:true});
const backend = path.join(fixture, 'backend.cjs');
await build({
  stdin:{contents:"export * from './electron/game/launch';export * from './electron/catalog';export * from './electron/repository';",resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'cjs',outfile:backend,
});
const {LaunchService,CatalogService,Repository,defaultLaunchSettings} = createRequire(import.meta.url)(backend);
const repository = new Repository(path.join(fixture,'workspace'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});
await repository.initialize();
function service(){
  const instance=new LaunchService(repository,new CatalogService(repository.directory,fetch),fetch,()=>{},path.resolve('resources/client'));
  instance.installer.files.reuseRoots.push(cache);
  return instance;
}
let launcher=service();
let active;
const samples=[];
async function waitFor(check,message,timeout){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    const result=await check();
    if(result)return result;
    await delay(250);
  }
  throw Error(message);
}
async function addProfile(version,initial){
  const profile=await repository.create({name:'Keybind test '+version,version,loader:'fabric',shared:false,playerName:'RaichiKeybind',controls:'shared'});
  await fs.writeFile(path.join(profile.gameDirectory,'.raichi-controls-fixture'),'Disposable keybind verification\n',{flag:'wx'});
  await fs.writeFile(path.join(profile.gameDirectory,'options.txt'),'onboardAccessibility:false\npauseOnLostFocus:false\n'+initial,{flag:'wx'});
  await fs.mkdir(path.join(profile.gameDirectory,'mods'));
  await fs.copyFile(jar,path.join(profile.gameDirectory,'mods',path.basename(jar)));
  return profile;
}
async function launchProfile(profile,runtime,expected,replacement){
  const expectedKey='key.keyboard.'+expected;
  const savedKey='key.keyboard.'+replacement;
  const result=path.join(profile.gameDirectory,'raichi-controls-result.txt');
  await fs.rm(result,{force:true});
  await launcher.settings(profile.id,{
    ...defaultLaunchSettings,playerName:'RaichiKeybind',javaPath:runtime,memoryMb:1536,minMemoryMb:256,width:900,height:550,
    jvmArguments:['-Draichi.test.forward='+replacement],
  },false);
  active=await launcher.start({profileId:profile.id,mode:'local',playerName:'RaichiKeybind'});
  const state=()=>launcher.list().find(row=>row.id===active.id);
  const observed=await waitFor(async()=>{
    const row=state();
    const text=await fs.readFile(result,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(!text&&['failed','exited','canceled'].includes(row.state))throw Error(row.error??'Minecraft closed before it saved the test binding.');
    return text?.endsWith('\n')&&text.trim().split('\n');
  },'Minecraft never saved the test binding.',150000);
  assert.deepEqual(observed,[expectedKey,savedKey]);
  const savedOptions=await fs.readFile(path.join(profile.gameDirectory,'options.txt'),'utf8');
  assert.ok(savedOptions.split(/\r?\n/).includes('key_key.forward:'+savedKey),'Minecraft saved the key in options.txt');
  const finished=await waitFor(()=>!launcher.busyDirectory(profile.gameDirectory)&&state(),'Minecraft did not complete its clean exit.',30000);
  assert.equal(finished.state,'exited');
  assert.equal(finished.exitCode,0);
  samples.push({version:profile.version,loaded:expectedKey,saved:savedKey,exitCode:finished.exitCode,log:active.log});
  console.log(JSON.stringify(samples.at(-1)));
  active=undefined;
}
try{
  const current=await addProfile('1.21.11','key_key.forward:key.keyboard.i\n');
  const older=await addProfile('1.16.1','');
  const java21=path.join(jdk21,'bin','java.exe');
  await launchProfile(current,java21,'i','m');
  await launchProfile(older,java8,'m','g');
  launcher.close();
  launcher=service();
  await launchProfile(current,java21,'g','g');
  const report={status:'PASS',fixture,samples,scope:'Minecraft loaded and saved the key through its actual GameOptions class at title-screen initialization. Each JVM exited cleanly.'};
  await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}finally{
  if(active&&launcher.hasActiveSessions())await launcher.cancel(active.id).catch(()=>{});
  launcher.close();
  repository.close();
}
