import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {build} from 'esbuild';

const [java,cache]=process.argv.slice(2);
if(!java||!cache||!path.isAbsolute(java)||!path.isAbsolute(cache))throw Error('Pass absolute paths to an installed Java 8 executable and the verified game cache.');
const verification=path.resolve('../verification');
const fixture=await fs.mkdtemp(path.join(verification,'fabric-1161-hooks-'));
const backend=path.join(fixture,'launch.cjs');
await build({stdin:{contents:"export * from './electron/game/launch';export * from './electron/catalog';export * from './electron/repository';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:backend});
const {LaunchService,CatalogService,Repository,defaultLaunchSettings}=createRequire(import.meta.url)(backend);
const repository=new Repository(path.join(fixture,'workspace'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});
const run=promisify(execFile);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(predicate,description,timeout){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    const value=await predicate();
    if(value)return value;
    await delay(250);
  }
  throw Error(description);
}

let launcher,session,report;
try{
  await repository.initialize();
  const profile=await repository.create({name:'1.16.1 Fabric hook test',version:'1.16.1',loader:'fabric',shared:false,playerName:'RaichiHookTest'});
  const marker=path.join(profile.gameDirectory,'hook-check.txt');
  const hook=label=>({
    enabled:true,executable:process.execPath,timeoutSeconds:10,continueOnFailure:false,
    args:['-e',`require('node:fs').appendFileSync(${JSON.stringify(marker)},${JSON.stringify(label+'\n')})`],
  });
  await fs.writeFile(path.join(profile.gameDirectory,'options.txt'),'pauseOnLostFocus:false\n',{flag:'wx'});
  const catalog=new CatalogService(repository.directory,fetch);
  launcher=new LaunchService(repository,catalog,fetch,()=>{},path.resolve('resources/client'));
  launcher.installer.files.reuseRoots.push(cache);
  await launcher.settings(profile.id,{
    ...defaultLaunchSettings,playerName:'RaichiHookTest',javaPath:java,memoryMb:1536,minMemoryMb:512,width:900,height:550,
    beforeLaunch:hook('before'),afterExit:hook('after'),
  },false);
  session=await launcher.start({profileId:profile.id,mode:'local',playerName:'RaichiHookTest'});
  const state=()=>launcher.list().find(row=>row.id===session.id);
  const observe=async(close=false)=>{
    const processId=state()?.pid;
    if(!processId)return '';
    const script=`$p=Get-Process -Id ${processId} -ErrorAction SilentlyContinue; if($p -and $p.MainWindowHandle -ne 0 -and $p.MainWindowTitle -like 'Minecraft*'){ Write-Output $p.MainWindowTitle; ${close?'[void]$p.CloseMainWindow();':''} }`;
    const {stdout}=await run('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:5000});
    return stdout.trim();
  };
  const title=await waitFor(async()=>{
    const row=state();
    if(['failed','exited','canceled'].includes(row.state))throw Error(row.error||'Minecraft exited before its window appeared.');
    if(!/Building game textures and audio|Minecraft is ready/.test(row.stage))return '';
    return observe();
  },'Minecraft 1.16.1 did not reach its game window.',120000);
  assert.match(title,/1\.16\.1/);
  assert.equal(await fs.readFile(marker,'utf8'),'before\n');
  assert.ok(await observe(true),'Close only the exact test process window.');
  const ended=await waitFor(()=>!launcher.busyDirectory(profile.gameDirectory)&&state(),'Minecraft or its after-exit hook did not finish.',25000);
  assert.equal(ended.state,'exited');
  assert.equal(await fs.readFile(marker,'utf8'),'before\nafter\n');
  report={status:'PASS',version:'1.16.1',loader:'fabric',title,log:session.log,scope:'Observed the window of the exact Minecraft JVM and verified both per-instance hooks. Toolscreen was not executed.'};
}catch(error){
  report={status:'FAIL',error:error.message,log:session?.log};
  process.exitCode=1;
}finally{
  if(session&&launcher){
    const state=launcher.list().find(row=>row.id===session.id);
    if(state&&!['failed','exited','canceled'].includes(state.state))await launcher.cancel(session.id).catch(()=>{});
  }
  launcher?.close();
  repository.close();
  await fs.writeFile(path.join(verification,'fabric-1161-hooks.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
