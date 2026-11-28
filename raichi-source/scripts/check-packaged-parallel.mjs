import {spawn,execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';

const [appDirectory,verificationRoot,cache,receiptFile] = process.argv.slice(2);
if(![appDirectory,verificationRoot,cache].every(value=>value&&path.isAbsolute(value)))throw Error('Pass absolute paths to the packaged app, test output, and a verified Minecraft cache.');
if(receiptFile&&!path.isAbsolute(receiptFile))throw Error('Pass an absolute path for the optional receipt.');
// Isolated release tests must not compete with or close a player's live game.
// On RAM-constrained Windows hosts this also avoids misleading JVM startup timeouts.
if(process.platform==='win32'){
  const powershell=path.join(process.env.WINDIR??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const {stdout}=await promisify(execFile)(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',
    "$os=Get-CimInstance Win32_OperatingSystem; $games=@(Get-Process java,javaw -ErrorAction SilentlyContinue|Where-Object {$_.MainWindowTitle -match 'Minecraft'}|Select-Object -ExpandProperty Id); @{activeMinecraft=$games;freeMB=[math]::Round($os.FreePhysicalMemory/1024)}|ConvertTo-Json -Compress"],{windowsHide:true,timeout:10000});
  const state=JSON.parse(stdout.trim());
  if(state.activeMinecraft?.length)throw Error('A Minecraft game is already open outside this test. Save and close it before running the three-instance release verification; no existing game will be closed by Raichi.');
  if(state.freeMB<1536)throw Error(`Only ${state.freeMB} MB physical RAM is free. Close unused applications and retry the three-instance release verification.`);
}
const binary=path.join(appDirectory,'Raichi R29 Preview.exe');
const archive=path.join(appDirectory,'resources','app.asar');
const sha=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex');
const [binarySha256,archiveSha256]=await Promise.all([sha(binary),sha(archive)]);
await fs.mkdir(verificationRoot,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verificationRoot,'parallel-normal-play-'));
const workspace=path.join(fixture,'workspace');
const env={...process.env,RAICHI_PREVIEW_DATA:workspace,RAICHI_PARALLEL_CACHE:cache,APPDATA:path.join(fixture,'roaming'),LOCALAPPDATA:path.join(fixture,'local')};
delete env.ELECTRON_RUN_AS_NODE;
console.log('Disposable Windows test: '+fixture);
await new Promise((resolve,reject)=>{
  // A hidden Windows launch inherits SW_HIDE and never exercises taskbar minimize.
  const child=spawn(binary,['--check-parallel-launch'],{env,windowsHide:false,stdio:['ignore','pipe','pipe']});
  for(const output of [child.stdout,child.stderr])output.on('data',chunk=>process.stdout.write(chunk));
  const timer=setTimeout(()=>{child.kill();reject(Error('The packaged parallel test timed out. Inspect '+fixture));},780_000);
  child.once('error',error=>{clearTimeout(timer);reject(error);});
  child.once('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Packaged parallel test exited '+code+'. Inspect '+fixture));});
});
const report=JSON.parse(await fs.readFile(path.join(workspace,'parallel-launch-packaged.json'),'utf8'));
if(report.result!=='PASS'||!report.minimized||!report.reopened||report.players?.length!==3||
  !report.normalPlay?.existingIndependent||!report.normalPlay?.sharedFolderIsolation||!report.normalPlay?.duplicateLocalNameBlocked||
  !report.normalPlay?.noDuplicateProfiles||!report.normalPlay?.minimizedEachLaunch||!report.normalPlay?.retainedSharedConfig||!report.normalPlay?.retainedOriginalWorld)throw Error('The real normal Play flow did not pass every check.');
if(await sha(binary)!==binarySha256||await sha(archive)!==archiveSha256)throw Error('The app changed during the test.');
const receipt={...report,binarySha256,archiveSha256,fixture};
await fs.writeFile(receiptFile??path.join(path.dirname(appDirectory),'PARALLEL_LAUNCH_CHECK.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(receipt,null,2));
