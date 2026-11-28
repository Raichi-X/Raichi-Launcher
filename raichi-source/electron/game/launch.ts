import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn,type ChildProcess} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {StringDecoder} from 'node:string_decoder';
import type {GameSession,LaunchSettings,Profile,JavaRuntime} from '../../src/shared/contracts';
import {LaunchConflict} from '../../src/shared/launch-conflict';
import {Repository} from '../repository';
import {CatalogService} from '../catalog';
import {GameFiles,below,safeDirectory,validFile,gameDirectoryKey,gameDirectoryKeysOverlap,type Fetcher} from './files';
import {GameInstaller} from './installer';
import {discoverJava,probeJava} from './java';
import {javaMajor,launchArguments,validateMetadata,allowed,environment} from './metadata';
import {RuntimeService} from './runtime';
import {SharedControls,stampNamedOptionsVersion} from './shared-controls';
import {preferIPv6ForMinecraft} from './address-family';
import {raichiSkinResolverArguments} from './authlib-injector';
import {BundledClientStage} from './client';
import {loaderAtLeast} from '../../src/shared/client-builds';
import {gameEnvironment,launchEnvironment,launchHook,runLaunchHook} from './launch-extras';
import {quickPlaySupport,quickPlayWorldId} from './quick-play';
import {captureQuickPlayWorld,assertQuickPlayWorld,prepareQuickPlayWorld,type BoundQuickPlayWorld} from './quick-play-world';
import type {WorldQuickPlaySupport} from '../../src/shared/world-quick-play';
import {garbageCollectors,type GarbageCollectorSupport} from '../../src/shared/java-controls';
import {collectorSetting,collectorArguments,collectorConflicts,collectorAvailable,checkedCollectorArguments} from './java-controls';
import {processWrapper,spawnWrappedGame} from './process-wrapper';
import{assertJavaArgumentEncoding,writeJavaArgumentFile}from'./java-argument-encoding';
import{diagnoseMinecraftExit,recentMinecraftCrashReports,minecraftStartupStage}from'./crash-diagnosis';
export const defaultLaunchSettings:LaunchSettings={memoryMb:4096,minMemoryMb:512,width:0,height:0,javaPath:'',loaderVersion:'',playerName:'',jvmArguments:[]};
const logTailCharacters=30_000;
// Retain the beginning for launch context and leave room for the last activity
// and exit diagnosis even when a mod produces megabytes of output.
const logPrefixBytes=4_000_000-128_000;
export function settingsFor(profile:Profile):LaunchSettings{return {...defaultLaunchSettings,...profile.launch};}
export function validSettings(input:any):LaunchSettings{
  if(!input||Object.keys(input).some(k=>!Object.hasOwn(defaultLaunchSettings,k)&&!['fullscreen','environment','beforeLaunch','afterExit','garbageCollector','processWrapper'].includes(k)))throw new Error('Unsupported launch setting.');
  const v={...defaultLaunchSettings,...input};const maxMemory=Math.min(65536,Math.floor(os.totalmem()/1024/1024));
  if(!Number.isInteger(v.memoryMb)||v.memoryMb<512||v.memoryMb>maxMemory||!Number.isInteger(v.minMemoryMb)||v.minMemoryMb<256||v.minMemoryMb>v.memoryMb)throw new Error('Choose a memory allocation between 512 MB and your available physical RAM.');
  if(!Number.isInteger(v.width)||!Number.isInteger(v.height)||!((v.width===0&&v.height===0)||(v.width>=640&&v.width<=7680&&v.height>=480&&v.height<=4320)))throw new Error('Use the default resolution, or enter a width and height of at least 640 × 480.');
  if(typeof v.javaPath!=='string'||v.javaPath.length>1000||(v.javaPath&&(!path.isAbsolute(v.javaPath)||path.basename(v.javaPath).toLowerCase()!=='java.exe')))throw new Error('Choose java.exe using Browse.');
  if(typeof v.loaderVersion!=='string'||!/^$|^[\w.+-]{1,80}$/.test(v.loaderVersion))throw new Error('Invalid loader version.');
  if(typeof v.playerName!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(v.playerName))throw new Error('Use a local player name of 3–16 letters, numbers or underscores.');
  if(!Array.isArray(v.jvmArguments)||v.jvmArguments.length>40||v.jvmArguments.some((a:unknown)=>typeof a!=='string'||!a.startsWith('-')||a.length>2000||/[\r\n\0]/.test(a)||/^(?:-Xmx|-Xms|-javaagent|-agentlib|-agentpath|-Djava\.library\.path|-Draichi\.launcherBridge)|^(?:-cp|-classpath|--class-path|--module-path|-jar)(?:=|:|$)/i.test(a)))throw new Error('Enter one JVM option per line. Memory, classpath, native paths and Java agents are managed by Raichi.');
  if(v.fullscreen!==undefined&&typeof v.fullscreen!=='boolean')throw new Error('Choose windowed or fullscreen.');
  collectorSetting(v.garbageCollector);collectorConflicts(v.garbageCollector,v.jvmArguments);
  const environment=launchEnvironment(v.environment),beforeLaunch=launchHook(v.beforeLaunch),afterExit=launchHook(v.afterExit),wrapper=processWrapper(v.processWrapper);
  return {...v,fullscreen:v.fullscreen??false,environment,...(beforeLaunch?{beforeLaunch}:{}),...(afterExit?{afterExit}:{}),...(wrapper?{processWrapper:wrapper}:{})};
}
interface Active {controller:AbortController;profile:Profile;process?:ChildProcess;stop?:()=>void;session:GameSession;tail:string;logWrites:Promise<unknown>;written:number;truncated?:boolean;preparedAt?:number;stageAt?:number;startupTail?:string;startupRank?:number;natives?:string;argsFile?:string;controlsPrepared?:boolean;settings?:LaunchSettings;world?:BoundQuickPlayWorld;cleanup?:Promise<void>}
export class LaunchService {
  beforeClientSpawn?: (profile:Profile,session:GameSession,playerName:string)=>Promise<string|undefined>;
  readonly installer:GameInstaller;readonly runtimes:RuntimeService;readonly client:BundledClientStage;private controls:SharedControls;private active=new Map<string,Active>();private sessions:GameSession[]=[];private javaCache?:{at:number;rows:JavaRuntime[]};private lastNotice=0;
  constructor(readonly repository:Repository,catalog:CatalogService,fetcher:Fetcher,private changed:()=>void,clientDirectory=path.join(process.cwd(),'resources','client')){
    this.installer=new GameInstaller(new GameFiles(path.join(repository.directory,'minecraft'),fetcher,[repository.snapshot().preferences.linkedDirectory,path.join(repository.local,'RaichiLauncher')],path.join(repository.directory,'game-file-verification-v1.json')),catalog);
    this.runtimes=new RuntimeService(this.installer.files);this.controls=new SharedControls(repository.directory,()=>repository.snapshot().preferences.linkedDirectory);
    this.client=new BundledClientStage(clientDirectory,repository.directory);
  }
  list(){return structuredClone(this.sessions);}
  async checkSupport(version:string,loader:string){
    if(!['vanilla','fabric','forge','quilt','neoforge'].includes(loader))throw new Error('Choose Vanilla, Fabric, Forge, Quilt or NeoForge.');
    await this.installer.catalog.requireVersion(version);
    const entry=await this.installer.catalog.entry(version),signal=AbortSignal.timeout(20000);
    const metadata=validateMetadata(await this.installer.files.checkedJSON(`versions/${version}/${version}.json`,entry.url,entry.sha1!,undefined,signal),version);
    const matching=this.repository.snapshot().profiles.find(row=>row.version===version&&row.loader===loader);
    const profile:Profile=matching??{id:`support-${version}-${loader}`,name:'Support check',version,loader,group:'',favorite:false,gameDirectory:this.repository.snapshot().preferences.linkedDirectory,folderName:'support-check',source:'new',client:false,playtime:0};
    let loaderStatus:'available'|'requires-install'|'no-compatible-build'|'could-not-check'='available',loaderVersion='',loaderMessage='Vanilla is the base game profile; it does not require an additional loader.';
    try{
      const resolved=await this.installer.resolve(profile,settingsFor(profile),signal);loaderVersion=resolved.loaderVersion;
      if(loader!=='vanilla')loaderMessage=`A ${loader} profile for Minecraft ${version} was resolved${loaderVersion?` (${loaderVersion})`:''}.`;
    }catch(error){
      const detail=error instanceof Error?error.message:'The loader check failed.';
      if(/is not installed in the selected Minecraft folder/i.test(detail)){
        if(loader==='forge'||loader==='neoforge'){
          try{
            if(await this.installer.publishedBuild(loader,version,signal)){
              loaderStatus='requires-install';
              loaderMessage=`A compatible official ${loader} release is available for Minecraft ${version}. Raichi can install it on first launch after the verified Minecraft client file is present.`;
            }else{
              loaderStatus='no-compatible-build';
              loaderMessage=`The official ${loader} release catalog has no build for Minecraft ${version}.`;
            }
          }catch(catalogError){
            loaderStatus='could-not-check';
            const reason=catalogError instanceof Error?catalogError.message:'The official loader catalog could not be read.';
            loaderMessage=`Could not verify ${loader} for Minecraft ${version}: ${reason}`;
          }
        }else {loaderStatus='requires-install';loaderMessage=detail;}
      }
      // A 404 from the loader's official version/profile endpoint is an explicit
      // compatibility result. Keep transport/server failures in the separate
      // could-not-check state so a temporary outage never looks like no support.
      else if(/no compatible loader version was found|Game service returned 404/i.test(detail)){loaderStatus='no-compatible-build';loaderMessage=`${loader} does not publish a compatible loader profile for Minecraft ${version}.`}
      else {loaderStatus='could-not-check';loaderMessage=`Could not verify ${loader} for Minecraft ${version}: ${detail}`;}
    }
    const artifact=metadata.downloads.client,relative=`versions/${version}/${version}.jar`;
    let gameFilesReady=false;
    for(const root of [this.installer.files.root,...this.installer.files.reuseRoots]){
      if(await validFile(below(root,relative),artifact.sha1,artifact.size,signal)){gameFilesReady=true;break;}
    }
    const build=this.client.buildFor(profile);
    let clientStatus:'available'|'not-applicable'|'not-available'|'loader-too-old'=loader==='vanilla'?'not-applicable':'not-available';
    let clientMessage=`This launcher has no exact bundled Raichi client for Minecraft ${version} on ${loader}.`;
    if(build){
      try{await this.client.verify(build,signal);clientStatus=loaderVersion&&!loaderAtLeast(loaderVersion,build.minimumLoader)?'loader-too-old':'available';clientMessage=clientStatus==='loader-too-old'?`Raichi requires Fabric ${build.minimumLoader} or later.`:`Raichi ${build.clientVersion} is bundled and loads automatically with this profile. Open it in game with Right Shift.`;}
      catch(error){clientMessage=error instanceof Error?error.message:'The bundled client could not be verified.';}
    }
    return {version,loader,javaMajor:javaMajor(metadata),loaderStatus,loaderVersion,loaderMessage,gameFilesReady,gameFilesMessage:gameFilesReady?'Verified Minecraft files are ready.':'Minecraft files will download from Mojang and be verified when you press Play.',clientStatus,clientMessage};
  }
  async java(){if(this.javaCache&&Date.now()-this.javaCache.at<300000)return structuredClone(this.javaCache.rows);const rows=await discoverJava([path.join(this.installer.files.root,'runtimes'),path.join(this.repository.roaming,'.minecraft','runtime'),path.join(this.repository.local,'RaichiLauncher','runtimes')]);this.javaCache={at:Date.now(),rows};return rows;}
  async collectors(profileId:string,javaPath:unknown):Promise<GarbageCollectorSupport>{
    const profile=this.repository.profile(profileId);if(typeof javaPath!=='string'||javaPath.length>1000)throw Error('Choose a Java runtime first.');
    const signal=AbortSignal.timeout(60000),metadata=await this.installer.resolveVanilla(profile.version,signal),required=javaMajor(metadata),java=javaPath?await probeJava(javaPath):(await this.java()).find(row=>row.major===required);
    if(java&&java.major!==required)throw Error(`This profile requires Java ${required}; the selected runtime is Java ${java.major}.`);
    const collectors=[];for(const row of garbageCollectors){if(row.id==='automatic'){collectors.push({id:row.id,available:true,reason:'Use the runtime defaults.'});continue;}if(!java){collectors.push({id:row.id,available:false,reason:'The matching Java runtime is not installed yet.'});continue;}try{collectorArguments(row.id,java.major);const available=await collectorAvailable(java,row.id,signal);collectors.push({id:row.id,available,reason:available?'Accepted by this exact Java executable.':'Not supplied by this Java executable.'});}catch(error){signal.throwIfAborted();collectors.push({id:row.id,available:false,reason:error instanceof Error?error.message:'Collector unavailable.'});}}
    return {java,requiredJava:required,collectors,message:java?`Checked Java ${java.version}. This check does not benchmark Minecraft.`:`Java ${required} will be installed on first Play. Automatic remains available; check again after installation.`};
  }
  // Existing identity/RAM forms always send client:false. That legacy argument
  // must never be interpreted as an explicit client opt-out.
  async settings(profileId:string,settings:unknown,_legacyClient:unknown){const profile=this.repository.profile(profileId);if(this.busyDirectory(profile.gameDirectory))throw new Error('Close the game or cancel its preparation before changing launch settings.');const valid=validSettings(settings);if(valid.javaPath)await probeJava(valid.javaPath);return this.repository.updateProfile(profileId,{launch:valid,client:await this.client.enabled(profile)});}
  async setClientEnabled(profileId:string,enabled:unknown){const profile=this.repository.profile(profileId);if(this.busyDirectory(profile.gameDirectory))throw new Error('Close the game before changing its client integration.');if(typeof enabled!=='boolean')throw new Error('Choose whether this profile uses the bundled client.');await this.client.setEnabled(profile,enabled);return this.repository.updateProfile(profileId,{client:enabled});}
  useSharedKeybindSource(profileId:string){
    return this.controls.seedFromProfile(this.repository.profile(profileId),this.repository.snapshot().profiles);
  }
  keybindBackups(){return this.controls.backups();}
  restoreSharedKeybinds(kind:'manual'|'previous'){return this.controls.restoreBackup(kind,this.repository.snapshot().profiles);}
  private preparations:Promise<void>=Promise.resolve();
  hasActiveSessions(){return this.active.size>0;}
  private linkedOptionsAvailable=()=>!this.busyDirectory(this.repository.snapshot().preferences.linkedDirectory);
  busyDirectory(directory:string){return this.activeProfileForDirectory(directory)!==undefined;}
  activeProfileForDirectory(directory:string):Profile|undefined{
    const key=gameDirectoryKey(directory);
    return [...this.active.values()].find(a=>gameDirectoryKeysOverlap(gameDirectoryKey(a.profile.gameDirectory),key))?.profile;
  }
  async assertDirectoryIdle(directory:string){
    const absolute=path.resolve(directory);
    const key=gameDirectoryKey(absolute);
    if(path.relative(absolute,key))throw Error('Choose a Minecraft folder without links or junctions.');
    if(this.busyDirectory(key))throw new LaunchConflict('GAME_FOLDER_BUSY','A game is already running or preparing in this Minecraft folder.');
  }
  async worldSupport(profileId:string,worldId:string):Promise<WorldQuickPlaySupport>{
    const profile=structuredClone(this.repository.profile(profileId)),signal=AbortSignal.timeout(25000);if(this.busyDirectory(profile.gameDirectory))throw Error('Close Minecraft before opening this world from the launcher.');
    quickPlayWorldId(worldId);const vanilla=await this.installer.resolveVanilla(profile.version,signal),support=quickPlaySupport(vanilla,(rules,features)=>allowed(rules,{...environment,features:{has_custom_resolution:false,is_demo_user:false,...features}}));if(!support.supported)return support;
    const bound=await captureQuickPlayWorld(this.repository,profile,worldId,signal);await assertQuickPlayWorld(this.repository,bound);if(this.busyDirectory(profile.gameDirectory))throw Error('Close Minecraft before opening this world from the launcher.');return support;
  }
  async start(input:{profileId:string;mode:'local';playerName:string;worldId?:string},syncDeferred=false):Promise<GameSession>{
    if(input?.mode!=='local')throw new Error('Microsoft sign-in is pending. Choose an explicit local session for this preview.');
    const profile=structuredClone(this.repository.profile(input.profileId));
    if(profile.playstyle?.recipe?.state==='pending')throw Error('Finish this Playstyle’s preset installation before launching it.');
    profile.client=await this.client.enabled(profile);
    if(profile.client!==this.repository.profile(profile.id).client)await this.repository.updateProfile(profile.id,{client:profile.client});
    const settings=validSettings({...settingsFor(profile),playerName:input.playerName});
    await this.assertDirectoryIdle(profile.gameDirectory);
    const world=input.worldId===undefined?undefined:await captureQuickPlayWorld(this.repository,profile,input.worldId);
    await this.assertDirectoryIdle(profile.gameDirectory);
    if(this.busyDirectory(profile.gameDirectory))throw new LaunchConflict('GAME_FOLDER_BUSY','A game is already running or preparing in this Minecraft folder.');
    if([...this.active.values()].some(row=>row.settings?.playerName.toLowerCase()===settings.playerName.toLowerCase()&&!['failed','exited','canceled'].includes(row.session.state)))throw new LaunchConflict('LOCAL_PLAYER_BUSY','That local player name is already running. Choose a different name for your alt.');
    const id=randomUUID(),now=new Date().toISOString();const log=path.join(this.repository.directory,'launch-logs',id+'.log');
    const session:GameSession={id,profileId:profile.id,profileName:profile.name,playerName:settings.playerName,state:'checking',stage:'Checking your setup',completed:0,total:0,downloadedBytes:0,started:now,updated:now,client:profile.client,log};
    const active:Active={profile,settings,session,controller:new AbortController(),tail:'',logWrites:Promise.resolve(),written:0,world};this.active.set(id,active);this.sessions=[session,...this.sessions].slice(0,100);
    try{await safeDirectory(path.dirname(log));await fs.writeFile(log,`Raichi local session\nProfile: ${profile.name}\nMinecraft: ${profile.version} (${profile.loader})\nGame directory: ${profile.gameDirectory}\nRaichi in-game client: ${profile.client?'Bundled; preparing automatically':'Not enabled for this profile'}\nOnline authentication: none; local play only\n`,{flag:'wx'});}catch(error){this.active.delete(id);this.sessions=this.sessions.filter(s=>s.id!==id);throw error;}this.changed();
    if(syncDeferred)this.append(active,'Automatic sync sets were skipped while another game or preparation was active. This instance uses its saved files.\n');
    if([...this.active.values()].some(a=>a!==active&&['checking','resolving','preparing'].includes(a.session.state)))this.update(active,{stage:'Queued behind another Minecraft setup'});
    const run=this.preparations.then(()=>{active.controller.signal.throwIfAborted();return this.run(active,settings);});
    this.preparations=run.catch(error=>this.fail(active,error)).catch(()=>{});
    return structuredClone(session);
  }
  private update(active:Active,fields:Partial<GameSession>,immediate=true){
    const now=Date.now();
    if(fields.stage&&fields.stage!==active.session.stage){const elapsed=Math.max(0,now-(active.stageAt??Date.parse(active.session.started)));this.append(active,`[Raichi stage ${new Date(now).toISOString()}] ${active.session.stage} completed after ${elapsed} ms; ${fields.stage}\n`);active.stageAt=now;}
    Object.assign(active.session,fields,{updated:new Date(now).toISOString()});if(immediate||now-this.lastNotice>180){this.lastNotice=now;this.changed();}
  }
  private append(active:Active,value:string){
    const clean=value.replace(/(access[_ -]?token|authorization|bearer)([=: ]+)[^\s]+/gi,'$1$2[redacted]');
    const tail=(active.tail+clean).slice(-logTailCharacters);
    active.tail=/^[\uDC00-\uDFFF]/.test(tail)?tail.slice(1):tail;
    if(active.truncated)return;
    const bytes=Buffer.from(clean);
    let length=Math.min(bytes.length,logPrefixBytes-active.written);
    if(length<bytes.length){
      active.truncated=true;
      // The byte limit can fall in the middle of a UTF-8 character.
      while(length>0&&(bytes[length]&0xc0)===0x80)length--;
    }
    if(length===0)return;
    active.written+=length;
    active.logWrites=active.logWrites.then(()=>fs.appendFile(active.session.log,bytes.subarray(0,length))).catch(()=>{});
  }
  private gameOutput(active:Active,value:string){
    this.append(active,value);
    if(active.controller.signal.aborted||active.startupRank===5)return;
    active.startupTail=((active.startupTail??'')+value).slice(-logTailCharacters);
    const progress=minecraftStartupStage(active.startupTail);
    if(progress&&progress.rank>(active.startupRank??-1)){
      active.startupRank=progress.rank;
      if(progress.rank===5)active.startupTail=undefined;
      this.update(active,{stage:progress.stage},progress.rank===5);
    }
  }
  private async run(active:Active,settings:LaunchSettings){
    const signal=active.controller.signal;const profile=active.profile;const addressPreference=preferIPv6ForMinecraft().catch(()=>false);await safeDirectory(profile.gameDirectory);
    this.update(active,{state:'resolving',stage:'Resolving Minecraft version'});const vanilla=await this.installer.resolveVanilla(profile.version,signal);signal.throwIfAborted();const required=javaMajor(vanilla);
    if(active.world){const support=quickPlaySupport(vanilla,(rules,features)=>allowed(rules,{...environment,features:{has_custom_resolution:settings.width>0&&settings.height>0,is_demo_user:false,...features}}));if(!support.supported)throw Error(support.message);this.append(active,`Selected local world: ${active.world.worldId}\n`);}
    this.update(active,{stage:`Checking Java ${required}`});const java=settings.javaPath?await probeJava(settings.javaPath):((await this.java()).find(row=>row.major===required)??await this.runtimes.prepare(vanilla,required,signal,(stage,completed,total)=>this.update(active,{stage,completed,total},false),bytes=>this.update(active,{downloadedBytes:active.session.downloadedBytes+bytes},false)));if(java.major!==required)throw new Error(`This profile requires Java ${required}; the selected runtime is Java ${java.major}.`);this.javaCache=undefined;signal.throwIfAborted();
    const gcArgs=await checkedCollectorArguments(java,settings.garbageCollector,signal);
    if(gcArgs.length)this.append(active,'Garbage collector: '+garbageCollectors.find(row=>row.id===settings.garbageCollector)!.name+' (checked against this Java runtime)\n');
    let resolved:Awaited<ReturnType<GameInstaller['resolve']>>;
    try{resolved=await this.installer.resolve(profile,settings,signal,vanilla);}
    catch(error){
      const needsOfficialInstall=(profile.loader==='forge'||profile.loader==='neoforge')&&error instanceof Error&&/is not installed in the selected Minecraft folder/i.test(error.message);
      if(!needsOfficialInstall)throw error;
      settings.loaderVersion=await this.installer.installPublishedLoader(profile,settings,java.path,vanilla,signal,stage=>this.update(active,{stage}),bytes=>this.update(active,{downloadedBytes:active.session.downloadedBytes+bytes},false));
      signal.throwIfAborted();resolved=await this.installer.resolve(profile,settings,signal,vanilla);
    }
    this.update(active,{state:'preparing',stage:'Verifying game files'});
    for(const note of resolved.compatibilityNotes??[])this.append(active,'Compatibility: '+note+'\n');
    const prepared=await this.installer.prepare(profile,resolved,signal,(stage,completed,total)=>this.update(active,{stage,completed,total},false),bytes=>this.update(active,{downloadedBytes:active.session.downloadedBytes+bytes},false));active.natives=prepared.natives;signal.throwIfAborted();
    this.update(active,{stage:profile.client?'Preparing bundled Raichi client':'Checking managed client files'});
    const integrated=await this.client.prepare(profile,resolved.loaderVersion,java.major,signal,profile.client);
    this.append(active,integrated.enabled?`Raichi ${integrated.version}: checksum verified and loaded through Fabric automatically. Right Shift opens the client.\n`:'Raichi client: not loaded for this profile.\n');
    if(integrated.backups)this.append(active,`Preserved ${integrated.backups} previous Raichi client file(s) in raichi-client-backups.\n`);
    const preferIPv6=await addressPreference;if(preferIPv6)this.append(active,'Network route check: IPv4 is unavailable and IPv6 works; preferring IPv6 for this Minecraft session.\n');
    let skinResolverArgs:string[]=[];
    try{skinResolverArgs=await raichiSkinResolverArguments(profile,this.installer.files.root,this.installer.files.fetcher,signal);if(skinResolverArgs.length)this.append(active,'Raichi skin sync: shared profile lookup is ready.\n');}
    catch(error){this.append(active,`Raichi skin sync is unavailable for this launch: ${error instanceof Error?error.message:String(error)}\n`);}
    const args=[...gcArgs,...launchArguments(resolved.vanilla,resolved.loader,settings,prepared,settings.playerName,preferIPv6,skinResolverArgs,active.world?.worldId)];const childEnv=gameEnvironment(settings.environment);
    if(profile.client&&this.beforeClientSpawn)try{const bridge=await this.beforeClientSpawn(profile,structuredClone(active.session),settings.playerName);if(bridge)args.unshift('-Draichi.launcherBridge='+bridge);}catch(error){this.append(active,'In-game profile switching is unavailable for this session: '+(error instanceof Error?error.message:'The local bridge could not open.')+'\n');}
    const argumentEncoding=await assertJavaArgumentEncoding(java,[...args,path.join(this.repository.directory,'launch-logs')],signal);
    let processArgs=args;if(java.major>=9){const argsFile=path.join(this.repository.directory,'launch-logs',active.session.id+'.args');await writeJavaArgumentFile(argsFile,args,signal,argumentEncoding);active.argsFile=argsFile;processArgs=['@'+argsFile];}
    this.append(active,`Java: ${java.version}\nLoader: ${resolved.loaderVersion||'Vanilla'}\nVerified classpath: ${prepared.classpath.length} entries\n`);
    if(settings.beforeLaunch?.enabled){this.update(active,{stage:'Running your before-launch action'});const result=await runLaunchHook(settings.beforeLaunch,profile.gameDirectory,childEnv,signal,reason=>this.append(active,`Before launch: ${reason}\n`));this.append(active,result==='continued'?'Before-launch action failed; continued as configured.\n':'Before-launch action completed.\n');}
    this.update(active,{stage:'Synchronizing shared controls',completed:0,total:0});
    const controlsWarning=await this.controls.beforeLaunch(profile,this.linkedOptionsAvailable);
    if(controlsWarning)this.append(active,`Shared controls were saved. The linked Minecraft copy could not be updated: ${controlsWarning}\n`);
    active.controlsPrepared=true;
    signal.throwIfAborted();
    if(prepared.client)await stampNamedOptionsVersion(profile,prepared.client);
    if(active.world){this.update(active,{stage:'Checking selected world before launch'});const held=await prepareQuickPlayWorld(this.repository,active.world,signal);try{held.assertHeld();signal.throwIfAborted();}finally{await held.release();}signal.throwIfAborted();}
    this.update(active,{state:'starting',stage:settings.processWrapper?.enabled?'Starting your game wrapper':'Starting Minecraft',completed:0,total:0});
    const wrapped=settings.processWrapper?.enabled?await spawnWrappedGame({wrapper:settings.processWrapper,java:java.path,args:processArgs,directory:profile.gameDirectory,environment:childEnv,script:path.join(this.repository.directory,'launch-logs',active.session.id+'-wrapper.ps1'),signal}):undefined;
    const child=wrapped?.child??spawn(java.path,processArgs,{cwd:profile.gameDirectory,env:childEnv,shell:false,windowsHide:java.major>=9,stdio:['ignore','pipe','pipe']});active.process=child;active.stop=wrapped?.stop??(()=>child.kill());
    for(const stream of [wrapped?.stdout??child.stdout,wrapped?.stderr??child.stderr]){
      const decoder=new StringDecoder('utf8');
      stream!.on('data',(chunk:Buffer)=>{const value=decoder.write(chunk);if(value)this.gameOutput(active,value);});
      stream!.once('end',()=>{const remainder=decoder.end();if(remainder)this.gameOutput(active,remainder);});
    }
    let accepted=false;child.once('close',code=>{if(accepted)void this.exited(active,code);});
    const actualPid=wrapped?await wrapped.started:await new Promise<number|undefined>((resolve,reject)=>{child.once('spawn',()=>resolve(child.pid));child.once('error',reject);});accepted=true;active.preparedAt=Date.now();
    child.once('error',error=>{if(wrapped)this.append(active,'The owned game wrapper reported a process error; waiting for its job to close.\n');else void this.fail(active,error);});
    if(signal.aborted){active.stop();return;}this.update(active,{state:'running',stage:active.startupRank!==undefined?active.session.stage:'Java started · initializing Minecraft',pid:actualPid});
    try{await this.repository.updateProfile(profile.id,{lastPlayed:new Date().toISOString(),launch:{...settings,loaderVersion:resolved.loaderVersion}});}catch(error){this.append(active,'Profile history could not be saved. The game remains running.\n');}
  }
  private clean(active:Active){
    active.cleanup??=this.finishCleanup(active);
    return active.cleanup;
  }
  private async finishCleanup(active:Active){
    try{
      const removals:Promise<void>[]=[];
      if(active.argsFile)removals.push(fs.rm(active.argsFile,{force:true}));
      if(active.natives){
        const root=path.resolve(this.installer.files.root,'natives'),target=path.resolve(active.natives);
        if(path.dirname(target)===root&&/^[\w-]+$/.test(path.basename(target)))removals.push(fs.rm(target,{recursive:true,force:true}));
      }
      const results=await Promise.allSettled(removals);
      if(results.some(row=>row.status==='rejected'))this.append(active,'Some temporary launch files could not be removed.\n');
      await active.logWrites;
      if(active.truncated)await fs.appendFile(active.session.log,`\n[Raichi log limit reached. Showing the final session output below.]\n${active.tail}`);
    }finally{this.active.delete(active.session.id);}
  }
  private async fail(active:Active,error:unknown){if(!this.active.has(active.session.id))return;const canceled=active.controller.signal.aborted;const message=error instanceof Error?error.message:String(error);this.append(active,`\n${canceled?'Canceled':message}\n`);this.update(active,{state:canceled?'canceled':'failed',stage:canceled?'Launch canceled':'Launch needs attention',error:canceled?undefined:message});if(active.process&&!active.process.killed)active.process.kill();await this.clean(active).catch(()=>{});}
  private async exited(active:Active,code:number|null){
    if(!this.active.has(active.session.id))return;
    let canceled=active.controller.signal.aborted;const hang=code!==null&&(code>>>0)===0xCFFFFFFF;
    const reports=!canceled&&code!==0?await recentMinecraftCrashReports(active.profile.gameDirectory,active.preparedAt??Date.parse(active.session.started),active.session.pid):[];
    if(!this.active.has(active.session.id))return;canceled=active.controller.signal.aborted;
    const diagnosis=!canceled?diagnoseMinecraftExit(code,active.tail+'\n'+reports.map(report=>report.text).join('\n'),active.startupRank):undefined;
    const error=canceled?undefined:diagnosis?.message??(code!==0?`Minecraft exited with code ${code??'unknown'}. Open this session’s launch log for the exact error.`:undefined);
    this.append(active,`\nMinecraft exited: ${code??'unknown'}${hang?' (0xCFFFFFFF, STATUS_APPLICATION_HANG)':''}\n`);
    if(reports.length)this.append(active,'Crash reports from this session: '+reports.map(report=>report.name).join(', ')+'\n');
    if(diagnosis)this.append(active,'Crash diagnosis: '+diagnosis.kind+' · '+diagnosis.message+'\n');
    const exitStage=canceled?'Game stopped':error?diagnosis?.stage??(hang?'Minecraft stopped responding':'Minecraft closed with an error'):'Minecraft closed';
    this.update(active,{state:canceled?'canceled':error?'failed':'exited',stage:exitStage,exitCode:code??undefined,error,errorKind:diagnosis?.kind});
    try{
      if(active.controlsPrepared)try{
        const controlsWarning=await this.controls.afterExit(active.profile,!canceled&&!error&&code===0,this.linkedOptionsAvailable);
        if(controlsWarning)this.append(active,`Shared controls were saved. The linked Minecraft copy could not be updated: ${controlsWarning}\n`);
      }catch(cause){this.append(active,`Shared controls could not be synchronized: ${cause instanceof Error?cause.message:String(cause)}\n`);}
      if(!canceled&&active.settings?.afterExit?.enabled){
        this.update(active,{stage:'Running your after-exit action'});
        try{
          const result=await runLaunchHook(active.settings.afterExit,active.profile.gameDirectory,gameEnvironment(active.settings.environment),active.controller.signal,reason=>this.append(active,`After exit: ${reason}\n`));
          this.append(active,result==='continued'?'After-exit action failed; continued as configured.\n':'After-exit action completed.\n');
          this.update(active,{stage:exitStage});
        }catch(cause){
          this.append(active,'After-exit action did not finish successfully.\n');
          this.update(active,{state:active.controller.signal.aborted?'canceled':'failed',stage:'After-exit action needs attention',error:active.controller.signal.aborted?undefined:cause instanceof Error?cause.message:'The after-exit action failed.',errorKind:undefined});
        }
      }
      const minutes=Math.max(0,(Date.now()-(active.preparedAt??Date.now()))/60000);
      try{const profile=this.repository.profile(active.profile.id);await this.repository.updateProfile(profile.id,{playtime:profile.playtime+minutes});}catch{}
    }finally{await this.clean(active).catch(()=>{});this.changed();}
  }
  async cancel(id:string){const active=this.active.get(id);if(!active)throw new Error('This game session is no longer active.');active.controller.abort();if(active.process){active.stop?.();this.update(active,{stage:'Stopping Minecraft'});}else this.update(active,{stage:'Canceling preparation'});}
  async log(id:string){const row=this.sessions.find(s=>s.id===id);if(!row)throw new Error('Launch session not found.');const active=this.active.get(id);if(active)return active.tail;const h=await fs.open(row.log,'r');try{const stat=await h.stat();const count=Math.min(stat.size,logTailCharacters);const b=Buffer.alloc(count);const {bytesRead}=await h.read(b,0,count,stat.size-count);let start=0;while(start<bytesRead&&(b[start]&0xc0)===0x80)start++;return b.subarray(start,bytesRead).toString('utf8');}finally{await h.close();}}
  close(){for(const active of this.active.values())if(!active.process||active.session.state!=='running')active.controller.abort();}
}
