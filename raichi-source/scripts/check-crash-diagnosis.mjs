import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await build({entryPoints:['electron/game/crash-diagnosis.ts'],bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/crash-diagnosis-check.cjs'});
const {diagnoseMinecraftExit,recentMinecraftCrashReports,minecraftStartupStage}=createRequire(import.meta.url)('../dist-electron/crash-diagnosis-check.cjs');
await build({entryPoints:['electron/game/launch.ts'],bundle:true,platform:'node',format:'cjs',outfile:'dist-electron/crash-launch-integration-check.cjs'});
const {LaunchService}=createRequire(import.meta.url)('../dist-electron/crash-launch-integration-check.cjs');
const checks=[];const check=(name,test)=>{test();checks.push(name);};
// Native stack excerpt from the observed Sodium crash, without personal game data.
const native='java.lang.RuntimeException: Exception thrown while executing job\nCaused by: java.lang.OutOfMemoryError\n at org.lwjgl.system.MemoryUtil.nmemReallocChecked(MemoryUtil.java:501)\n at net.caffeinemc.mods.sodium.client.render.chunk.vertex.builder.ChunkMeshBufferBuilder.reallocate(ChunkMeshBufferBuilder.java:67)';
const unsupportedOpenGL='GLFW error 65542: WGL: The driver does not appear to support OpenGL.';
const failedWindow='[Render thread/WARN]: Failed to create window:\ncom.mojang.blaze3d.platform.Window$WindowInitFailed: '+unsupportedOpenGL;
check('The observed 0xC0000005 Windows startup crash is diagnosed without guessing the culprit',()=>{
  for(const code of [3221225477,-1073741819]){const result=diagnoseMinecraftExit(code,'Initializing installed mods',2);assert.equal(result.kind,'windows-native-crash');assert.match(result.message,/STATUS_ACCESS_VIOLATION/);assert.match(result.message,/does not identify the failing driver/);assert.match(result.message,/without altering your existing worlds or mods/);}
  assert.equal(diagnoseMinecraftExit(3221225477,unsupportedOpenGL,2).kind,'graphics-api');
});
check('Observed Sodium allocation failure is native memory, without increasing Java RAM advice',()=>{const result=diagnoseMinecraftExit(1,native);assert.equal(result.kind,'native-memory');assert.match(result.message,/Increasing Java RAM can make this failure worse/);});
check('Java heap and graphics memory have distinct diagnoses',()=>{assert.equal(diagnoseMinecraftExit(1,'java.lang.OutOfMemoryError: Java heap space').kind,'heap-memory');assert.equal(diagnoseMinecraftExit(1,'GL error GL_OUT_OF_MEMORY').kind,'graphics-memory');});
check('The reported WGL error gets graphics-driver guidance',()=>{
  const result=diagnoseMinecraftExit(1,unsupportedOpenGL);
  assert.equal(result.kind,'graphics-api');
  assert.equal(result.stage,'Minecraft could not start OpenGL');
  assert.match(result.message,/graphics driver from your PC maker or GPU vendor/);
  assert.match(result.message,/Windows Graphics settings/);
});
check('Unsupported OpenGL versions and legacy pixel format failures use the same diagnosis',()=>{
  assert.equal(diagnoseMinecraftExit(1,'GLFW error 65543: WGL: The driver does not support the requested OpenGL version').kind,'graphics-api');
  assert.equal(diagnoseMinecraftExit(1,'org.lwjgl.LWJGLException: Pixel format not accelerated').kind,'graphics-api');
});
check('Unrelated GLFW failures and OpenGL fallback warnings do not become a driver diagnosis',()=>{
  assert.equal(diagnoseMinecraftExit(1,'GLFW error 65542: Vulkan loader not found'),undefined);
  assert.equal(diagnoseMinecraftExit(0,unsupportedOpenGL),undefined);
  assert.equal(diagnoseMinecraftExit(1,unsupportedOpenGL+'\nRAICHI_GAME_READY: title screen initialized'),undefined);
});
check('Minecraft catches a fatal window startup error and can return zero',()=>{
  assert.equal(diagnoseMinecraftExit(0,failedWindow).kind,'graphics-api');
  assert.equal(diagnoseMinecraftExit(0,failedWindow+'\nRAICHI_GAME_READY: title screen initialized'),undefined);
});
check('Observed Windows resource initialization hang is not mislabeled memory exhaustion',()=>{const result=diagnoseMinecraftExit(3489660927,'Reloading ResourceManager: vanilla, fabric-api\nCreated: 2048x2048x4 minecraft:textures/atlas/blocks.png-atlas\nInvalidCredentialsException: Status: 401');assert.equal(result.kind,'windows-hang');assert.match(result.stage,/resource initialization/);assert.match(result.message,/does not identify the cause/);assert.match(result.message,/No memory failure was established/);assert.equal(diagnoseMinecraftExit(-805306369,'Loading 157 mods').kind,'windows-hang');});
check('A hang after readiness is distinguished from an initial texture load',()=>{
  const result=diagnoseMinecraftExit(3489660927,'Reloading ResourceManager: changed pack',5);
  assert.equal(result.stage,'Minecraft stopped responding');
  assert.match(result.message,/after Minecraft reported it was ready/);
});
check('Authentication warnings do not establish a crash cause',()=>{assert.equal(diagnoseMinecraftExit(1,'Failed to fetch user properties\nInvalidCredentialsException: Status: 401'),undefined);assert.equal(diagnoseMinecraftExit(0,'Stopping!'),undefined);});
check('Startup parser surfaces mod/resource/texture stages and a real readiness marker',()=>{assert.equal(minecraftStartupStage('Loading 157 mods:\n').stage,'Loading 157 installed mod components');assert.equal(minecraftStartupStage('Loading 157 mods:\nConstructing components for puzzleslib:common').rank,2);assert.equal(minecraftStartupStage('Reloading ResourceManager: vanilla').rank,3);assert.equal(minecraftStartupStage('Created: 512x512x0 minecraft:textures/atlas/particles.png-atlas').rank,4);assert.equal(minecraftStartupStage('RAICHI_GAME_READY: title screen initialized').rank,5);assert.equal(minecraftStartupStage('Status: 401'),undefined);});
check('Parser accepts stdout tokens split between process chunks after reassembly',()=>{const first='Loading 15',second='7 mods:\n';assert.equal(minecraftStartupStage(first),undefined);assert.equal(minecraftStartupStage(first+second).rank,1);});
const fixture=await fs.mkdtemp(path.resolve('../checks/crash-diagnosis-'));
try{
  const game=path.join(fixture,'game'),folder=path.join(game,'crash-reports');await fs.mkdir(folder,{recursive:true});const now=Date.now();
  const old=path.join(folder,'crash-2026-11-04_23.55.14-client.txt');await fs.writeFile(old,native);await fs.utimes(old,(now-60000)/1000,(now-60000)/1000);
  assert.deepEqual(await recentMinecraftCrashReports(game,now),[]);checks.push('A previous session’s memory crash is excluded from a new hang diagnosis');
  const fresh=path.join(folder,'crash-2026-11-06_01.00.00-client.txt');await fs.writeFile(fresh,'New runtime exception');await fs.writeFile(path.join(folder,'unrelated-notes.txt'),native);
  const found=await recentMinecraftCrashReports(game,now);assert.equal(found.length,1);assert.equal(found[0].text,'New runtime exception');checks.push('Only normal newly written Minecraft client reports are considered');
  const vmGame=path.join(fixture,'vm-game');
  await fs.mkdir(vmGame);
  const vmReport=path.join(vmGame,'hs_err_pid4321.log');
  await fs.writeFile(vmReport,'Native memory allocation (mmap) failed to map reserved memory.');
  assert.deepEqual(await recentMinecraftCrashReports(vmGame,now,4320),[]);
  assert.equal((await recentMinecraftCrashReports(vmGame,now,4321))[0].name,'hs_err_pid4321.log');
  await fs.utimes(vmReport,(now-60000)/1000,(now-60000)/1000);
  assert.deepEqual(await recentMinecraftCrashReports(vmGame,now,4321),[]);
  checks.push('Only the current PID JVM crash report is eligible, including without a Minecraft crash folder');
  await fs.writeFile(fresh,'x'.repeat(700000));assert.equal((await recentMinecraftCrashReports(game,now))[0].text.length,512*1024);checks.push('Large crash report reads are bounded to 512 KiB');
  assert.deepEqual(await recentMinecraftCrashReports(game,NaN),[]);checks.push('Invalid session start times never admit arbitrary old reports');
  // Exercise production exit/output methods with a disposable in-memory session;
  // no Java executable or Minecraft process is launched.
  const log=path.join(fixture,'launch.log');await fs.writeFile(log,'');
  const session={id:'fixture-session',profileId:'fixture-profile',state:'running',stage:'Java started · initializing Minecraft',started:new Date(now-100).toISOString(),log,completed:0,total:0,downloadedBytes:0};
  const active={controller:new AbortController(),profile:{id:'fixture-profile',gameDirectory:game,playtime:0},session,tail:'',logWrites:Promise.resolve(),written:0,preparedAt:now-100};
  const service=Object.create(LaunchService.prototype);Object.assign(service,{active:new Map([[session.id,active]]),sessions:[session],lastNotice:0,changed(){},repository:{profile:()=>active.profile,updateProfile:async()=>{} }});
  service.append(active,'[Raichi stage] Starting Minecraft; Java started · initializing Minecraft\n');
  service.gameOutput(active,'Using Java runtime defaults.\n');
  assert.equal(active.startupRank,undefined);
  checks.push('Launcher status lines do not masquerade as game startup progress');
  service.gameOutput(active,'Loading 157 mods:\n');assert.equal(session.stage,'Loading 157 installed mod components');
  service.gameOutput(active,'Reloading ResourceManager: vanilla\n');assert.equal(session.stage,'Loading game resources and fonts');
  service.gameOutput(active,'Delayed log line: Initializing old mod\n');assert.equal(session.stage,'Loading game resources and fonts');
  await active.logWrites;assert.match(await fs.readFile(log,'utf8'),/\[Raichi stage .*completed after \d+ ms/);checks.push('Actual launch output advances monotonic user-visible phases and logs stage durations');
  await service.exited(active,3489660927);assert.equal(session.state,'failed');assert.equal(session.stage,'Minecraft stopped during resource initialization');assert.match(session.error,/STATUS_APPLICATION_HANG/);assert.doesNotMatch(session.error,/reported a failed native/);assert.equal(service.active.size,0);checks.push('Actual launch exit attaches truthful hang diagnosis and completes session cleanup');
  const graphicsLog=path.join(fixture,'graphics-launch.log');
  const graphicsSession={...session,id:'graphics-session',state:'running',log:graphicsLog};
  const graphics={...active,profile:{...active.profile,gameDirectory:vmGame},session:graphicsSession,tail:'',logWrites:Promise.resolve(),written:0,cleanup:undefined,startupRank:undefined,startupTail:undefined};
  service.active.set(graphicsSession.id,graphics);service.sessions.push(graphicsSession);
  service.gameOutput(graphics,failedWindow+'\n');
  await service.exited(graphics,0);
  assert.equal(graphicsSession.state,'failed');
  assert.equal(graphicsSession.errorKind,'graphics-api');
  assert.match(await service.log(graphicsSession.id),/Crash diagnosis: graphics-api/);
  assert.equal(service.active.size,0);
  checks.push('Actual launch exit treats Minecraft’s silent window failure as failed and leaves the profile available to retry');
  const verboseLog=path.join(fixture,'verbose-launch.log');
  const verboseSession={...session,id:'verbose-session',state:'running',log:verboseLog,pid:4321};
  const badArgs=path.join(fixture,'unremovable-args');
  await fs.mkdir(badArgs);
  const verbose={...active,profile:{...active.profile,gameDirectory:vmGame},session:verboseSession,tail:'',logWrites:Promise.resolve(),written:0,cleanup:undefined,startupRank:undefined,startupTail:undefined,argsFile:badArgs};
  service.active.set(verboseSession.id,verbose);service.sessions.push(verboseSession);
  service.gameOutput(verbose,'RAICHI_GAME_READY: title screen initialized\n');
  service.gameOutput(verbose,'🚀'.repeat(1_050_000));
  service.gameOutput(verbose,'\nLast game output\n');
  await service.exited(verbose,3489660927);
  const saved=await fs.readFile(verboseLog,'utf8'),visible=await service.log(verboseSession.id);
  assert.ok(Buffer.byteLength(saved)<=4_000_000);
  assert.doesNotMatch(saved,/\uFFFD/u);
  assert.doesNotMatch(visible,/\uFFFD/u);
  assert.match(saved,/RAICHI_GAME_READY: title screen initialized/);
  assert.match(visible,/Last game output/);
  assert.match(visible,/Crash diagnosis: windows-hang/);
  assert.match(visible,/after Minecraft reported it was ready/);
  assert.match(visible,/temporary launch files could not be removed/);
  assert.equal(service.active.size,0);
  checks.push('Verbose UTF-8 output retains final crash evidence and cleanup failures still release the folder for retry');
  const linked=path.join(fixture,'linked-game');
  try{await fs.symlink(game,linked,'junction');assert.deepEqual(await recentMinecraftCrashReports(linked,now),[]);checks.push('Linked game roots are excluded from crash report lookup');}
  catch(error){if(!['EPERM','EACCES','ENOTSUP'].includes(error.code))throw error;checks.push('Linked-root check skipped: Windows did not permit fixture junction creation');}
}finally{const root=path.resolve('../checks'),target=path.resolve(fixture);if(path.dirname(target)!==root)throw Error('Unsafe disposable fixture cleanup path');await fs.rm(target,{recursive:true,force:true});}
console.log(JSON.stringify({status:'PASS',checks,scope:'Pure diagnosis and startup-stage parser, bounded disposable crash-report filesystem fixtures only. No Minecraft process or user files changed.'},null,2));
