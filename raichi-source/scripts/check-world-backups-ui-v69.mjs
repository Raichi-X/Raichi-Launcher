import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const verification=path.resolve('../verification');await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'world-backups-ui-'));
const screenshots=path.join(verification,'world-backups-ui-v69');await fs.mkdir(screenshots,{recursive:true});
const renderer=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProfileDetails} from './src/pages/Profiles';
import {actions} from './src/state/workspace';
const profile={id:'backup-profile',name:'Survival',version:'1.21.11',loader:'fabric',group:'Minecraft',favorite:false,gameDirectory:'C:\IsolatedFixture\.minecraft',folderName:'fixture',source:'new',client:true,playtime:0,shareContent:true,launch:{memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:'',playerName:'FixturePlayer',jvmArguments:[]}};
const workspace={profiles:[profile],preferences:{homeProfileId:profile.id,linkedDirectory:profile.gameDirectory},revision:0,runtime:{version:'fixture',home:'fixture',legacyDetected:false}};
const entry=name=>({id:name,name,size:4096,modified:'2026-10-23T12:00:00.000Z',directory:true,enabled:true});
let policies=[],settingsFail=false,deleteFail=false,holdSettings=false,holdDelete=false,releaseSettings,releaseDelete;
let worlds=[entry('Alpine')],backups=[],createFails=false,listFails=false,restoreFails=false,holdCreate=false,holdRestore=false,releaseCreate,releaseRestore;
const calls=[],passed=[];
const check=(condition,message)=>{if(!condition)throw new Error(message);passed.push(message);};
window.raichi={onWorkspaceChanged:()=>()=>{},onLaunchChanged:()=>()=>{},request:async(channel,input)=>{
  calls.push({channel,input});
  try{
    let value;
    switch(channel){
      case 'workspace:get':value=structuredClone(workspace);break;
      case 'launch:list':value=[];break;
      case 'content:list':value=input.kind==='saves'?[...worlds,{id:'readme.txt',name:'readme.txt',size:20,modified:'2026-10-23T12:00:00.000Z',directory:false,enabled:true}]:[];break;
      case 'content:icons':value={};break;
      case 'content:import':value={imported:1,skipped:0,warnings:[]};break;
      case 'worldBackups:create':
        if(createFails)throw new Error('Snapshot fixture could not read the world');
        if(holdCreate)await new Promise(resolve=>releaseCreate=resolve);
        value={id:'backup-'+(backups.length+1),worldId:input.worldId,name:input.worldId,created:'2026-10-23T12:00:00.000Z',files:84,bytes:2359296};backups.push(value);break;
      case 'worldBackups:automation':value={policies:structuredClone(policies),status:[]};break;
      case 'worldBackups:configure':
        if(settingsFail)throw new Error('Settings fixture cannot write');
        if(holdSettings)await new Promise(resolve=>releaseSettings=resolve);
        policies=[{worldId:input.worldId,intervalHours:input.intervalHours,onGameExit:input.onGameExit,keepAutomatic:input.keepAutomatic,...(input.intervalHours?{nextDue:'2026-10-25T12:00:00.000Z'}:{})}];value={policies:structuredClone(policies),status:[]};break;
      case 'worldBackups:delete':
        if(deleteFail)throw new Error('Delete fixture checksum verification failed');
        if(holdDelete)await new Promise(resolve=>releaseDelete=resolve);
        backups=backups.filter(row=>row.id!==input.backupId);value={deleted:1};break;
      case 'worldBackups:list':if(listFails)throw new Error('Backup fixture list failed');value=structuredClone(backups);break;
      case 'worldBackups:restore':
        if(restoreFails)throw new Error('Restore fixture has insufficient disk space');
        if(holdRestore)await new Promise(resolve=>releaseRestore=resolve);
        worlds.push(entry('Alpine restored 2'));value={imported:1,skipped:0,warnings:['Fixture warning: open the restored copy in the matching game version.'],names:['Alpine restored 2']};break;
      default:throw new Error('Unexpected fixture channel '+channel);
    }
    return {ok:true,value};
  }catch(error){return {ok:false,error:{code:'FIXTURE',message:error.message}};}
}};
const root=createRoot(document.getElementById('root'));
const waitFor=async(predicate,message)=>{const deadline=Date.now()+5000;while(Date.now()<deadline){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error(message+'; page='+document.body.textContent);};
const button=text=>[...document.querySelectorAll('button')].find(row=>row.textContent.trim()===text);
const click=async text=>{await waitFor(()=>button(text)&&!button(text).disabled,'Missing enabled '+text);button(text).click();};
const count=channel=>calls.filter(row=>row.channel===channel).length;
const capture=async name=>{window.fixtureCapture=name;await waitFor(()=>window.fixtureCaptured===name,'Capture did not finish');};
const backupButton=()=>document.querySelector('[aria-label="Back up world Alpine"]');
const restoreButton=()=>document.querySelector('[aria-label^="Restore a copy of Alpine from "]');
async function run(){
  await actions.refresh();root.render(<ProfileDetails profile={profile} onBack={()=>{}}/>);await click('Worlds');await waitFor(()=>backupButton(),'World backup row missing');
  check(document.querySelectorAll('[aria-label^="Back up world "]').length===1,'World folders expose Backup; loose files do not.');
  holdCreate=true;let before=count('worldBackups:create');backupButton().click();backupButton().click();await waitFor(()=>releaseCreate,'Create did not begin');
  check(count('worldBackups:create')===before+1,'Repeated clicks send one snapshot request while creation is in flight.');
  await waitFor(()=>button('Backups').disabled&&button('Import folders').disabled&&button('Import world files').disabled,'Concurrent world actions were not blocked');check(true,'World imports and the backup list cannot start during a snapshot.');
  holdCreate=false;releaseCreate();await waitFor(()=>button('Backup')&&!button('Backup').disabled&&document.body.textContent.includes('Backup saved for Alpine'),'Create did not finish');
  check(calls.filter(row=>row.channel==='worldBackups:create').at(-1).input.worldId==='Alpine','Snapshot requests use the selected profile and actual world folder ID.');
  createFails=true;backupButton().click();await waitFor(()=>document.querySelector('[role="alert"]')?.textContent.includes('could not read'),'Create failure was hidden');check(!!button('Retry backup'),'Snapshot errors remain visible with a retry action.');createFails=false;await click('Retry backup');await waitFor(()=>backups.length===2&&!button('Backups').disabled,'Snapshot retry failed');
  listFails=true;await click('Backups');await waitFor(()=>document.querySelector('dialog [role="alert"]')?.textContent.includes('list failed'),'List failure was hidden');check(count('worldBackups:restore')===0,'Opening or failing the backup list does not restore anything.');listFails=false;await click('Try again');await waitFor(()=>document.querySelectorAll('[aria-label="Saved world backups"] li').length===2,'List retry did not populate snapshots');
  check(document.querySelector('dialog').textContent.includes('2.3 MB')&&document.querySelector('dialog').textContent.includes('84 files')&&!!document.querySelector('dialog time[datetime="2026-10-23T12:00:00.000Z"]'),'The backup list shows saved timestamps, byte sizes and file counts.');await capture('backups-list.png');
  before=count('worldBackups:restore');restoreButton().click();await waitFor(()=>button('Keep backup'),'Restore confirmation missing');
  check(count('worldBackups:restore')===before&&document.querySelector('dialog').textContent.includes('Your current world and the backup are kept'),'Restore explains new-copy preservation and waits for explicit confirmation.');await capture('restore-confirmation.png');await click('Keep backup');check(count('worldBackups:restore')===before,'Canceling confirmation leaves the world unchanged.');
  restoreButton().click();await waitFor(()=>button('Keep backup'),'Second confirmation missing');restoreFails=true;await click('Restore copy');await waitFor(()=>document.querySelector('dialog [role="alert"]')?.textContent.includes('insufficient disk'),'Restore failure was hidden');check(!!button('Restore copy')&&!button('Restore copy').disabled,'Restore failure remains in the confirmation and can be retried.');
  restoreFails=false;holdRestore=true;before=count('worldBackups:restore');button('Restore copy').click();button('Restore copy').click();await waitFor(()=>releaseRestore,'Restore retry did not start');check(count('worldBackups:restore')===before+1,'Repeated confirmation clicks send one restore request.');
  document.querySelector('dialog button[aria-label="Close dialog"]').click();check(!!document.querySelector('dialog[open]'),'The restore confirmation stays open while a copy is being created.');
  holdRestore=false;releaseRestore();await waitFor(()=>document.querySelector('dialog [role="status"]')?.textContent.includes('Alpine restored 2'),'Restore result was not announced');
  check(document.querySelector('dialog [role="status"]').textContent.includes('Fixture warning'),'Restore warnings remain visible beside the result.');
  check(worlds.length===2&&worlds[0].id==='Alpine'&&backups.length===2,'The UI preserves the original world and backup entries and refreshes the copied world.');
  await capture('restore-result.png');await click('Close');await waitFor(()=>document.body.textContent.includes('Alpine restored 2')&&!document.querySelector('dialog'),'Restored world list did not refresh');
  await click('Import folders');await waitFor(()=>count('content:import')===1,'Folder import stopped working');await click('Import world files');await waitFor(()=>count('content:import')===2,'File import stopped working');check(calls.filter(row=>row.channel==='content:import').map(row=>row.input.mode).join(',')==='folders,files','Existing folder and ZIP/file import controls keep their correct modes.');
  await click('Backups');await waitFor(()=>document.querySelector('.backup-automation summary'),'Automatic controls missing');document.querySelector('.backup-automation summary').click();
  const field=label=>document.querySelector('[aria-label="'+label+'"]');
  check(field('Backup schedule').value==='0'&&field('Automatic backup retention').value==='all'&&field('Back up after game exit').getAttribute('aria-checked')==='false','Automatic controls default to OFF, no game-exit trigger and preserve all snapshots');
  const change=(label,value)=>{field(label).value=value;field(label).dispatchEvent(new Event('change',{bubbles:true}));};
  change('Backup schedule','1');await new Promise(resolve=>setTimeout(resolve,30));change('Automatic backup retention','3');await new Promise(resolve=>setTimeout(resolve,30));field('Back up after game exit').click();await new Promise(resolve=>setTimeout(resolve,30));
  check(document.querySelector('dialog').textContent.includes('Manual snapshots are kept'),'Retention explains deletion scope and preserves manual snapshots');
  settingsFail=true;await click('Save backup settings');await waitFor(()=>document.querySelector('dialog [role="alert"]')?.textContent.includes('cannot write'),'Settings failure was hidden');check(field('Backup schedule').value==='1'&&field('Automatic backup retention').value==='3','Failed policy saves preserve the chosen schedule and retention for retry');
  settingsFail=false;holdSettings=true;before=count('worldBackups:configure');button('Save backup settings').click();button('Save backup settings').click();await waitFor(()=>releaseSettings,'Settings retry did not begin');check(count('worldBackups:configure')===before+1&&field('Backup schedule').disabled,'Repeated policy saves send one request and disable concurrent edits');holdSettings=false;releaseSettings();await waitFor(()=>document.querySelector('dialog [role="status"]')?.textContent.includes('Backup settings saved'),'Settings success missing');
  const saved=calls.filter(row=>row.channel==='worldBackups:configure').at(-1).input;check(saved.profileId===profile.id&&saved.worldId==='Alpine'&&saved.intervalHours===1&&saved.onGameExit===true&&saved.keepAutomatic===3,'Policy IPC uses the selected world and explicit schedule, game-exit and retention values');button('Save backup settings').scrollIntoView({block:'end'});await capture('automation-settings.png');
  await click('Close');await click('Backups');await waitFor(()=>field('Backup schedule')?.value==='1','Saved policy was not reloaded');check(field('Automatic backup retention').value==='3'&&field('Back up after game exit').getAttribute('aria-checked')==='true','Reopening restores saved per-world automation settings');
  const deleteButton=()=>document.querySelector('[aria-label^="Delete backup of Alpine from "]');before=count('worldBackups:delete');deleteButton().click();await waitFor(()=>button('Delete backup'),'Delete confirmation missing');check(count('worldBackups:delete')===before&&document.querySelector('dialog').textContent.includes('This cannot be undone'),'Deleting a snapshot requires an explicit permanent-deletion confirmation');await click('Keep backup');check(count('worldBackups:delete')===before&&backups.length===2,'Canceling backup deletion preserves the catalog');
  deleteButton().click();await waitFor(()=>button('Delete backup'),'Delete retry confirmation missing');deleteFail=true;await click('Delete backup');await waitFor(()=>document.querySelector('dialog [role="alert"]')?.textContent.includes('checksum'),'Deletion failure hidden');check(backups.length===2,'Verification failure keeps both snapshot rows available');deleteFail=false;holdDelete=true;before=count('worldBackups:delete');button('Delete backup').click();button('Delete backup').click();await waitFor(()=>releaseDelete,'Delete did not begin');check(count('worldBackups:delete')===before+1,'Repeated delete confirmations send one selected-backup request');document.querySelector('dialog button[aria-label="Close dialog"]').click();check(!!document.querySelector('dialog[open]'),'Deletion stays open until the selected operation finishes');holdDelete=false;releaseDelete();await waitFor(()=>document.querySelector('dialog [role="status"]')?.textContent.includes('Deleted the selected backup'),'Deletion result hidden');check(backups.length===1&&worlds.length===2,'Successful selected-backup deletion updates the catalog without changing live worlds');await capture('selected-delete-result.png');await click('Close');
  backups=[];await click('Backups');await waitFor(()=>document.querySelector('dialog').textContent.includes('No world backups yet'),'Empty backup state missing');check(true,'An empty backup catalog tells the player how to create the first snapshot.');
  root.unmount();window.fixtureResult={result:'PASS',checks:passed.length,passed};
}
run().catch(error=>{window.fixtureResult={result:'FAIL',error:error.stack??error.message};});
`;
await build({stdin:{contents:renderer,sourcefile:'world-backups-ui-fixture.tsx',resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:path.join(fixture,'renderer.js')});
const main=await fs.readFile('src/main.tsx','utf8');let css='';
for(const [,file] of main.matchAll(/import '\.\/(styles\/[^']+\.css)'/g))css+='\n'+await fs.readFile(path.join('src',file),'utf8');
await fs.writeFile(path.join(fixture,'renderer.css'),css);
await fs.writeFile(path.join(fixture,'index.html'),'<!doctype html><html><head><link rel="stylesheet" href="renderer.css"></head><body><div id="root" style="padding:32px;max-width:1240px;margin:auto"></div><script src="renderer.js"></script></body></html>');
await fs.writeFile(path.join(fixture,'main.cjs'),`
const {app,BrowserWindow,protocol,net}=require('electron'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'raichi-fixture',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
app.setPath('userData',path.join(__dirname,'electron-data'));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{const publicRoot=${JSON.stringify(path.resolve('public'))};protocol.handle('raichi-fixture',request=>{const pathname=decodeURIComponent(new URL(request.url).pathname),root=['/','/index.html','/renderer.js','/renderer.css'].includes(pathname)?__dirname:publicRoot,target=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!target.startsWith(root+path.sep))return new Response('Invalid fixture path',{status:403});return net.fetch(pathToFileURL(target).href);});const win=new BrowserWindow({show:false,width:1320,height:1040,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});await win.loadURL('raichi-fixture://app/');const deadline=Date.now()+45000;let captured='';while(Date.now()<deadline){const name=await win.webContents.executeJavaScript('window.fixtureCapture');if(name&&name!==captured){await win.webContents.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');await win.webContents.capturePage();await new Promise(resolve=>setTimeout(resolve,240));fs.writeFileSync(path.join(${JSON.stringify(screenshots)},name),(await win.webContents.capturePage()).toPNG());captured=name;await win.webContents.executeJavaScript('window.fixtureCaptured='+JSON.stringify(name));}const report=await win.webContents.executeJavaScript('window.fixtureResult');if(report){fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(report,null,2));app.exit(report.result==='PASS'?0:1);return;}await new Promise(resolve=>setTimeout(resolve,35));}throw new Error('Backup UI fixture timed out');}).catch(error=>{fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify({result:'FAIL',error:error.stack}));app.exit(1);});
`);
const require=createRequire(import.meta.url),binary=require('electron'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const execution=await new Promise((resolve,reject)=>{const child=spawn(binary,[path.join(fixture,'main.cjs')],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>output=(output+chunk.toString()).slice(-6000));const timer=setTimeout(()=>{child.kill();reject(new Error('Backup UI process timed out. '+output));},55000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);resolve({code,output});});});
const report=await fs.readFile(path.join(fixture,'report.json'),'utf8').then(JSON.parse).catch(error=>({result:'FAIL',error:error.message,exitCode:execution.code,output:execution.output}));
report.fixtureDirectory=fixture;report.screenshots=screenshots;report.scope='Actual React controls in an isolated hidden Electron window with an in-memory bridge. No personal worlds read, no backup files created and no Minecraft process launched; file snapshot behavior is tested separately.';
await fs.writeFile(path.join(verification,'world-backups-ui-v69.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(execution.code!==0||report.result!=='PASS')process.exitCode=1;



