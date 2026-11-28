import {plainWorldPath} from './world-paths';
import {PerformanceAdvisor} from './performance-advice';
import {curseForgeBrowseUrl} from '../src/shared/discover-filters';
import {CurseForgeKeyStore} from './content/curseforge-key';
import {CurseForgeApi,curseForgeFileView} from './content/curseforge';
import {CurseForgeService} from './content/curseforge-install';
import {ProfileDirectoryService} from './profile-directory';
import {ProfileDuplicationService,separateProfileForLaunch} from './profile-duplication';
import {PlaystylesService} from './playstyles';
import {downloadToolscreenInstaller,verifyToolscreenInstaller,toolscreenRelease} from './tool-screen-release';
import {GameProjector} from './game-projector';
import {SyncSets} from './sync-sets';
import {DataLocation,resolveLauncherDataDirectory} from './data-location';
import { app, BrowserWindow, dialog, ipcMain, net, protocol, screen, session, shell,Tray,Menu,nativeImage,safeStorage } from 'electron';
import { promises as fs, existsSync } from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {StartupDiagnostics} from './startup-diagnostics';
import {GameWindowPolicy} from './game-window-policy';
import {GameVisibilityMonitor} from './game-visibility-monitor';
import {windowPolicyPreferences} from '../src/shared/window-policy';
import {LauncherInstance} from './launcher-instance';
import {LauncherLifecycle,backgroundPreferenceFields} from './launcher-lifecycle';
import {LoginStartup} from './login-startup';
import {LauncherNotifications} from './notifications';
import {ArtworkService} from './artwork';
import {readNamedLoginItem} from './login-startup-registration';
import type {Preferences,Profile} from '../src/shared/contracts';
import {WorldBackups} from './world-backups';
import {WorldBackupAutomation} from './world-backup-automation';
import {redactLog} from '../src/shared/log-view';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {cosmeticLoadout,equipCosmetics} from './cosmetics';
import { Repository } from './repository';
import {ProfileArchiveService} from './profile-archive-service';
import {LegacyMigrationService} from './legacy-migration';
import {ExternalLauncherImport} from './external-launcher-import';
import {CustomComponents} from './custom-components';
import { SkinsService } from './skins';
import { ServersService } from './servers';
import { BedrockService, bedrockHelpLinks } from './bedrock';
import {reviewBedrockImport} from './bedrock-pack-review';
import { CatalogService } from './catalog';
import { ServiceConfiguration, setupLinks } from './service-config';
import { Modrinth, projectView, versionView } from './content/modrinth';
import { Installations } from './content/installations';
import {ContentTransfer} from './content/transfer';
import {ContentUpdates} from './content/updates';
import {CatalogDataPacks} from './content/catalog-datapacks';
import {WorldDataPacks} from './world-datapacks';
import {WorldExportService} from './world-export';
import {WorldRecoveryService} from './world-recovery';
import {DataPackRecoveryService} from './datapack-recovery';
import {ModpackService} from './modpacks-service';
import {ResourcePackOrder} from './resource-pack-order';
import {LooksService} from './looks';
import {MediaService} from './media';
import {MediaProjects} from './media-projects';
import {VideoService} from './video';
import {StorageMaintenance} from './storage';
import {MusicService} from './music';
import { rendererContentFixture } from './content/renderer-fixture';
import {LaunchService,settingsFor,validSettings} from './game/launch';
import {LaunchConflict} from '../src/shared/launch-conflict';
import {ProfileHandoff} from './profile-handoff';
import {publicTestFeatures} from '../src/shared/public-test-features';
import{WorldCreationService}from'./world-creation';
import {CharacterSpeech} from './character-speech';
import {CompanionAI} from './companion-ai';
import {CompanionRuntime} from './companion-runtime';
import {CompanionAwarenessService} from './companion-awareness';
import {LaunchWriteGate} from './game/operation-leases';
import {RuntimePresets} from './game/runtime-presets';
import {probeJava} from './game/java';
import type { ContentKind } from '../src/shared/contracts';
import {supportsLocalSkinRenderer} from '../src/shared/client-builds';
protocol.registerSchemesAsPrivileged([{scheme:'raichi',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
const controlledPreviewDirectory=process.env.RAICHI_PREVIEW_DATA;
const checkPackaged=process.argv.includes('--check-package')&&Boolean(controlledPreviewDirectory&&path.isAbsolute(controlledPreviewDirectory));
const checkParallel=process.argv.includes('--check-parallel-launch')&&Boolean(controlledPreviewDirectory&&path.isAbsolute(controlledPreviewDirectory));
const checkPackageVisible=checkPackaged&&process.argv.includes('--check-package-visible');
const checkVisible=process.argv.includes('--check-visible-startup')&&Boolean(controlledPreviewDirectory&&path.isAbsolute(controlledPreviewDirectory));
app.setPath('userData', controlledPreviewDirectory&&path.isAbsolute(controlledPreviewDirectory)?controlledPreviewDirectory:path.join(app.getPath('appData'), 'RaichiOpenSource'));
const launcherInstance=new LauncherInstance(app);
const startup=new StartupDiagnostics(app.getPath('userData'),app.getVersion());
if(launcherInstance.primary){startup.phase('process-started');process.on('uncaughtExceptionMonitor',error=>startup.failure('unhandled',error));app.on('child-process-gone',(_event,details)=>startup.childProcessGone(details.type,details.reason,details.exitCode));}
let main: BrowserWindow;let repository:Repository;let skins:SkinsService;let servers:ServersService;let bedrock:BedrockService;let catalog:CatalogService;let configuration:ServiceConfiguration;let content:Modrinth;let installations:Installations;let launches:LaunchService;let profileHandoff:ProfileHandoff|undefined;
let curseForgeKeys:CurseForgeKeyStore;let curseForgeApi:CurseForgeApi;let curseForge:CurseForgeService;
let curseForgeRecoveryWarnings:string[]=[];
let skinSetupProcess:ReturnType<typeof spawn>|undefined;
const companionAwareness=new CompanionAwarenessService(id=>!!repository?.snapshot().profiles.some(profile=>profile.id===id));
let profileArchives:ProfileArchiveService;let profileDirectories:ProfileDirectoryService;let syncSets:SyncSets|undefined;let dataLocation:DataLocation;let legacyMigration:LegacyMigrationService;let externalImport:ExternalLauncherImport;
let profileDuplication:ProfileDuplicationService;
let playstyles:PlaystylesService;
let gameProjector:GameProjector;
let contentUpdates:ContentUpdates;
let contentTransfers:ContentTransfer;
let worldDataPacks:WorldDataPacks;
let worldExports:WorldExportService;let worldCreations:WorldCreationService;
let worldRecovery:WorldRecoveryService;let dataPackRecovery:DataPackRecoveryService;
let modpacks:ModpackService;let resourcePackOrder:ResourcePackOrder;
let looks:LooksService;let media:MediaService;
let mediaProjects:MediaProjects;let videos:VideoService;let mediaChanges=0;
let runtimePresets:RuntimePresets;
let customComponents:CustomComponents;
let storageMaintenance:StorageMaintenance;
let music:MusicService;
let catalogDataPacks:CatalogDataPacks;
const backupAutomation=new Map<string,WorldBackupAutomation>();
const backupAutomationErrors=new Map<string,string>();
let backupAutomationTimer:ReturnType<typeof setInterval>|undefined;
let backupAutomationRunning=false;let backupAutomationRequested=false;let backupAutomationClosing=false;
let gameWindowPolicy:GameWindowPolicy|undefined;let gameVisibilityMonitor:GameVisibilityMonitor|undefined;
let gameWindowLaunchId:string|undefined;
let launcherLifecycle:LauncherLifecycle|undefined;let loginStartup:LoginStartup;let preferenceChanges:Promise<unknown>=Promise.resolve();
let launcherNotifications:LauncherNotifications|undefined;let artwork:ArtworkService;
function updateLauncherPreferences(input:Record<string,unknown>){
 if(input&&Object.hasOwn(input,'loginStartup'))throw Error('Use the Windows login startup control to change that setting.');
 const work=preferenceChanges.then(async()=>{const before=repository.snapshot().preferences;const result=await repository.preferences(input);if(input&&['showTrayIcon','closeToTray','minimizeToTray'].some(key=>Object.hasOwn(input,key)))try{launcherLifecycle?.apply(result);}catch(error){await repository.preferences(backgroundPreferenceFields(before));launcherLifecycle?.apply(before);throw error;}if(input&&Object.hasOwn(input,'uiScale')&&main&&!main.isDestroyed())main.webContents?.setZoomFactor?.(result.uiScale);syncLauncherVisibility();return result;});preferenceChanges=work.catch(()=>{});return work;
}
function probeVisibleGameWindow(pid:number):Promise<boolean>{
  if(process.platform!=='win32'||!Number.isSafeInteger(pid)||pid<1)return Promise.resolve(false);
  return new Promise(resolve=>{
    let output='';let settled=false;
    const finish=(visible:boolean)=>{if(settled)return;settled=true;clearTimeout(timeout);resolve(visible);};
    const script=`$ErrorActionPreference='SilentlyContinue'; $p=Get-Process -Id ${pid}; if($null -ne $p){$p.Refresh();if($p.MainWindowHandle -ne [IntPtr]::Zero){Write-Output 'RAICHI_VISIBLE'}}`;
    const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    const timeout=setTimeout(()=>{child.kill();finish(false);},5000);
    child.stdout?.on('data',(chunk:Buffer)=>{output+=chunk.toString('utf8');});
    child.once('error',()=>finish(false));
    child.once('close',()=>finish(output.includes('RAICHI_VISIBLE')));
  });
}
function syncLauncherVisibility(){
  if(main&&!main.isDestroyed())gameVisibilityMonitor?.sync();
}
const appRoot=path.resolve(__dirname,'../dist');
const trusted=(value:string)=>{try{const url=new URL(value);return url.protocol==='raichi:'&&url.host==='app'&&(url.pathname==='/'||url.pathname==='/index.html');}catch{return false;}};
const text=(value:unknown,max=160)=> {if(typeof value!=='string'||value.length>max)throw new Error('Invalid input.');return value;};
const supportsSkinResolverVersion=(supported:string[],selected:string)=>supported.includes(selected)||supported.some(value=>{const range=/^(\d+)(?:\.(\d+))?\.x$/.exec(value),target=/^(\d+)\.(\d+)(?:\.\d+)?$/.exec(selected);return Boolean(range&&target&&range[1]===target[1]&&(!range[2]||range[2]===target[2]));});
const delay=(milliseconds:number)=>new Promise(resolve=>setTimeout(resolve,milliseconds));
async function ensureSkinResolver(profile:ReturnType<Repository['profile']>):Promise<string>{
  const loader=profile.loader.toLowerCase();
  if(supportsLocalSkinRenderer(profile))return '';
  if(loader==='vanilla')return 'The shared Java skin resolver loads when this profile next starts.';
  if(!['fabric','quilt','forge','neoforge'].includes(loader))return 'This profile cannot load CustomSkinLoader. The skin remains applied locally.';
  const entries=await repository.entries(profile.id,'mods');
  const resolver=entries.find(row=>/^customskinloader(?:[_-].*)?\.jar(?:\.disabled)?$/i.test(row.name));
  if(resolver?.enabled)return 'CustomSkinLoader is already installed in this profile.';
  if(resolver&&!resolver.enabled){await repository.toggle(profile.id,resolver.id,true);return 'CustomSkinLoader was enabled for this profile.';}
  const project=await content.project('customskinloader');
  const releases=await content.versions(project.id,undefined,loader);
  const release=releases.find(row=>row.status==='listed'&&row.channel==='release'&&row.loaders.includes(loader)&&supportsSkinResolverVersion(row.gameVersions,profile.version)&&row.environment.every(value=>!['server_only','dedicated_server_only'].includes(value)));
  if(!release)return `No listed CustomSkinLoader ${loader} build supports Minecraft ${profile.version}. The skin is still applied locally.`;
  const plan=await installations.plan({projectId:project.id,versionId:release.id,profileId:profile.id});
  if(plan.blockers.length)throw new Error(`CustomSkinLoader was not installed: ${plan.blockers.join(' ')}`);
  const job=await installations.install(plan.id);
  for(let attempt=0;attempt<240;attempt++){
    const current=installations.list().find(row=>row.id===job.id);
    if(current?.state==='successful')return 'CustomSkinLoader was installed and verified for this profile.';
    if(current?.state==='failed'||current?.state==='canceled')throw new Error(`CustomSkinLoader install failed: ${current.error??'installation did not finish.'}`);
    await delay(500);
  }
  throw new Error('CustomSkinLoader installation is still running. Wait for it to finish before launching this profile.');
}
const fileChanges=new Set<string>();
const separatingProfiles=new Map<string,Promise<Profile>>();
const launchWriteGate=new LaunchWriteGate(()=>repository.snapshot().profiles.some(row=>launches.busyDirectory(row.gameDirectory)));
const directoryKey=(directory:string)=>path.resolve(directory).toLowerCase();
const characterSpeech=new CharacterSpeech();
let companion:CompanionAI|undefined;
function prepareExistingProfile(profileId:string){
  const inProgress=separatingProfiles.get(profileId);
  if(inProgress)return inProgress;
  const source=structuredClone(repository.profile(profileId));
  const running=launches.activeProfileForDirectory(source.gameDirectory);
  if(!running)return source;
  if(running.id===source.id)
    throw new LaunchConflict('GAME_FOLDER_BUSY','This profile is already playing. Choose an existing different profile or create a separate setup from Play another profile.');
  if(directoryKey(source.gameDirectory)!==directoryKey(running.gameDirectory))
    throw new LaunchConflict('GAME_FOLDER_BUSY','These profiles have overlapping folders. Choose a separate game folder for this profile before playing both.');
  const work=separateProfileForLaunch(repository,source,running).finally(()=>separatingProfiles.delete(profileId));
  separatingProfiles.set(profileId,work);
  return work;
}
async function startLocalGame(input:any){
  const id=text(input?.profileId),profile=repository.profile(id);
  await launches.assertDirectoryIdle(profile.gameDirectory);
  if(fileChanges.has(directoryKey(profile.gameDirectory)))throw new Error('Wait for file changes to finish before launching this Minecraft folder.');
  if(installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(profile.gameDirectory)))throw new Error('Wait for content installation to finish before launching this Minecraft folder.');
  const release=launchWriteGate.reserve(profile.gameDirectory);
  try{
    const wantsSync=Boolean(syncSets&&await syncSets.hasPrelaunch(id));
    const syncDeferred=wantsSync&&!launchWriteGate.canSyncBeforeLaunch(release);
    if(wantsSync&&!syncDeferred)await launchWriteGate.sharedOptions(async()=>{assertWorkspaceIdle();await syncSets!.beforeLaunch(profile);},release);
    await skins.configureNetworkViewer(profile.gameDirectory,configuration.view().skinNetworkOrigin);
    const session=await launches.start({profileId:id,mode:input?.mode,playerName:text(input?.playerName,16),...(input?.worldId===undefined?{}:{worldId:text(input.worldId,180)})},syncDeferred);
    gameWindowLaunchId=session.id;
    gameWindowPolicy?.launchAccepted();
    syncLauncherVisibility();
    return session;
  }finally{release();}
}
function configureWorldCreation(){
  worldCreations=new WorldCreationService({profile:id=>repository.profile(id),capable:async profile=>!!launches.client.buildFor(profile)?.capabilities?.includes('create-world')&&await launches.client.enabled(profile),busy:directory=>launches.busyDirectory(directory),sessions:()=>launches.list(),start:input=>startLocalGame(input)});
  launches.beforeClientSpawn=async(profile,session,playerName)=>{try{return await profileHandoff!.prepare(profile,session,playerName,await worldCreations.claim(profile,session));}catch(error){if(main&&!main.isDestroyed())void dialog.showMessageBox(main,{type:'warning',title:'Game connection needs attention',message:error instanceof Error?error.message:'The launcher could not prepare the in-game connection. A new world has not been created.'});throw error;}};
}
const skinStatusFile=()=>path.join(app.getPath('userData'),'skin-network-setup-status.json');
async function readSkinSetupStatus(){
  const fallback={state:'idle' as const,step:'',message:'No network setup has been started on this PC.',updatedAt:0};
  const statusFile=skinStatusFile(),candidates=[statusFile,`${statusFile}.pending`],rows:any[]=[];
  for(const file of candidates){
    try{
      const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4096)continue;
      const text=(await fs.readFile(file,'utf8')).replace(/^\uFEFF/,'');const value=JSON.parse(text);
      if(!['idle','running','complete','error'].includes(value?.state)||typeof value?.step!=='string'||typeof value?.message!=='string'||!Number.isFinite(value?.updatedAt))continue;
      rows.push(value);
    }catch{}
  }
  const value=rows.sort((a,b)=>b.updatedAt-a.updatedAt)[0];if(!value)return fallback;
  if(value.state==='running'&&Date.now()-value.updatedAt>10*60*1000)return {state:'error' as const,step:'Setup stopped',message:'No progress has been reported for 10 minutes. Check the PowerShell window, then start setup again.',updatedAt:value.updatedAt};
  return {state:value.state,step:value.step.slice(0,80),message:value.message.slice(0,500),updatedAt:value.updatedAt,...(typeof value.origin==='string'?{origin:value.origin.slice(0,250)}:{})};
}
async function changeContent<T>(profileId:string,operation:()=>Promise<T>,sharedLease?:symbol){
  const profile=repository.profile(profileId),key=directoryKey(profile.gameDirectory);
  launchWriteGate.assertChange(profile.gameDirectory,sharedLease);
  if(fileChanges.has(key)||launchWriteGate.pending(profile.gameDirectory)||launches.busyDirectory(profile.gameDirectory)||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===key))throw new Error('Close Minecraft or finish the current installation before changing files in this folder.');
  fileChanges.add(key);try{return await operation();}finally{fileChanges.delete(key);}
}
function worldBackups(profileId:string){
  const profile=repository.profile(profileId),namespace=createHash('sha256').update(path.resolve(profile.gameDirectory).toLowerCase()).digest('hex').slice(0,32);
  return new WorldBackups({savesDirectory:repository.contentFolder(profileId,'saves'),backupDirectory:path.join(repository.directory,'world-backups',namespace)});
}
function worldBackupAutomation(profileId:string){
  const key=directoryKey(repository.profile(profileId).gameDirectory);
  let service=backupAutomation.get(key);
  if(!service){
    service=new WorldBackupAutomation({backups:worldBackups(profileId),changed:notify,withSafeAccess:operation=>{
      const current=repository.snapshot().profiles.find(row=>directoryKey(row.gameDirectory)===key);
      if(!current)throw new Error('This world folder is no longer linked to a launcher profile.');
      return changeContent(current.id,operation);
    }});backupAutomation.set(key,service);
  }
  return service;
}
function reportWorldBackupError(key:string,error:unknown){
  const message=error instanceof Error?error.message:'Automatic backup settings could not be read.';
  if(backupAutomationErrors.get(key)!==message){backupAutomationErrors.set(key,message);startup.failure('automatic-world-backup',error);}
}
function captureWorldBackupSessions(){
  const profiles=repository.snapshot().profiles,byId=new Map(profiles.map(row=>[row.id,row]));
  const directories=new Map(profiles.map(row=>[directoryKey(row.gameDirectory),row])),sessions=launches.list();
  for(const [key,profile] of directories){
    // Observe every transition immediately, even while another directory is being backed up.
    // The service updates its bounded running-session set before serializing disk changes.
    try{
      const service=worldBackupAutomation(profile.id);
      void service.observeSessions(sessions.filter(row=>{const current=byId.get(row.profileId);return current&&directoryKey(current.gameDirectory)===key;})).catch(error=>reportWorldBackupError(key,error));
    }catch(error){reportWorldBackupError(key,error);}
  }
}
async function runWorldBackupAutomation(){
  if(backupAutomationClosing||!repository||!launches||!installations)return;
  captureWorldBackupSessions();
  backupAutomationRequested=true;if(backupAutomationRunning)return;
  backupAutomationRunning=true;
  try{
    do{
      backupAutomationRequested=false;
      const profiles=repository.snapshot().profiles,byId=new Map(profiles.map(row=>[row.id,row])),directories=new Map(profiles.map(row=>[directoryKey(row.gameDirectory),row]));
      for(const key of backupAutomation.keys())if(!directories.has(key)){backupAutomation.delete(key);backupAutomationErrors.delete(key);}
      const sessions=launches.list();
      for(const [key,profile] of directories){
        if(backupAutomationClosing)break;
        try{
          const service=worldBackupAutomation(profile.id);
          await service.observeSessions(sessions.filter(row=>{const current=byId.get(row.profileId);return current&&directoryKey(current.gameDirectory)===key;}));
          await service.tick();backupAutomationErrors.delete(key);
        }catch(error){
          reportWorldBackupError(key,error);
        }
      }
    }while(backupAutomationRequested&&!backupAutomationClosing);
  }finally{backupAutomationRunning=false;}
}
function assertWorkspaceIdle(){if(fileChanges.size||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)))throw Error('Finish downloads and file changes before managing profile folders or copying launcher data.');}
function workspaceChange<T>(operation:()=>Promise<T>){return launchWriteGate.sharedOptions(async()=>{assertWorkspaceIdle();return operation();});}
function assertCompanionWriteAllowed(){if(launchWriteGate.globalBusy())throw Error('Finish launcher file changes before updating local companion AI.');}
function launcherDataChange<T>(operation:()=>Promise<T>){return launchWriteGate.sharedOptions(async()=>{assertWorkspaceIdle();if(companion?.isBusy())throw Error('Finish or cancel local companion AI before copying launcher data.');if(mediaChanges||mediaProjects?.isBusy()||videos?.isBusy())throw Error('Finish or cancel media editing changes before copying launcher data.');return operation();});}
async function mediaChange<T>(operation:()=>Promise<T>){if(launchWriteGate.globalBusy())throw Error('Finish launcher file changes before changing media projects or video tools.');mediaChanges++;try{return await operation();}finally{mediaChanges--;}}
function profileArchiveService(){return new ProfileArchiveService(repository,{
  pick:async()=>{const selected=await dialog.showOpenDialog(main,{title:'Import a Raichi portable profile',properties:['openFile'],filters:[{name:'Raichi profile archive',extensions:['zip']}]});return selected.canceled?undefined:selected.filePaths[0];},
  save:async name=>{const selected=await dialog.showSaveDialog(main,{title:'Export a portable Raichi profile',defaultPath:name,filters:[{name:'Raichi profile archive',extensions:['zip']}]});return selected.canceled?undefined:selected.filePath;}
},changeContent);}
function observeNotifications(){if(launcherNotifications&&launches&&installations)launcherNotifications.observe(launches.list(),installations.list());}
let performanceAdvisor:PerformanceAdvisor|undefined;
function companionGameActive(){return !!launches&&launches.list().some(row=>['checking','resolving','preparing','starting','running'].includes(row.state));}
function syncCompanionPause(){companion?.setAway(companionGameActive()||!main||main.isDestroyed()||!main.isVisible()||!main.isFocused());}
function notify(){observeNotifications();if(main&&!main.isDestroyed())main.webContents.send('raichi:workspace-changed');}
async function request(channel:string,input:any):Promise<any>{
  switch(channel){
    case 'components:list':return customComponents.list(input);
    case 'components:review':return customComponents.review(input);
    case 'components:install':return customComponents.install(input);
    case 'components:setEnabled':return customComponents.setEnabled(input);
    case 'components:remove':return customComponents.remove(input);
    case 'components:close':return customComponents.release(input);
    case 'legacyMigration:review':return legacyMigration.review();
    case 'legacyMigration:apply':return legacyMigration.apply(input);
    case 'legacyMigration:close':return legacyMigration.release(input);
    case 'externalImport:review':return externalImport.review(input);
    case 'externalImport:apply':return externalImport.apply(input);
    case 'externalImport:close':return externalImport.release(input);
    case 'contentTransfer:review':return contentTransfers.review(input);
    case 'contentTransfer:apply':return contentTransfers.apply(input);
    case 'contentTransfer:close':return contentTransfers.release(input);
    case 'profileDirectory:review':return profileDirectories.review(input);
    case 'profileDirectory:apply':return profileDirectories.apply(input);
    case 'profileDirectory:close':return profileDirectories.release(input);
    case 'profileDuplication:review':return profileDuplication.review(input);
    case 'profileDuplication:apply':return profileDuplication.apply(input);
    case 'profileDuplication:close':return profileDuplication.release(input);
    case 'playstyles:create':{
      const parentId=text(input?.parentId,100);
      if(fileChanges.has(directoryKey(repository.playstyleParent(parentId).gameDirectory)))throw Error('Wait for the current profile change to finish.');
      return repository.createPlaystyle({...input,parentId,name:text(input?.name,80),playerName:text(input?.playerName,16)});
    }
    case 'playstyles:select':return repository.selectPlaystyle(text(input?.parentId,100),text(input?.profileId,100));
    case 'playstyles:reviewInstall':return playstyles.review(text(input?.profileId,100));
    case 'playstyles:install':return playstyles.install(text(input?.ticket,100));
    case 'playstyles:finish':{const id=text(input?.profileId,100);return changeContent(id,()=>playstyles.finish(id));}
    case 'playstyles:openFolder':{const folder=repository.profile(text(input?.profileId,100)).gameDirectory;await plainWorldPath(folder);const error=await shell.openPath(folder);if(error)throw Error(error);return;}
    case 'externalTools:verifyToolscreen':{
      const selected=await dialog.showOpenDialog(main,{title:'Verify a Toolscreen installer without running it',properties:['openFile'],filters:[{name:'Toolscreen installer',extensions:['exe','jar']}]});
      return selected.canceled?undefined:verifyToolscreenInstaller(selected.filePaths[0]);
    }
    case 'externalTools:downloadToolscreen':{
      const destination=await dialog.showSaveDialog(main,{
        title:'Save the verified Toolscreen installer',
        defaultPath:path.join(app.getPath('downloads'),`Toolscreen-${toolscreenRelease.version}-double-click-me.exe`),
        filters:[{name:'Toolscreen installer',extensions:['exe']}],
      });
      if(destination.canceled||!destination.filePath)return undefined;
      return downloadToolscreenInstaller(destination.filePath,'.exe',(url,options)=>net.fetch(url,options));
    }
    case 'externalTools:toolScreenRelease':return shell.openExternal(toolscreenRelease.url);
    case 'externalTools:openProjector':return gameProjector.open(text(input?.profileId,100));
    case 'profiles:independentControls':{
      const profile=repository.profile(text(input?.profileId,100));
      if(typeof input?.enabled!=='boolean'||!profile.privateContent)throw Error('Separate keybinds are available for private instances.');
      return changeContent(profile.id,()=>repository.updateProfile(profile.id,{independentControls:input.enabled}));
    }
    case 'profiles:shareSavedKeybinds':return workspaceChange(()=>launches.useSharedKeybindSource(text(input?.profileId,100)));
    case 'profiles:keybindBackups':return launches.keybindBackups();
    case 'profiles:restoreKeybinds':{
      const kind=input?.kind;
      if(kind!=='manual'&&kind!=='previous')throw Error('Choose an available keybind backup.');
      return workspaceChange(()=>launches.restoreSharedKeybinds(kind));
    }
    case 'syncSets:list':return syncSets!.list();
    case 'syncSets:save':return syncSets!.save(input);
    case 'syncSets:remove':return syncSets!.remove(input);
    case 'syncSets:review':return syncSets!.review(input);
    case 'syncSets:apply':return syncSets!.apply(input);
    case 'syncSets:close':return syncSets!.release(input);
    case 'syncSets:openBackups':{const profile=repository.profile(text(input?.profileId)),folder=path.join(profile.gameDirectory,'.raichi-sync-backups');await plainWorldPath(folder);const error=await shell.openPath(folder);if(error)throw Error(error);return;}
    case 'dataLocation:status':return dataLocation.status();
    case 'dataLocation:review':return dataLocation.review();
    case 'dataLocation:copy':return dataLocation.copy(input);
    case 'dataLocation:activate':return dataLocation.activate(input);
    case 'dataLocation:close':return dataLocation.release(input);
    case 'profileGroups:list':return repository.profileGroups();
    case 'profileGroups:create':return repository.createProfileGroup(text(input?.name,80));
    case 'profileGroups:rename':return repository.renameProfileGroup(text(input?.id,80),text(input?.name,80));
    case 'profileGroups:delete':return repository.deleteProfileGroup(text(input?.id,80));
    case 'profileGroups:moveProfiles':return repository.moveProfilesToGroup(input?.profileIds,text(input?.groupId,80),input?.expectedRevision);
    case 'profileGroups:reorder':return repository.reorderProfileGroups(input?.ids,input?.expectedRevision);
    case 'modpacks:inspect':return modpacks.inspect(input);
    case 'modpacks:inspectRemote':return modpacks.inspectRemote(input,content);
    case 'modpacks:release':return modpacks.release(input);
    case 'catalogDataPacks:plan':return catalogDataPacks.plan(input);
    case 'catalogDataPacks:install':return catalogDataPacks.install(input);
    case 'catalogDataPacks:cancel':return catalogDataPacks.cancel(input);
    case 'modpacks:import':return modpacks.import(input);
    case 'modpacks:status':return modpacks.status(text(input?.jobId,80));
    case 'modpacks:cancel':return modpacks.cancel(text(input?.jobId,80));
    case 'modpacks:export':return modpacks.export(input);
    case 'resourcePacks:order':return resourcePackOrder.list(text(input?.profileId,80));
    case 'resourcePacks:saveOrder':{const profileId=text(input?.profileId,80);return launchWriteGate.sharedOptions(lease=>changeContent(profileId,()=>resourcePackOrder.save({profileId,revision:text(input?.revision,80),selectedIds:input?.selectedIds}),lease));}
    case 'looks:list':return looks.list();
    case 'looks:save':return looks.save(input);
    case 'looks:update':return looks.update(input);
    case 'looks:delete':return looks.delete(input);
    case 'looks:history':return looks.history(input);
    case 'looks:apply':return looks.apply(input);
    case 'looks:restore':return looks.restore(input);
    case 'looks:deleteHistory':return looks.deleteHistory(input);
    case 'media:open':return media.open(input);
    case 'media:preview':return media.preview(input);
    case 'media:export':return media.export(input);
    case 'media:close':return media.release(text(input?.ticket,80));
    case 'mediaProjects:list':return mediaProjects.list();
    case 'mediaProjects:saveImage':return mediaChange(()=>mediaProjects.saveImage(input));
    case 'mediaProjects:saveVideo':return mediaChange(()=>mediaProjects.saveVideo(input));
    case 'mediaProjects:open':return mediaProjects.open(input);
    case 'mediaProjects:rename':return mediaChange(()=>mediaProjects.rename(input));
    case 'mediaProjects:remove':return mediaChange(()=>mediaProjects.remove(input));
    case 'mediaProjects:relinkVideo':return mediaChange(()=>mediaProjects.relinkVideo(input));
    case 'video:tools':return videos.toolsStatus();
    case 'video:detectTools':return mediaChange(()=>videos.detectTools());
    case 'video:chooseTools':return mediaChange(()=>videos.chooseTools());
    case 'video:pick':return mediaChange(()=>videos.pick());
    case 'video:export':return mediaChange(()=>videos.export(input));
    case 'video:exportStatus':return videos.exportStatus();
    case 'video:cancel':return videos.cancel();
    case 'video:close':return videos.release(text(input?.ticket,80));
    case 'storage:scan':return storageMaintenance.scan();
    case 'storage:cleanup':return storageMaintenance.cleanup(input);
    case 'music:list':return music.list();
    case 'music:import':{const selected=await dialog.showOpenDialog(main,{title:'Add music to your library',properties:['openFile','multiSelections'],filters:[{name:'Audio files',extensions:['mp3','wav','ogg','flac']}]});return selected.canceled?{library:await music.list(),imported:0,skipped:0,warnings:[]}:music.importFiles(selected.filePaths);}
    case 'music:addRadio':return music.addRadio(input);
    case 'music:rename':return music.rename(input);
    case 'music:remove':return music.remove(input);
    case 'music:setQueue':return music.setQueue(input);
    case 'music:settings':return music.updateSettings(input);
    case 'bedrock:status':return bedrock.status();
    case 'bedrock:launch':{
      const mode=input===undefined?'windows':input?.mode;if(mode!=='local'&&mode!=='windows')throw Error('Choose Windows play or local testing.');
      await bedrock.launch();
      return {runtime:'windows',mode,status:'requested',message:'Opening Minecraft for Windows.'};
    }
    case 'bedrock:help':{if(typeof input!=='string'||!Object.hasOwn(bedrockHelpLinks,input))throw new Error('Choose a Bedrock help topic.');return shell.openExternal(bedrockHelpLinks[input as keyof typeof bedrockHelpLinks]);}
    case 'bedrock:store':return shell.openExternal('ms-windows-store://pdp/?ProductId=9NBLGGH2JHXJ');
    case 'bedrock:updates':return shell.openExternal('ms-windows-store://downloadsandupdates');
    case 'bedrock:entries':return bedrock.entries(text(input?.rootId),input?.kind);
    case 'bedrock:icons':return bedrock.icons(text(input?.rootId),input?.kind,input?.ids);
    case 'bedrock:skins':return bedrock.skins(text(input?.rootId));
    case 'bedrock:linkFolder':{const selection=await dialog.showOpenDialog(main,{title:'Link Minecraft Bedrock folder',properties:['openDirectory']});if(selection.canceled||!selection.filePaths[0])return;await bedrock.linkFolder(selection.filePaths[0]);return bedrock.status();}
    case 'bedrock:openRoot':{const error=await shell.openPath(await bedrock.rootPath(text(input?.rootId)));if(error)throw new Error(error);return;}
    case 'bedrock:open':{const result=await shell.openPath(await bedrock.contentPath(text(input?.rootId),input?.kind,input?.id===undefined?undefined:text(input.id,512)));if(result)throw new Error(result);return;}
    case 'bedrock:import':{await bedrock.requireInstalled();const selection=await dialog.showOpenDialog(main,{title:'Import into Minecraft Bedrock',properties:['openFile'],filters:[{name:'Bedrock worlds and add-ons',extensions:['mcworld','mcpack','mcaddon']}]});if(selection.canceled)return false;const file=selection.filePaths[0],review=await reviewBedrockImport(file);
      const detail=review.packs.map(pack=>`${pack.name} ${pack.version} · ${pack.modules.join(', ')}${pack.minimumEngine?' · Minimum Minecraft '+pack.minimumEngine:''}`).join('\n');
      const confirmed=await dialog.showMessageBox(main,{type:'question',title:'Review Bedrock import',message:`Import ${review.filename}?`,detail:(detail?detail+'\n\n':'')+'Minecraft will import this archive through its official content system and check whether it is compatible. Raichi does not install native DLLs or change the game license.',buttons:['Import in Minecraft','Cancel'],defaultId:1,cancelId:1,noLink:true});if(confirmed.response!==0)return false;await bedrock.requireInstalled();const result=await shell.openPath(file);if(result)throw new Error(result);return true;}
    case 'bedrock:servers':return bedrock.listServers();
    case 'bedrock:serverChange':return bedrock.changeServer(input);
    case 'bedrock:serverOpen':await bedrock.requireInstalled();return shell.openExternal(bedrock.serverLink(text(input?.id,80),input?.revision,input?.action));
    case 'launch:list':return launches.list();
    case 'launch:start':return startLocalGame(input);
    case 'launch:createAlternate':return repository.createAlternate({profileId:text(input?.profileId,100),playerName:text(input?.playerName,16),shareKeybinds:input?.shareKeybinds});
    case 'launch:prepareExisting':return prepareExistingProfile(text(input?.profileId,100));
    case 'worldCreation:support':return worldCreations.support(text(input?.profileId));
    case 'worldCreation:start':return worldCreations.start(input);
    case 'launch:cancel':return launches.cancel(text(input?.id));
    case 'launch:settings':{const id=text(input?.profileId);if(launchWriteGate.pending(repository.profile(id).gameDirectory))throw new Error('Finish preparing this game session before changing launch settings.');return launches.settings(id,input?.settings,input?.client);}
    case 'launch:client':{
      const id=text(input?.profileId);
      if(launchWriteGate.pending(repository.profile(id).gameDirectory))throw new Error('Finish preparing this game session before changing Raichi Client.');
      return launches.setClientEnabled(id,input?.enabled);
    }
    case 'launch:chooseHook':{const result=await dialog.showOpenDialog(main,{title:'Choose your local launch action executable',properties:['openFile'],filters:[{name:'Windows executable',extensions:['exe']}]});return result.canceled?undefined:result.filePaths[0];}
    case 'launch:gcSupport':return launches.collectors(text(input?.profileId),input?.javaPath);
    case 'launch:chooseWrapper':{const result=await dialog.showOpenDialog(main,{title:'Choose your transparent game wrapper',properties:['openFile'],filters:[{name:'Windows executable',extensions:['exe']}]});return result.canceled?undefined:result.filePaths[0];}
    case 'launchPresets:list':return runtimePresets.list();
    case 'launchPresets:save':return runtimePresets.save(input);
    case 'launchPresets:rename':return runtimePresets.rename(input);
    case 'launchPresets:delete':return runtimePresets.remove(input);
    case 'launchPresets:setDefault':return runtimePresets.setDefault(input);
    case 'launch:java':return launches.java();
    case 'launch:chooseJava':{const result=await dialog.showOpenDialog(main,{title:'Choose a 64-bit Java runtime',properties:['openFile'],filters:[{name:'Java runtime',extensions:['exe']}]});return result.canceled?undefined:probeJava(result.filePaths[0]);}
    case 'launch:importClient':{const profile=repository.profile(text(input?.profileId));if(launches.busyDirectory(profile.gameDirectory)||launchWriteGate.pending(profile.gameDirectory))throw new Error('Close the game before importing its client file.');const result=await dialog.showOpenDialog(main,{title:`Choose your original Minecraft ${profile.version} client JAR`,properties:['openFile'],filters:[{name:'Minecraft client',extensions:['jar']}]});return result.canceled?undefined:changeContent(profile.id,()=>launches.installer.importClient(profile,result.filePaths[0],AbortSignal.timeout(120000)));}
    case 'launch:log':return launches.log(text(input?.id));
    case 'cosmetics:loadout':return cosmeticLoadout(repository.profile(text(input?.profileId)));
    case 'launch:worldSupport':{const id=text(input?.profileId);return changeContent(id,()=>launches.worldSupport(id,text(input?.worldId,180)));}
    case 'cosmetics:equip':{const id=text(input?.profileId);return changeContent(id,()=>equipCosmetics(repository.profile(id),input?.loadout));}
    case 'workspace:get':{
      const snapshot=repository.snapshot();
      try{snapshot.profiles=await launches.client.reflectEnabled(snapshot.profiles);}catch{/* Keep the library available if client preferences are unreadable. */}
      return snapshot;
    }
    case 'profiles:create':{await catalog.requireVersion(input?.version);const defaults=await runtimePresets.defaults();const profile=await(input?.inherit?workspaceChange(()=>repository.create(input)):repository.create(input));return defaults?repository.updateProfile(profile.id,{launch:{...settingsFor(profile),...defaults}}):profile;}
    case 'catalog:versions':return catalog.versions();
    case 'catalog:refresh':return catalog.refresh();
    case 'versions:checkSupport':return launches.checkSupport(text(input?.version,80),text(input?.loader,20).toLowerCase());
    case 'discover:project':return projectView(await content.project(input?.projectId));
    case 'discover:versions':return (await content.versions(input?.projectId)).map(versionView);
    case 'discover:plan':{const profile=repository.profile(text(input?.profileId));if(launches.busyDirectory(profile.gameDirectory))throw new Error('Close Minecraft before reviewing changes to this folder.');return installations.plan(input);}
    case 'downloads:list':return installations.list();
    case 'downloads:install':return installations.install(input?.planId);
    case 'downloads:cancel':return installations.cancel(input?.id);
    case 'downloads:retry':return installations.retry(input?.id);
    case 'downloads:clear':return installations.clear();
    case 'setup:get':return configuration.refreshLocal();
    case 'setup:skinNetworkProgress':return readSkinSetupStatus();
    case 'setup:clientId':return configuration.setClientId(input?.clientId);
    case 'setup:skinNetworkOrigin':return configuration.setSkinNetworkOrigin(input?.origin);
    case 'setup:deploySkinNetwork':{
      if(skinSetupProcess&&skinSetupProcess.exitCode===null)throw new Error('Skin-network setup is already running. Check its visible PowerShell window or refresh the progress below.');
      const prior=await readSkinSetupStatus();if(prior.state==='running')throw new Error('Skin-network setup is already running. Check its PowerShell window or refresh the progress below.');
      const workerRoot=app.isPackaged?path.join(process.resourcesPath,'skin-network'):path.resolve(__dirname,'../skin-network-free');
      const script=path.join(workerRoot,'deploy.ps1');const stat=await fs.lstat(script).catch(error=>{if(error?.code==='ENOENT')return undefined;throw error;});
      if(!stat?.isFile()||stat.isSymbolicLink())throw new Error('The free skin-network setup files are missing from this build. Rebuild the Raichi R29 package first.');
      if(process.platform!=='win32')throw new Error('The one-click skin-network setup is available on Windows builds.');
      const statusFile=skinStatusFile();
      await fs.mkdir(path.dirname(statusFile),{recursive:true});
      await fs.rm(`${statusFile}.pending`,{force:true}).catch(()=>{});
      await fs.writeFile(statusFile,JSON.stringify({state:'running',step:'Starting setup',message:'Opening the visible PowerShell setup window…',updatedAt:Date.now()}),'utf8');
      // Electron has no interactive console. A hidden PowerShell bootstrapper
      // starts a separate, visible console so Wrangler can complete its browser
      // sign-in instead of silently falling back to token-only mode.
      const command="$ErrorActionPreference='Stop'; $argumentLine='-NoLogo -NoProfile -NoExit -ExecutionPolicy Bypass -File \"'+$env:RAICHI_SKIN_SETUP_SCRIPT+'\"'; $started=Start-Process -FilePath 'powershell.exe' -ArgumentList $argumentLine -WorkingDirectory $env:RAICHI_SKIN_SETUP_ROOT -WindowStyle Normal -PassThru; Write-Output ('RAICHI_SETUP_PID='+$started.Id)";
      const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',command],{cwd:workerRoot,stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,RAICHI_SKIN_SETUP_STATUS:statusFile,RAICHI_SKIN_SETUP_SCRIPT:script,RAICHI_SKIN_SETUP_ROOT:workerRoot}});
      skinSetupProcess=child;
      let stdout='',stderr='';child.stdout?.on('data',chunk=>{stdout=(stdout+chunk.toString()).slice(-4000);});child.stderr?.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-4000);});
      try{
        const result=await new Promise<{code:number|null;signal:NodeJS.Signals|null}>((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));});
        if(result.code!==0||!stdout.match(/RAICHI_SETUP_PID=\d+/))throw new Error(`Could not open the interactive setup window.${stderr.trim()?` ${stderr.trim()}`:''}`);
      }catch(error){
        const message=error instanceof Error?error.message:String(error);await fs.writeFile(statusFile,JSON.stringify({state:'error',step:'Could not open setup',message,updatedAt:Date.now()}),'utf8');throw new Error(message);
      }finally{if(skinSetupProcess===child)skinSetupProcess=undefined;}
      return;
    }
    case 'setup:openHelp':{if(typeof input!=='string'||!Object.hasOwn(setupLinks,input))throw new Error('Choose a setup guide.');return shell.openExternal(setupLinks[input as keyof typeof setupLinks]);}
    case 'profiles:inspectArchive':return profileArchives.inspect();
    case 'profiles:importArchive':return profileArchives.import(input);
    case 'profiles:exportArchive':return profileArchives.export(input);
    case 'profiles:favorite':if(typeof input?.favorite!=='boolean')throw new Error('Invalid favorite value.');return repository.updateProfile(text(input?.id),{favorite:input.favorite});
    case 'profiles:rename':{const name=text(input?.name,80).trim();if(!name)throw new Error('Enter a name.');return repository.updateProfile(text(input?.id),{name});}
    case 'profiles:avatar':return repository.setProfileAvatar(text(input?.id),text(input?.dataUrl,300_000));
    case 'profiles:reorder':if(!Array.isArray(input?.ids)||input.ids.some((id:unknown)=>typeof id!=='string'))throw new Error('The profile order is invalid.');return repository.reorderProfiles(input.ids);
    case 'profiles:remove':{const id=text(input?.id);if(fileChanges.has(directoryKey(repository.profile(id).gameDirectory))||launchWriteGate.pending(repository.profile(id).gameDirectory)||launches.list().some(session=>session.profileId===id&&!['exited','failed','canceled'].includes(session.state))||installations.list().some(job=>job.profileId===id&&['queued','downloading','verifying','installing'].includes(job.state)))throw new Error('Finish this profile’s game session or installation before removing it.');return repository.removeProfile(id);}
    case 'content:list':return repository.entries(text(input?.profileId),text(input?.kind) as ContentKind);
    case 'content:launchCheck':return repository.launchContentCheck(text(input?.profileId));
    case 'performance:analyze':return performanceAdvisor!.analyze(text(input?.profileId));
    case 'performance:applyRam':
    case 'performance:undoRam':{
      const id=text(input?.profileId);
      const write=async(budget:import('../src/shared/performance-advice').MemoryBudget)=>{
        const profile=repository.profile(id);
        if(launchWriteGate.pending(profile.gameDirectory))throw Error('Finish preparing this game session before changing launch settings.');
        return launches.settings(id,{...settingsFor(profile),...budget},profile.client);
      };
      return channel==='performance:applyRam'?performanceAdvisor!.applyRam(id,text(input?.checkedAt),write):performanceAdvisor!.undoRam(id,text(input?.receipt),write);
    }
    case 'content:icons':return installations.contentIcons(text(input?.profileId),text(input?.kind) as ContentKind);
    case 'content:open':{const profileId=text(input?.profileId),kind=text(input?.kind) as ContentKind;if(kind==='mods')await repository.assertProfileModsScoped(profileId);const result=await shell.openPath(repository.contentFolder(profileId,kind));if(result)throw new Error(result);return;}
    case 'content:toggle':{const id=text(input?.profileId);return changeContent(id,()=>repository.toggle(id,text(input?.id,240),input?.enabled));}
    case 'content:disableAllMods':{const id=text(input?.profileId);return changeContent(id,()=>repository.disableAllMods(id));}
    case 'content:enableAllMods':{const id=text(input?.profileId);return changeContent(id,()=>repository.enableAllMods(id));}
    case 'content:versionPlan':{const id=text(input?.profileId),profile=repository.profile(id);if(input?.version!==profile.version){if(repository.hasPlaystyles(id))throw Error('Create a separate profile to use Playstyles on another Minecraft version.');await catalog.requireVersion(input?.version);}if(launches.busyDirectory(profile.gameDirectory))throw new Error('Close Minecraft before reviewing a version change.');return installations.planVersionSwitch({profileId:id,version:input.version});}
    case 'content:versionApply':{const planId=text(input?.planId),id=text(input?.profileId);if(!['update','disable-all'].includes(input?.strategy))throw new Error('Choose how to handle the mods.');const jobs=installations.list().filter(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(repository.profile(id).gameDirectory));if(jobs.length)throw new Error('Finish current mod installations before switching versions.');return changeContent(id,()=>installations.applyVersionSwitch({planId,profileId:id,strategy:input.strategy}));}
    case 'content:updatePlan':{const profileId=text(input?.profileId),profile=repository.profile(profileId);if(fileChanges.has(directoryKey(profile.gameDirectory)))throw new Error('Finish current file changes before checking updates.');return contentUpdates.plan({profileId});}
    case 'content:updateApply':{const profileId=text(input?.profileId);return changeContent(profileId,()=>contentUpdates.apply({profileId,planId:input?.planId,selectedIds:input?.selectedIds}));}
    case 'worlds:inspectExport':return worldExports.inspect({profileId:text(input?.profileId),worldId:text(input?.worldId,180)});
    case 'worlds:export':return worldExports.export({ticket:text(input?.ticket,100)});
    case 'worlds:closeExport':return worldExports.release({ticket:text(input?.ticket,100)});
    case 'worlds:reviewRemoval':return worldRecovery.review({profileId:text(input?.profileId),worldId:text(input?.worldId,180)});
    case 'worlds:remove':return worldRecovery.remove({ticket:text(input?.ticket,100)});
    case 'worlds:recovery':return worldRecovery.list({profileId:text(input?.profileId)});
    case 'worlds:restoreRemoved':return worldRecovery.restore({profileId:text(input?.profileId),id:text(input?.id,100),revision:text(input?.revision,100)});
    case 'worlds:closeRemoval':return worldRecovery.release({ticket:text(input?.ticket,100)});
    case 'worldDataPacks:reviewRemoval':return dataPackRecovery.review({profileId:text(input?.profileId),worldId:text(input?.worldId,180),revision:text(input?.revision,80),id:text(input?.id,220)});
    case 'worldDataPacks:remove':return dataPackRecovery.remove({ticket:text(input?.ticket,100)});
    case 'worldDataPacks:recovery':return dataPackRecovery.list({profileId:text(input?.profileId),worldId:text(input?.worldId,180)});
    case 'worldDataPacks:restoreRemoved':return dataPackRecovery.restore({profileId:text(input?.profileId),worldId:text(input?.worldId,180),id:text(input?.id,100),revision:text(input?.revision,100)});
    case 'worldDataPacks:closeRemoval':return dataPackRecovery.release({ticket:text(input?.ticket,100)});
    case 'worldDataPacks:list':{const profileId=text(input?.profileId);if(fileChanges.has(directoryKey(repository.profile(profileId).gameDirectory)))throw new Error('Finish current file changes before reading world data packs.');return worldDataPacks.list(profileId,text(input?.worldId,180));}
    case 'worldDataPacks:setEnabled':{const profileId=text(input?.profileId);return changeContent(profileId,()=>worldDataPacks.setEnabled({profileId,worldId:text(input?.worldId,180),revision:text(input?.revision,80),id:text(input?.id,200),enabled:input?.enabled}));}
    case 'worldDataPacks:import':{const profileId=text(input?.profileId),worldId=text(input?.worldId,180),revision=text(input?.revision,80);if(!['zip','folder'].includes(input?.mode))throw new Error('Choose ZIP files or data-pack folders.');return changeContent(profileId,async()=>{const current=await worldDataPacks.list(profileId,worldId);if(current.revision!==revision)throw new Error('This world changed. Refresh its data packs before importing.');const selection=await dialog.showOpenDialog(main,{title:input.mode==='zip'?'Import data-pack ZIPs':'Import data-pack folders',properties:input.mode==='zip'?['openFile','multiSelections']:['openDirectory','multiSelections'],...(input.mode==='zip'?{filters:[{name:'Minecraft data packs',extensions:['zip']}]}:{})});if(selection.canceled)return {imported:0,skipped:0,warnings:[]};return worldDataPacks.import({profileId,worldId,revision,mode:input.mode,sources:selection.filePaths});});}
    case 'content:import':{const profileId=text(input?.profileId),kind=text(input?.kind) as ContentKind;repository.contentFolder(profileId,kind);if(!['mods','resourcepacks','shaderpacks','schematics','saves','config'].includes(kind))throw new Error('Choose a supported content import.');const mode=input?.mode??'files';if(!['files','folders'].includes(mode)||mode==='folders'&&kind!=='saves')throw new Error('Folder imports are available in Worlds.');if(kind==='mods')await repository.assertProfileModsScoped(profileId);return changeContent(profileId,async()=>{const extensions=kind==='mods'?['jar']:kind==='schematics'?['litematic','schematic','schem','nbt']:kind==='saves'?['zip','dat']:kind==='config'?['json','json5','toml','yaml','yml','properties','txt','cfg','conf','ini']:['zip'];const result=await dialog.showOpenDialog(main,{title:kind==='saves'?mode==='folders'?'Import world folders or a worlds dump':'Import world ZIPs or level.dat files':'Import into your Minecraft folder',properties:mode==='folders'?['openDirectory','multiSelections']:['openFile','multiSelections'],...(mode==='files'?{filters:[{name:kind==='saves'?'Minecraft Java worlds':'Minecraft content',extensions}]}:{})});if(result.canceled)return {imported:0,skipped:0};return repository.importFiles(profileId,kind,result.filePaths);});}
    case 'content:importDropped':{const profileId=text(input?.profileId),kind=text(input?.kind) as ContentKind,paths=input?.paths;if(!['mods','resourcepacks','shaderpacks','schematics','saves','config'].includes(kind))throw new Error('Choose a supported content import.');if(!Array.isArray(paths)||paths.length<1||paths.length>64||paths.some(file=>typeof file!=='string'||!path.isAbsolute(file)||file.length>32767||/[\x00-\x1f]/.test(file)))throw new Error('Drop up to 64 local files from your computer.');repository.contentFolder(profileId,kind);if(kind==='mods')await repository.assertProfileModsScoped(profileId);return changeContent(profileId,()=>repository.importFiles(profileId,kind,paths));}
    case 'preferences:set':return updateLauncherPreferences(input);
    case 'window:lifecycleStatus':return{...launcherLifecycle!.status,login:loginStartup.status()};
    case 'window:setLoginStartup':return loginStartup.set(input?.mode);
    case 'artwork:list':return artwork.list();
    case 'artwork:image':return artwork.image(text(input?.id,80));
    case 'artwork:import':{const selected=await dialog.showOpenDialog(main,{title:'Choose launcher artwork',properties:['openFile'],filters:[{name:'PNG or JPEG image',extensions:['png','jpg','jpeg']}]});return selected.canceled?undefined:artwork.importFile(selected.filePaths[0]);}
    case 'artwork:update':return artwork.update(text(input?.id,80),input?.fields);
    case 'artwork:assign':return artwork.assign(input?.target,input?.choice);
    case 'artwork:remove':return artwork.remove(text(input?.id,80));
    case 'notifications:list':return launcherNotifications!.feed();
    case 'notifications:test':return launcherNotifications!.test();
    case 'character:greeting':{const p=repository.snapshot().preferences,profile=repository.snapshot().profiles.find(row=>row.id===p.homeProfileId);if(!main.isFocused()||!main.isVisible())return{available:false,message:'Character voice pauses while the launcher is away.'};return characterSpeech.greeting(input,profile?.launch?.playerName??'',p.homeVoice===true&&p.homeGreetings!==false&&p.homePlayer!==false);}
    case 'companion:status':return companion!.status();
    case 'companion:awareness':return companionAwareness.update(input);
    case 'companion:install':assertCompanionWriteAllowed();return companion!.install();
    case 'companion:cancel':return companion!.cancel();
    case 'companion:chat':assertCompanionWriteAllowed();if(companionGameActive())throw Error('Local AI pauses while Minecraft is preparing or running, keeping that memory available for your game.');return companion!.chat(input);
    case 'companion:greet':assertCompanionWriteAllowed();if(!main?.isFocused()||!main?.isVisible()||launches!.list().some(row=>['checking','resolving','preparing','starting','running'].includes(row.state)))throw new Error('Open and focus the launcher while Minecraft is stopped to greet your companion.');return companion!.greet(input);
    case 'companion:settings':assertCompanionWriteAllowed();return companion!.update(input);
    case 'companion:clearMemory':assertCompanionWriteAllowed();return companion!.clearMemory();
    case 'companion:chooseStorage':{assertCompanionWriteAllowed();const selected=await dialog.showOpenDialog(main,{title:'Choose local companion AI storage',properties:['openDirectory']});assertCompanionWriteAllowed();return selected.canceled?companion!.status():companion!.chooseStorage(selected.filePaths[0]);}
    case 'companion:speak':{const state=companion!.status();if(!main.isFocused()||!main.isVisible())return{available:false,message:'Voice pauses while the launcher is away.'};return characterSpeech.say(companion!.replyText(text(input?.turnId,100)),!state.settings.muted&&state.settings.enabled);}
    case 'preferences:chooseDirectory':{
      const check=()=>{if(fileChanges.size||launchWriteGate.anyPending()||repository.snapshot().profiles.some(row=>launches.busyDirectory(row.gameDirectory))||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)))throw new Error('Close Minecraft and finish file changes before linking a different Minecraft folder.');};
      check();const result=await dialog.showOpenDialog(main,{title:'Choose your Minecraft folder',defaultPath:repository.snapshot().preferences.linkedDirectory,properties:['openDirectory']});if(result.canceled)return repository.snapshot().preferences;return launchWriteGate.sharedOptions(async()=>{check();return repository.chooseDirectory(result.filePaths[0]);});
    }
    case 'logs:read':return repository.logs(text(input?.profileId),text(input?.filter,160));
    case 'logs:export':{
      repository.profile(text(input?.profileId));const value=text(input?.text,2*1024*1024);
      if(Buffer.byteLength(value,'utf8')>2*1024*1024)throw new Error('Diagnostic export is limited to 2 MB.');
      const selection=await dialog.showSaveDialog(main,{title:'Save redacted diagnostics',defaultPath:`Raichi-diagnostics-${new Date().toISOString().slice(0,10)}.log`,filters:[{name:'Diagnostic log',extensions:['log','txt']}]});
      if(selection.canceled||!selection.filePath)return {saved:false};
      if(!/\.(log|txt)$/i.test(selection.filePath))throw new Error('Choose a .log or .txt file.');
      await fs.writeFile(selection.filePath,redactLog(value),'utf8');return {saved:true,name:path.basename(selection.filePath)};
    }
    case 'worldBackups:list':return worldBackups(text(input?.profileId)).list(input?.worldId===undefined?undefined:text(input.worldId,512));
    case 'worldBackups:create':{const profileId=text(input?.profileId);return changeContent(profileId,()=>worldBackups(profileId).create(text(input?.worldId,512)));}
    case 'worldBackups:automation':return worldBackupAutomation(text(input?.profileId)).view();
    case 'worldBackups:configure':{
      const profileId=text(input?.profileId),worldId=text(input?.worldId,120);
      const worlds=await repository.entries(profileId,'saves');
      if(!worlds.some(row=>row.directory&&row.name===worldId))throw new Error('Choose a world that exists in this profile.');
      return worldBackupAutomation(profileId).configure({worldId,intervalHours:input?.intervalHours,onGameExit:input?.onGameExit,keepAutomatic:input?.keepAutomatic});
    }
    case 'worldBackups:delete':{const profileId=text(input?.profileId);return changeContent(profileId,async()=>{const result=await worldBackups(profileId).remove(text(input?.backupId,80));notify();return result;});}
    case 'worldBackups:restore':{const profileId=text(input?.profileId);return changeContent(profileId,async()=>{const result=await worldBackups(profileId).restore(text(input?.backupId,80));notify();return result;});}
    case 'notes:list':return repository.notes();
    case 'notes:save':return repository.saveNote(input);
    case 'notes:delete':return repository.deleteNote(text(input?.id,80));
    case 'skins:list':return skins.list();
    case 'skins:applied':{const profile=structuredClone(repository.profile(text(input?.profileId))),snapshot=await skins.appliedSnapshot(profile);if(repository.profile(profile.id).gameDirectory!==profile.gameDirectory)throw Error('This profile folder changed while reading its applied skin. Try again.');return snapshot;}
    case 'skins:exportPng':{
      const id=text(input?.id,80),skin=(await skins.list()).find(row=>row.id===id);if(!skin)throw new Error('Choose a saved skin.');
      const filename=skin.name.replace(/[\\/:<>"|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,70)||'Minecraft skin';
      const selection=await dialog.showSaveDialog(main,{title:'Export Minecraft skin',defaultPath:filename+'.png',filters:[{name:'Minecraft skin PNG',extensions:['png']}]});
      if(selection.canceled||!selection.filePath)return {saved:false};
      return skins.exportPng(id,selection.filePath);
    }
    case 'skins:openOfficial':{
      if(input?.target!=='java'&&input?.target!=='bedrock')throw new Error('Choose Java or Bedrock skin instructions.');
      await shell.openExternal(input.target==='java'?'https://www.minecraft.net/en-us/msaprofile/mygames/editskin':'https://www.minecraft.net/en-us/article/what-is-minecraft-skin');return;
    }
    case 'skins:exportBedrock':{
      const id=text(input?.id,80),skin=(await skins.list()).find(row=>row.id===id);if(!skin)throw Error('Choose a saved skin.');
      if(input?.action!=='save'&&input?.action!=='import')throw Error('Choose Save pack or Import into Bedrock.');
      const filename=(skin.name.replace(/[\\/:<>"|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,70)||'Minecraft skin')+'.mcpack';
      if(input.action==='save'){
        const selection=await dialog.showSaveDialog(main,{title:'Save Bedrock skin pack',defaultPath:filename,filters:[{name:'Bedrock skin pack',extensions:['mcpack']}]});
        if(selection.canceled||!selection.filePath)return {saved:false};return skins.exportBedrock(id,selection.filePath);
      }
      await bedrock.requireInstalled();const directory=path.join(repository.directory,'skin-exports'),file=path.join(directory,randomUUID()+'.mcpack');
      const result=await skins.exportBedrock(id,file);await bedrock.requireInstalled();const error=await shell.openPath(file);
      if(error)throw Error('The skin pack was created, but Minecraft could not open it. Use Save Bedrock pack to import it manually.');
      return {...result,importRequested:true};
    }
    case 'skins:delete':return skins.delete(text(input?.id,80));
    case 'skins:share':{
      const profile=repository.profile(text(input?.profileId));
      const skinId=input?.skinId===null?null:text(input?.skinId,80);
      return skins.shareSkin(configuration.view().skinNetworkOrigin,[settingsFor(profile).playerName],skinId);
    }
    case 'skins:apply':{
      const id=text(input?.profileId),profile=repository.profile(id),skinId=input?.skinId===null?null:text(input?.skinId,80);
      const target=input?.target??'profile';if(!['profile','singleplayer','servers','global'].includes(target))throw new Error('Choose a valid skin target.');
      const addresses:string[]=Array.isArray(input?.serverAddresses)?input.serverAddresses.map((value:unknown)=>text(value,253).trim().toLowerCase()):[];
      if(addresses.length>64)throw new Error('Select up to 64 saved servers.');
      let resolverMessage='';
      const skinNetworkOrigin=configuration.view().skinNetworkOrigin;
      if(target==='global'&&skinId!==null&&skinNetworkOrigin){
        try{resolverMessage=await ensureSkinResolver(profile);}catch(error){resolverMessage=error instanceof Error?error.message:'CustomSkinLoader could not be installed for this profile.';}
      }
      const skinSupported=(row:typeof profile)=>supportsLocalSkinRenderer(row);
      if(target!=='global'&&skinId!==null&&!skinSupported(profile))throw new Error('Choose a profile with the bundled Raichi skin renderer, or publish this skin from Player sync.');
      if(target==='servers'){
        if(!addresses.length&&skinId!==null)throw new Error('Select at least one saved server.');
        const saved=await servers.list(id);const allowedAddresses=new Set(saved.rows.map(row=>row.address.trim().toLowerCase()));
        if(addresses.some(address=>!allowedAddresses.has(address)))throw new Error('Choose servers from this profile’s saved server list.');
      }
      // Apply the desired skin to each local folder before publishing shared names.
      const candidates=target==='global'?repository.snapshot().profiles:[profile];
      const assignmentProfiles=target==='global'?candidates:candidates.filter(row=>skinId===null||skinSupported(row));
      const activeInstall=(directory:string)=>installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(directory));
      const assignmentGroups=new Map<string,{directory:string;profiles:typeof assignmentProfiles}>();
      for(const row of assignmentProfiles){const key=directoryKey(row.gameDirectory),group=assignmentGroups.get(key);if(group)group.profiles.push(row);else assignmentGroups.set(key,{directory:row.gameDirectory,profiles:[row]});}
      const targets=[...assignmentGroups.values()];
      for(const group of targets){
        const key=directoryKey(group.directory);
        if(fileChanges.has(key)||launchWriteGate.pending(group.directory)||activeInstall(group.directory))throw new Error(`Finish the current file changes before updating the skin for ${group.profiles[0].name}.`);
      }
      for(const row of assignmentProfiles){
        if(skinId!==null&&supportsLocalSkinRenderer(row)&&!row.client&&launches.busyDirectory(row.gameDirectory))throw new Error(`Close Minecraft before enabling the Raichi client for ${row.name}.`);
      }
      const currentProfiles=repository.snapshot().profiles;
      const appliedLive=skinId!==null&&launches.list().some(session=>{
        if(session.state!=='running')return false;
        const runningProfile=currentProfiles.find(row=>row.id===session.profileId);
        return Boolean(runningProfile?.client&&skinSupported(runningProfile)&&targets.some(group=>directoryKey(group.directory)===directoryKey(runningProfile.gameDirectory)));
      });
      let appliedModel:'classic'|'slim'='classic';
      let skinNetworkStatus:'published'|'removed'|'not-configured'|'failed'='not-configured';let skinNetworkMessage='';
      const enabledHere:typeof assignmentProfiles=[];
      try{
        for(const row of assignmentProfiles){if(skinId!==null&&supportsLocalSkinRenderer(row)&&!row.client){await launches.setClientEnabled(row.id,true);enabledHere.push(row);}}
        for(const group of targets){
          const key=directoryKey(group.directory);fileChanges.add(key);
          try{const applied=await skins.apply(group.directory,skinId,target,addresses,skinNetworkOrigin);appliedModel=applied.model;if(applied.skinNetworkStatus!=='not-configured'||applied.skinNetworkMessage){skinNetworkStatus=applied.skinNetworkStatus;skinNetworkMessage=applied.skinNetworkMessage;}}
          finally{fileChanges.delete(key);}
        }
      }catch(error){
        for(const row of enabledHere.reverse())await launches.setClientEnabled(row.id,false).catch(()=>{});
        throw error;
      }finally{notify();}
      if(target==='global'&&skinNetworkOrigin){
        try{
          const shared=await skins.shareSkin(skinNetworkOrigin,assignmentProfiles.map(row=>settingsFor(row).playerName),skinId);
          if(skinNetworkStatus!=='failed')skinNetworkStatus=shared.skinNetworkStatus;
          skinNetworkMessage=[skinNetworkMessage,shared.skinNetworkMessage].filter(Boolean).join(' ');
        }catch(error){skinNetworkStatus='failed';skinNetworkMessage=[skinNetworkMessage,error instanceof Error?error.message:'The shared skin could not be updated.'].filter(Boolean).join(' ');}
      }
      if(resolverMessage)skinNetworkMessage=[skinNetworkMessage,resolverMessage].filter(Boolean).join(' ');
      notify();const current=repository.profile(id);
      return {profileId:id,profileName:current.name,enabled:skinId!==null,model:appliedModel,clientEnabled:current.client,updatedProfiles:assignmentProfiles.length,skippedProfiles:0,appliedLive,skinNetworkStatus,skinNetworkMessage};
    }
    case 'skins:browseOnline':return skins.browseOnline(input?.query===undefined?'':text(input.query,40),input?.offset===undefined?0:input.offset);
    case 'skins:saveOnline':{const result=await skins.saveOnline(text(input?.id,80));notify();return result;}
    case 'servers:list':return servers.list(text(input?.profileId));
    case 'servers:change':return servers.change(input);
    case 'servers:favorite':return servers.favorite(input);
    case 'servers:status':return servers.status(input);
    case 'skins:update':return skins.update(input);
    case 'skins:searchOnline':return skins.searchOnline(text(input?.username,16));
    case 'skins:import':{const result=await dialog.showOpenDialog(main,{title:'Import Minecraft skins',properties:['openFile','multiSelections'],filters:[{name:'Minecraft skins',extensions:['png']}]});if(result.canceled)return {imported:0,skipped:0};const value=await skins.import(result.filePaths);notify();return value;}
    case 'window:control':if(input==='minimize')main.minimize();else if(input==='maximize')main.isMaximized()?main.unmaximize():main.maximize();else if(input==='close')main.close();else throw new Error('Unknown window action.');return;
    case 'discover:search':return content.search(input);
    case 'curseforge:help':await shell.openExternal('https://docs.curseforge.com/rest-api/');return;
    case 'curseforge:status':return{...await curseForgeKeys.status(),warnings:curseForgeRecoveryWarnings};
    case 'curseforge:setKey':return curseForgeKeys.set(input?.key);
    case 'curseforge:clearKey':return curseForgeKeys.clear();
    case 'curseforge:search':return curseForgeApi.search(input);
    case 'curseforge:project':return curseForgeApi.project(input?.projectId);
    case 'curseforge:files':return(await curseForgeApi.files(input?.projectId,input?.gameVersion,input?.loader)).map(curseForgeFileView);
    case 'curseforge:plan':return changeContent(text(input?.profileId),()=>curseForge.plan(input));
    case 'curseforge:install':return changeContent(text(input?.profileId),()=>curseForge.install(input));
    case 'curseforge:cancel':return curseForge.cancel(text(input?.profileId));
    case 'curseforge:job':return curseForge.job(text(input?.profileId));
    case 'discover:openSource':{if(input?.source!=='curseforge')throw Error('Choose a supported content source.');await shell.openExternal(curseForgeBrowseUrl({kind:input.kind,query:input.query}));return;}
    default:throw new Error('This action is not connected yet.');
  }
}
if(launcherInstance.primary)app.whenReady().then(async()=>{
  startup.phase('application-ready');
  if(checkPackaged)console.log('PACKAGED_CHECK: application ready');
  const previewRoot=process.env.RAICHI_PREVIEW_DATA;
  const dataRoot=await resolveLauncherDataDirectory(app.getPath('userData'),previewRoot);
  repository=new Repository(dataRoot,process.env.LOCALAPPDATA??app.getPath('userData'),process.env.APPDATA??app.getPath('appData'),notify);
  startup.phase('workspace-initializing');
  await repository.initialize();
  performanceAdvisor=new PerformanceAdvisor(repository);
  companion=new CompanionAI(repository.directory,()=>{const state=repository.snapshot(),profile=state.profiles.find(row=>row.id===(companionAwareness.profileId()??state.preferences.homeProfileId));return{profile:profile?{name:profile.name,version:profile.version,loader:profile.loader,playerName:profile.launch?.playerName}:undefined,locale:state.preferences.uiLocale,performance:performanceAdvisor?.summary(profile?.id),launcher:companionAwareness.snapshot(launches?.list()??[],installations?.list()??[])};},()=>{if(main&&!main.isDestroyed())main.webContents.send('raichi:companion-changed');},(folder,quality)=>new CompanionRuntime(folder,fetch,()=>{if(main&&!main.isDestroyed())main.webContents.send('raichi:companion-changed');},quality,app.isPackaged&&existsSync(path.join(process.resourcesPath,'companion-ai'))?path.join(process.resourcesPath,'companion-ai'):process.env.RAICHI_BUNDLED_COMPANION));await companion.initialize();
  loginStartup=new LoginStartup({platform:process.platform,packaged:app.isPackaged,executable:process.execPath,port:{read:options=>app.getLoginItemSettings(options),readNamed:readNamedLoginItem,write:settings=>app.setLoginItemSettings(settings)},readPreferences:()=>repository.snapshot().preferences,saveMode:mode=>repository.preferences({loginStartup:mode})});
  profileArchives=profileArchiveService();
  legacyMigration=new LegacyMigrationService(repository,async()=>{const selected=await dialog.showOpenDialog(main,{title:'Choose the previous RaichiLauncher folder',properties:['openDirectory']});return selected.canceled?undefined:selected.filePaths[0];},workspaceChange);
  externalImport=new ExternalLauncherImport(repository,async()=>{const selected=await dialog.showOpenDialog(main,{title:'Choose an existing Minecraft installation folder',properties:['openDirectory']});return selected.canceled?undefined:selected.filePaths[0];},workspaceChange,async()=>(await catalog.versions()).latest);
  customComponents=new CustomComponents(repository,async()=>{const selected=await dialog.showOpenDialog(main,{title:'Import a custom Raichi launch component',properties:['openFile'],filters:[{name:'Raichi launch component ZIP',extensions:['zip']}]});return selected.canceled?undefined:selected.filePaths[0];},changeContent);
  startup.phase('workspace-ready');
  if(checkPackaged)console.log('PACKAGED_CHECK: workspace initialized');
  skins=new SkinsService(repository.directory,repository.local,repository.media,fetch,notify);
  servers=new ServersService(repository,notify);
  startup.phase('bedrock-initializing');bedrock=new BedrockService(repository.directory,repository.local,repository.roaming);await bedrock.initialize();startup.phase('bedrock-ready');
  catalog=new CatalogService(repository.directory,(url,init)=>net.fetch(url,init));
  launches=new LaunchService(repository,catalog,(url,init)=>net.fetch(url,init),()=>{syncLauncherVisibility();gameProjector?.gameChanged();syncCompanionPause();observeNotifications();if(main&&!main.isDestroyed())main.webContents.send('raichi:launch-changed');void runWorldBackupAutomation();},app.isPackaged?path.join(process.resourcesPath,'client'):path.join(app.getAppPath(),'resources','client'));
  if(checkParallel&&process.env.RAICHI_PARALLEL_CACHE&&path.isAbsolute(process.env.RAICHI_PARALLEL_CACHE))launches.installer.files.reuseRoots.push(process.env.RAICHI_PARALLEL_CACHE);
  gameProjector=new GameProjector(()=>launches.list(),appRoot);
  profileHandoff=new ProfileHandoff(path.join(repository.directory,'profile-handoff'),{allowProfileSwitch:publicTestFeatures.gameProfileHandoff,profiles:()=>repository.snapshot().profiles,sessions:()=>launches.list(),busy:directory=>launches.busyDirectory(directory),review:async(profile,source)=>{
    const original=repository.snapshot().profiles.find(p=>p.id===source.profileId);
    if(launches.busyDirectory(profile.gameDirectory)&&(!original||directoryKey(original.gameDirectory)!==directoryKey(profile.gameDirectory)))throw Error('Another game is using that profile folder.');
    if(fileChanges.has(directoryKey(profile.gameDirectory))||launchWriteGate.pending(profile.gameDirectory)||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(profile.gameDirectory)))throw Error('Finish the file changes or installation before switching to this profile.');
      const playerName=original?.launch?.playerName??'RaichiReview',settings=validSettings({...settingsFor(profile),playerName});
      const support=await launches.checkSupport(profile.version,profile.loader);if(support.loaderStatus==='no-compatible-build'||support.loaderStatus==='could-not-check')throw Error(support.loaderMessage);
      if(settings.javaPath){const runtime=await probeJava(settings.javaPath);if(runtime.major!==support.javaMajor)throw Error('This profile needs Java '+support.javaMajor+'. Update its Java selection in the launcher first.');}
  },start:(id,playerName)=>startLocalGame({profileId:id,playerName,mode:'local'}),notice:message=>{launcherLifecycle?.show();if(main&&!main.isDestroyed())void dialog.showMessageBox(main,{type:'warning',title:'Profile switch needs attention',message});}});
  configureWorldCreation();
  const contentGameBusy=(directory:string)=>launches.busyDirectory(directory)||launchWriteGate.pending(directory)||launchWriteGate.globalBusy();
  curseForgeKeys=new CurseForgeKeyStore(repository.directory,{available:()=>safeStorage.isEncryptionAvailable(),encrypt:value=>safeStorage.encryptString(value),decrypt:value=>safeStorage.decryptString(value)});
  curseForgeApi=new CurseForgeApi(curseForgeKeys,(url,init)=>net.fetch(url,init));curseForge=new CurseForgeService(repository,curseForgeApi,contentGameBusy,notify);curseForgeRecoveryWarnings=await curseForge.initialize();
  content=new Modrinth(!app.isPackaged&&process.argv.includes('--verify-renderer')?rendererContentFixture():(url,init)=>net.fetch(url,init));installations=new Installations(repository,content,notify,directory=>contentGameBusy(directory)||fileChanges.has(directoryKey(directory)),contentGameBusy);startup.phase('installations-initializing');await installations.initialize();playstyles=new PlaystylesService(repository,installations);startup.phase('installations-ready');
  contentUpdates=new ContentUpdates(repository,content,notify,directory=>launches.busyDirectory(directory)||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(directory)));startup.phase('content-updates-recovery');await contentUpdates.initialize();
  contentTransfers=new ContentTransfer(repository,content,installations,directory=>contentGameBusy(directory)||fileChanges.has(directoryKey(directory))||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)&&directoryKey(repository.profile(job.profileId).gameDirectory)===directoryKey(directory)),()=>curseForgeApi);
  worldDataPacks=new WorldDataPacks(repository,notify,directory=>launches.busyDirectory(directory));
  worldRecovery=new WorldRecoveryService(repository,changeContent);dataPackRecovery=new DataPackRecoveryService(repository,worldDataPacks,changeContent);
  worldExports=new WorldExportService(repository,{save:async name=>{const selected=await dialog.showSaveDialog(main,{title:'Export a Minecraft Java world',defaultPath:name,filters:[{name:'Minecraft Java world ZIP',extensions:['zip']}]});return selected.canceled?undefined:selected.filePath;}},changeContent);
  catalogDataPacks=new CatalogDataPacks(repository,content,worldDataPacks,changeContent);
  configuration=new ServiceConfiguration(repository.directory,app.isPackaged?path.join(process.resourcesPath,'service-config.json'):path.resolve(__dirname,'../service-config.json'),app.isPackaged,process.env.RAICHI_MICROSOFT_CLIENT_ID);
  await configuration.initialize();
  runtimePresets=new RuntimePresets(repository.directory,notify);
  music=new MusicService(repository.directory,notify);
  const storageBusy=()=>Boolean(fileChanges.size||launchWriteGate.anyPending()||repository.snapshot().profiles.some(row=>launches.busyDirectory(row.gameDirectory))||installations.list().some(job=>['queued','downloading','verifying','installing'].includes(job.state)));
  storageMaintenance=new StorageMaintenance(repository.directory,{anyBusy:storageBusy,withSafeStorage:operation=>launchWriteGate.sharedOptions(async()=>{if(storageBusy())throw new Error('Close Minecraft and finish downloads or file changes before cleaning storage.');return operation();})});
  looks=new LooksService(repository.directory,{profile:id=>repository.profile(id),readSkin:id=>skins.readSnapshot(id),applySkin:(profile,png,model)=>skins.applySnapshot(profile.gameDirectory,png,model),readCosmetics:cosmeticLoadout,equipCosmetics:(profile,loadout)=>equipCosmetics(profile,loadout,{backup:false}),withProfileChange:changeContent},notify);
  artwork=new ArtworkService(repository,notify);
  media=new MediaService(repository,{saveImage:async(name,format)=>{const selected=await dialog.showSaveDialog(main,{title:'Export edited screenshot',defaultPath:name,filters:[{name:format==='png'?'PNG image':'JPEG image',extensions:format==='png'?['png']:['jpg','jpeg']}]});return selected.canceled?undefined:selected.filePath;}});
  videos=new VideoService(repository.directory,{pickVideo:async()=>{const result=await dialog.showOpenDialog(main,{title:'Open a local video',properties:['openFile'],filters:[{name:'Local video',extensions:['mp4','m4v','webm']}]});return result.canceled?undefined:result.filePaths[0];},pickTool:async()=>{const result=await dialog.showOpenDialog(main,{title:'Choose installed ffmpeg.exe with ffprobe.exe beside it',properties:['openFile'],filters:[{name:'FFmpeg executable',extensions:['exe']}]});return result.canceled?undefined:result.filePaths[0];},saveVideo:async name=>{const result=await dialog.showSaveDialog(main,{title:'Export a new trimmed MP4',defaultPath:name,filters:[{name:'MP4 video',extensions:['mp4']}]});return result.canceled?undefined:result.filePath;}});
  mediaProjects=new MediaProjects(repository.directory,media,videos);
  resourcePackOrder=new ResourcePackOrder(repository,notify,()=>launchWriteGate.anyPending()||repository.snapshot().profiles.some(row=>launches.busyDirectory(row.gameDirectory)));
  modpacks=new ModpackService(repository,{
    pickArchive:async format=>{const result=await dialog.showOpenDialog(main,{title:format==='modrinth'?'Import a Modrinth modpack':'Import a CurseForge modpack',properties:['openFile'],filters:[{name:format==='modrinth'?'Modrinth pack':'CurseForge pack',extensions:format==='modrinth'?['mrpack']:['zip']}]});return result.canceled?undefined:result.filePaths[0];},
    pickDirectory:async()=>{const result=await dialog.showOpenDialog(main,{title:'Import a Prism or MultiMC instance',properties:['openDirectory']});return result.canceled?undefined:result.filePaths[0];},
    save:async name=>{const result=await dialog.showSaveDialog(main,{title:'Export a portable Modrinth pack',defaultPath:name,filters:[{name:'Modrinth pack',extensions:['mrpack']}]});return result.canceled?undefined:result.filePath;}
  },changeContent,{fetcher:(url,init)=>net.fetch(url,init),apiKey:process.env.RAICHI_CURSEFORGE_API_KEY});
  profileDirectories=new ProfileDirectoryService(repository,workspaceChange,async mode=>{const result=await dialog.showOpenDialog(main,{title:mode==='copy'?'Choose where to make the independent profile copy':'Choose an existing private Minecraft folder',properties:['openDirectory']});return result.canceled?undefined:result.filePaths[0];});
  profileDuplication=new ProfileDuplicationService(repository,(operation,source)=>source?changeContent(source.id,operation):workspaceChange(operation));
  syncSets=new SyncSets(repository,workspaceChange,notify);
  dataLocation=new DataLocation(repository,app.getPath('userData'),launcherDataChange,async()=>{const result=await dialog.showOpenDialog(main,{title:'Choose an empty local folder for launcher data',properties:['openDirectory']});return result.canceled?undefined:result.filePaths[0];},()=>{app.relaunch();app.exit(0);});
  startup.phase('services-ready');
  backupAutomationTimer=setInterval(()=>void runWorldBackupAutomation(),30_000);backupAutomationTimer.unref();void runWorldBackupAutomation();
  if(checkPackaged)console.log('PACKAGED_CHECK: services initialized');
  protocol.handle('raichi',async req=>{
    const url=new URL(req.url);
    if(url.host==='audio')return music.handle(req);
    if(url.host==='video')return videos.handle(req);
    if(url.host==='media'){const file=repository.media.get(url.pathname.slice(1));if(!file)return new Response('Not found',{status:404});const response=await net.fetch(pathToFileURL(file).href);const headers=new Headers(response.headers);headers.set('Access-Control-Allow-Origin','raichi://app');return new Response(response.body,{status:response.status,headers});}
    if(url.host!=='app')return new Response('Not found',{status:404});
    const filename=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);const file=path.resolve(appRoot,filename);
    if(file!==appRoot&&!file.startsWith(appRoot+path.sep))return new Response('Not found',{status:404});
    return net.fetch(pathToFileURL(file).href);
  });
  session.defaultSession.setPermissionRequestHandler((_web,_permission,callback)=>callback(false));
  const area=screen.getPrimaryDisplay().workAreaSize;
  const verifyRenderer=!app.isPackaged&&process.argv.includes('--verify-renderer');
  const hiddenCheck=verifyRenderer||checkPackaged;
  main=new BrowserWindow({width:Math.min(1440,area.width),height:Math.min(940,area.height),minWidth:Math.min(1000,area.width),minHeight:Math.min(680,area.height),frame:false,backgroundColor:'#101116',title:'Raichi',show:checkPackageVisible||checkVisible,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,backgroundThrottling:!hiddenCheck,offscreen:hiddenCheck&&!checkPackageVisible}});
  startup.phase('window-created');
  gameWindowPolicy=new GameWindowPolicy(main);
  gameVisibilityMonitor=new GameVisibilityMonitor({
    policy:gameWindowPolicy,
    currentPid:()=>launches.list().find(session=>session.id===gameWindowLaunchId&&session.state==='running')?.pid,
    gameReady:pid=>launches.list().some(session=>session.pid===pid&&session.state==='running'&&session.stage==='Minecraft is ready'),
    hasActiveGames:()=>launches.hasActiveSessions(),
    preferences:()=>windowPolicyPreferences(repository.snapshot().preferences),probe:probeVisibleGameWindow,
  });
  launcherLifecycle=new LauncherLifecycle({window:main,available:process.platform==='win32',quit:()=>app.quit(),manualBackground:()=>gameWindowPolicy?.backgrounded(),gameOwnsMinimize:()=>gameWindowPolicy?.ownsMinimize??false,closedToTray:()=>launcherNotifications?.closedToTray(),createTray:actions=>{
    const icon=nativeImage.createFromPath(app.isPackaged?path.join(process.resourcesPath,'raichi.ico'):path.join(app.getAppPath(),'resources','raichi.ico'));if(icon.isEmpty())throw Error('Raichi’s tray icon is unavailable.');const tray=new Tray(icon);let noticeClick:(()=>void)|undefined;try{tray.setToolTip('Raichi');tray.setContextMenu(Menu.buildFromTemplate([{id:'show-raichi',label:'Show Raichi',click:actions.show},{type:'separator'},{id:'quit-raichi',label:'Quit Raichi',click:actions.quit}]));tray.on('click',actions.show);tray.on('double-click',actions.show);tray.on('balloon-click',()=>{const click=noticeClick;noticeClick=undefined;click?.();});return{isDestroyed:()=>tray.isDestroyed(),destroy:()=>{noticeClick=undefined;tray.destroy();},notify:(title:string,message:string,onClick:()=>void)=>{noticeClick=onClick;tray.displayBalloon({title,content:message,iconType:'info',noSound:true,respectQuietTime:true});}};}catch(error){tray.destroy();throw error;}
  }});
  try{launcherLifecycle.apply(repository.snapshot().preferences);}catch{/* A failed optional tray keeps the normal window available. Status explains the failure. */}
  launcherNotifications=new LauncherNotifications({preferences:()=>repository.snapshot().preferences.notificationPolicy,focused:()=>main.isVisible()&&!main.isMinimized()&&main.isFocused(),desktopAvailable:()=>launcherLifecycle?.notificationsAvailable??false,desktop:(notice,onClick)=>launcherLifecycle?.notify(notice.title,notice.message,onClick)??false,open:profileId=>{launcherLifecycle?.show();if(profileId&&repository.snapshot().profiles.some(row=>row.id===profileId))main.webContents.send('raichi:notification-open',profileId);},changed:()=>{if(!main.isDestroyed())main.webContents.send('raichi:notifications-changed');}});
  launcherNotifications.prime(launches.list(),installations.list());
  main.on('close',event=>launcherLifecycle?.closeRequested(event,launches.hasActiveSessions()));main.on('minimize',()=>launcherLifecycle?.minimized());
  main.on('query-session-end',()=>launcherLifecycle?.beginQuit());main.on('session-end',()=>launcherLifecycle?.beginQuit());
  main.on('closed',()=>gameVisibilityMonitor?.close());
  main.on('show',()=>gameWindowPolicy?.revealed());main.on('restore',()=>gameWindowPolicy?.revealed());
  main.webContents.on('did-fail-load',(_event,code,_description,_url,isMainFrame)=>startup.pageLoadFailed(code,isMainFrame));
  main.webContents.on('render-process-gone',(_event,details)=>startup.rendererGone(details.reason,details.exitCode));
  main.webContents.on('preload-error',(_event,_preload,error)=>startup.failure('renderer',error));
  main.on('unresponsive',()=>startup.failure('window-unresponsive',new Error('Unresponsive')));
  main.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  main.webContents.on('will-navigate',(event,url)=>{if(!trusted(url))event.preventDefault();});
  ipcMain.handle('raichi:request',async(event,channel,input)=>{
    if(event.sender!==main.webContents||event.senderFrame!==main.webContents.mainFrame||!trusted(event.senderFrame.url))return {ok:false,error:{code:'UNTRUSTED',message:'This action is unavailable.'}};
    try{return {ok:true,value:await request(text(channel,80),input)};}catch(error){return {ok:false,error:{code:error instanceof LaunchConflict?error.code:'ACTION_FAILED',message:error instanceof Error?error.message:'The action could not be completed.'}};}
  });
  let initialPlacement=false;const placeInitially=()=>{if(hiddenCheck||initialPlacement)return;initialPlacement=true;if(loginStartup.shouldStartMinimized(process.argv)&&!launcherInstance.revealPending)launcherLifecycle!.startMinimized();else main.show();startup.phase('window-shown');};
  main.once('ready-to-show',placeInitially);
  main.on('focus',notify);
  main.on('focus',syncCompanionPause);main.on('blur',()=>companion?.setAway(true));main.on('hide',()=>companion?.setAway(true));
  if(checkPackaged){main.webContents.on('did-fail-load',(_event,code,description,url)=>console.error('PACKAGED_CHECK: load failed',code,description,url));main.webContents.on('render-process-gone',(_event,details)=>console.error('PACKAGED_CHECK: renderer stopped',details.reason));}
  if(checkPackaged)console.log('PACKAGED_CHECK: loading packaged page');
  startup.phase('page-loading');
  main.webContents.setZoomFactor(repository.snapshot().preferences.uiScale);
  await main.loadURL('raichi://app/');
  startup.phase('page-loaded');
  // A few Windows drivers never emit ready-to-show when the home scene uses
  // the animated WebGL player preview. The page is already loaded here, so
  // make the window visible instead of leaving a healthy launcher hidden.
  placeInitially();launcherInstance.ready(()=>launcherLifecycle?.show());
  if(checkVisible){const {checkVisibleStartup}=await import('./check-visible-startup');await checkVisibleStartup(main,repository.directory,app.getVersion(),hiddenCheck);startup.phase('renderer-ready');app.exit(0);return;}
  if(checkParallel){const {checkParallelLaunch}=await import('./check-parallel-launch');await checkParallelLaunch(main,launches,repository.directory);app.exit(0);return;}
  if(checkPackaged){
    const { checkPackage }=await import('./check-package');
    const savedList=launches.list.bind(launches);
    await checkPackage(main,repository.directory,app.getVersion(),session=>{
      launches.list=session?()=>[session,...savedList()]:savedList;
      main.webContents.send('raichi:launch-changed');
    });app.exit(0);
  }
  if(verifyRenderer){
    const { verify }=await import('./verify-renderer');
    await verify(main);app.quit();
  }
}).catch(error=>{startup.failure('initialization',error);const message=error instanceof Error?error.stack??error.message:'Workspace initialization failed.';if(checkPackaged||checkParallel||checkVisible||!app.isPackaged&&process.argv.includes('--verify-renderer')){console.error(message);app.exit(1);}else{dialog.showErrorBox('Raichi could not open',message);app.quit();}});
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{if(!launcherInstance.primary)return;launcherLifecycle?.beginQuit();gameVisibilityMonitor?.close();backupAutomationClosing=true;if(backupAutomationTimer)clearInterval(backupAutomationTimer);startup.phase('shutdown');launcherNotifications?.close();worldRecovery?.close();dataPackRecovery?.close();modpacks?.close();legacyMigration?.close();externalImport?.close();contentTransfers?.close();customComponents?.close();media?.close();mediaProjects?.close();videos?.close();music?.close();catalogDataPacks?.close();companion?.close();worldCreations?.close();profileHandoff?.close();gameProjector?.close();launches?.close();installations?.close();launcherLifecycle?.close();repository?.close();});
