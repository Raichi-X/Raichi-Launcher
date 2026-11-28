import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const verification=path.resolve('../verification'),compiled=path.join(verification,'content-workflow-classes');
await fs.mkdir(verification,{recursive:true});
await build({entryPoints:['electron/repository.ts','electron/content/installations.ts','electron/game/zip.ts'],bundle:true,platform:'node',format:'cjs',outdir:compiled,outExtension:{'.js':'.cjs'}});
// Bundle the real dispatcher while preventing application startup. Only test
// services and the native file picker are substituted; no user files are read.
await build({entryPoints:['electron/main.ts'],bundle:true,platform:'node',format:'cjs',outfile:path.join(compiled,'dispatcher.cjs'),plugins:[{name:'isolated-dispatcher',setup(build){
  build.onResolve({filter:/^electron$/},()=>({path:'electron',namespace:'fixture'}));
  build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`export const app={getVersion:()=>"2.0.0-preview.67",getPath:()=>${JSON.stringify(verification)},setPath(){},whenReady:()=>new Promise(()=>{}),on(){}};export const protocol={registerSchemesAsPrivileged(){}};export const dialog={showOpenDialog:async(_window,options)=>{const fixture=globalThis.__contentDialog;fixture.options.push(options);return fixture.selection;},showSaveDialog:async(_window,options)=>{const fixture=globalThis.__contentSave;fixture.options.push(options);return fixture.selection;}};export const BrowserWindow=class{},Tray=class{};export const Menu={},nativeImage={};export const ipcMain={};export const net={};export const screen={};export const session={};export const shell={};export const safeStorage={};export const desktopCapturer={};`,loader:'js'}));
  build.onLoad({filter:/[\\/]electron[\\/]main\.ts$/},async args=>({contents:await fs.readFile(args.path,'utf8')+`\nexport function fixtureDispatcher(services:any){repository=services.repository;launches=services.launches;installations=services.installations;catalog=services.catalog;main=services.main;return request;}`,loader:'ts'}));
}}]});
const require=createRequire(import.meta.url),{Repository}=require(path.join(compiled,'repository.cjs')),{Installations}=require(path.join(compiled,'content/installations.cjs')),{crc32}=require(path.join(compiled,'game/zip.cjs'));
const fixture=await fs.mkdtemp(path.join(verification,'content-workflows-')),passed=[];
const check=(condition,message)=>{assert.ok(condition,message);passed.push(message);};
function zip(contents){
  const chunks=[],central=[];let offset=0;
  for(const [name,text] of Object.entries(contents)){
    const body=Buffer.from(text),encoded=Buffer.from(name),crc=crc32(body),header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt32LE(crc,14);header.writeUInt32LE(body.length,18);header.writeUInt32LE(body.length,22);header.writeUInt16LE(encoded.length,26);chunks.push(header,encoded,body);
    const row=Buffer.alloc(46);row.writeUInt32LE(0x02014b50);row.writeUInt16LE(20,4);row.writeUInt16LE(20,6);row.writeUInt16LE(0x800,8);row.writeUInt32LE(crc,16);row.writeUInt32LE(body.length,20);row.writeUInt32LE(body.length,24);row.writeUInt16LE(encoded.length,28);row.writeUInt32LE(offset,42);central.push(row,encoded);offset+=header.length+encoded.length+body.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22),count=Object.keys(contents).length;end.writeUInt32LE(0x06054b50);end.writeUInt16LE(count,8);end.writeUInt16LE(count,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...chunks,directory,end]);
}
const mod=(id,version='1.0')=>zip({'fabric.mod.json':JSON.stringify({id,version,name:id})});
let changes=0;
const repository=new Repository(path.join(fixture,'data'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{changes++;});
try{
  await repository.initialize();const profile=await repository.create({name:'Fixture',version:'1.21.11',loader:'fabric',shared:true,playerName:'FixturePlayer'}),mods=repository.contentFolder(profile.id,'mods');await fs.mkdir(mods,{recursive:true});
  const bad=mod('badoptimizations');await fs.writeFile(path.join(mods,'BadOptimizations.jar'),bad);await fs.writeFile(path.join(mods,'BadOptimizations.jar.disabled'),bad);await fs.writeFile(path.join(mods,'BadOptimizations-copy.jar.disabled'),bad);await fs.writeFile(path.join(mods,'readme.txt'),'not a mod');
  let rows=await repository.entries(profile.id,'mods');check(rows.length===1&&rows[0].enabled&&rows[0].copies===3,'Byte-identical active/disabled mod copies form one inventory row, with explicit copy count.');
  let result=await repository.enableAllMods(profile.id);check(result.enabled===0&&result.skipped===2&&result.conflicts.length===0,'Enable all reuses the active BadOptimizations copy without a filename-collision failure.');
  const off=await repository.disableAllMods(profile.id);check(off.disabled===1&&(await fs.readdir(mods)).every(name=>!name.endsWith('.jar')),'Disable all removes every active JAR even when its exact disabled copy already exists.');check((await fs.readFile(path.join(mods,'BadOptimizations.jar.disabled'))).equals(bad),'The original disabled JAR is never overwritten.');
  check((await fs.readdir(mods)).filter(name=>name.endsWith('.jar.disabled')).length===3,'Disabling an exact active/disabled duplicate retains every original JAR as a disabled file in the same mods folder.');
  check((await repository.disableAllMods(profile.id)).disabled===0,'Repeating Disable all is idempotent.');
  const backups=await fs.readdir(path.join(repository.directory,'backups'));check(backups.length>0&&(await fs.readFile(path.join(repository.directory,'backups',backups[0]))).equals(bad),'Original active bytes are backed up before changing their filename.');
  result=await repository.enableAllMods(profile.id);check(result.enabled===1&&(await fs.readdir(mods)).filter(name=>name.endsWith('.jar')).length===1,'Enable all activates exactly one copy from identical disabled copies.');
  result=await repository.enableAllMods(profile.id);check(result.enabled===0&&result.skipped===2&&result.conflicts.length===0,'Repeating Enable all keeps one active copy and does not change saved duplicates.');
  await fs.writeFile(path.join(mods,'BadOptimizations-new.jar.disabled'),mod('badoptimizations','2.0'));await fs.writeFile(path.join(mods,'Useful.jar.disabled'),mod('useful'));
  result=await repository.enableAllMods(profile.id);check(result.enabled===1&&result.conflicts.some(value=>value.includes('another release')),'A different known release stays disabled while an unrelated mod can still enable.');
  await fs.writeFile(path.join(mods,'collision.jar'),'active original');await fs.writeFile(path.join(mods,'collision.jar.disabled'),'different saved copy');result=await repository.enableAllMods(profile.id);check(result.conflicts.some(value=>value.includes('different contents')),'Different contents at the active filename are reported and preserved.');check(await fs.readFile(path.join(mods,'collision.jar'),'utf8')==='active original'&&await fs.readFile(path.join(mods,'collision.jar.disabled'),'utf8')==='different saved copy','Filename collisions never overwrite either active or saved bytes.');
  await repository.disableAllMods(profile.id);const collisionFiles=await fs.readdir(mods);check(await fs.readFile(path.join(mods,'collision.jar.disabled'),'utf8')==='different saved copy'&&(await Promise.all(collisionFiles.filter(name=>name.startsWith('collision.raichi-')).map(name=>fs.readFile(path.join(mods,name),'utf8')))).includes('active original'),'Disable all safely gives a unique disabled filename to a different-content collision.');
  await repository.enableAllMods(profile.id);
  for(const kind of ['resourcepacks','shaderpacks']){const folder=repository.contentFolder(profile.id,kind);await fs.mkdir(folder,{recursive:true});await fs.writeFile(path.join(folder,'Pack.zip'),zip({'pack.mcmeta':'{}'}));await fs.copyFile(path.join(folder,'Pack.zip'),path.join(folder,'Pack-copy.zip'));await fs.writeFile(path.join(folder,'Pack.zip.txt'),'shader settings sidecar');const inventory=await repository.entries(profile.id,kind);check(inventory.length===1&&inventory[0].copies===2,`${kind}: identical ZIP copies collapse and .zip.txt sidecars are excluded.`);}
  const vanilla=await repository.create({name:'Snapshot',version:'26.4-snapshot-5',loader:'vanilla',shared:true,playerName:'FixturePlayer'});let onlineCalls=0;const provider={hashes:async()=>{onlineCalls++;throw new Error('Network must not be used');}};const service=new Installations(repository,provider,()=>{});const plan=await service.planVersionSwitch({profileId:vanilla.id,version:vanilla.version});check(onlineCalls===0&&plan.compatible.length===0&&plan.unavailable.length>0,'Vanilla snapshot preflight classifies mod JARs locally without an online compatibility request.');await assert.rejects(()=>service.applyVersionSwitch({planId:plan.id,profileId:profile.id,strategy:'disable-all'}),/different profile/);passed.push('A version plan cannot be applied using another profile’s file lock.');await service.applyVersionSwitch({planId:plan.id,profileId:vanilla.id,strategy:'disable-all'});check((await fs.readdir(mods)).every(name=>!name.endsWith('.jar')),'Vanilla snapshot disable-all actually leaves zero active mod JARs.');service.close();
  const config=repository.contentFolder(profile.id,'config');await fs.mkdir(config,{recursive:true});await fs.writeFile(path.join(config,'settings.json'),'existing');const incoming=path.join(fixture,'settings.json');await fs.writeFile(incoming,'incoming');const imported=await repository.importFiles(profile.id,'config',[incoming]);check(imported.skipped===1&&await fs.readFile(path.join(config,'settings.json'),'utf8')==='existing','Configuration import preserves an existing same-name file.');
  const {fixtureDispatcher}=require(path.join(compiled,'dispatcher.cjs'));let gameBusy=false;
  const dispatch=fixtureDispatcher({repository,launches:{busyDirectory:()=>gameBusy,list:()=>[]},installations:{list:()=>[]},main:{isDestroyed:()=>false,webContents:{send:()=>{changes++;}}},catalog:{requireVersion:async()=>{throw new Error('Unexpected catalog request');}}});
  const worldSource=path.join(fixture,'Incoming World');await fs.mkdir(path.join(worldSource,'region'),{recursive:true});await fs.writeFile(path.join(worldSource,'level.dat'),'folder world metadata');await fs.writeFile(path.join(worldSource,'session.lock'),Buffer.from([0xE2,0x98,0x83]));await fs.writeFile(path.join(worldSource,'region','r.0.0.mca'),'region bytes');
  globalThis.__contentDialog={options:[],selection:{canceled:false,filePaths:[worldSource]}};const beforeImport=changes;
  let worldResult=await dispatch('content:import',{profileId:profile.id,kind:'saves',mode:'folders'});const worldOptions=globalThis.__contentDialog.options.at(-1);
  check(worldResult.imported===1&&worldOptions.properties.includes('openDirectory')&&changes>beforeImport,'World folder IPC uses the directory picker, imports through Repository and refreshes content observers.');
  check(await fs.readFile(path.join(worldSource,'region','r.0.0.mca'),'utf8')==='region bytes','World folder IPC leaves the source region data unchanged.');
  const archive=path.join(fixture,'Archived World.zip');await fs.writeFile(archive,zip({'level.dat':'zip world metadata','region/r.1.0.mca':'zip region bytes'}));globalThis.__contentDialog.selection={canceled:false,filePaths:[archive]};
  worldResult=await dispatch('content:import',{profileId:profile.id,kind:'saves',mode:'files'});const zipOptions=globalThis.__contentDialog.options.at(-1);
  check(worldResult.imported===1&&zipOptions.properties.includes('openFile')&&zipOptions.filters[0].extensions.includes('zip')&&zipOptions.filters[0].extensions.includes('dat'),'World file IPC supports both ZIP archives and level.dat selection.');
  const saves=repository.contentFolder(profile.id,'saves'),beforeCancel=(await fs.readdir(saves)).sort();globalThis.__contentDialog.selection={canceled:true,filePaths:[]};worldResult=await dispatch('content:import',{profileId:profile.id,kind:'saves',mode:'folders'});
  check(worldResult.imported===0&&worldResult.skipped===0&&JSON.stringify((await fs.readdir(saves)).sort())===JSON.stringify(beforeCancel),'Canceling world import does not change existing saves.');
  await assert.rejects(()=>dispatch('content:import',{profileId:profile.id,kind:'resourcepacks',mode:'folders'}),/Folder imports/);gameBusy=true;const pickerCalls=globalThis.__contentDialog.options.length;await assert.rejects(()=>dispatch('content:import',{profileId:profile.id,kind:'saves',mode:'files'}),/Close Minecraft/);check(globalThis.__contentDialog.options.length===pickerCalls,'A running game blocks world import before the picker opens.');gameBusy=false;
  passed.push('The dispatcher rejects folder imports outside Worlds.');
  const backup=await dispatch('worldBackups:create',{profileId:profile.id,worldId:path.basename(worldSource)});
  check(backup.files>=2&&backup.bytes>0,'World Backup IPC snapshots the actual selected save.');
  const sharedBackups=await dispatch('worldBackups:list',{profileId:vanilla.id});
  check(sharedBackups.some(row=>row.id===backup.id),'Profiles sharing one Minecraft folder share its backup catalog.');
  const beforeRestore=(await fs.readdir(saves)).sort();const restored=await dispatch('worldBackups:restore',{profileId:profile.id,backupId:backup.id});
  check(restored.imported===1&&(await fs.readdir(saves)).length===beforeRestore.length+1,'Restore IPC creates a new world without replacing an existing folder.');
  check(await fs.readFile(path.join(saves,path.basename(worldSource),'region','r.0.0.mca'),'utf8')==='region bytes','Restore leaves the current world bytes unchanged.');
  gameBusy=true;await assert.rejects(()=>dispatch('worldBackups:create',{profileId:profile.id,worldId:path.basename(worldSource)}),/Close Minecraft/);await assert.rejects(()=>dispatch('worldBackups:restore',{profileId:profile.id,backupId:backup.id}),/Close Minecraft/);gameBusy=false;passed.push('A running game blocks backup and restore through the shared content lock.');
  globalThis.__contentSave={options:[],selection:{canceled:true}};
  let exported=await dispatch('logs:export',{profileId:profile.id,text:'Fixture log'});
  check(!exported.saved&&globalThis.__contentSave.options.length===1,'Canceling the native diagnostic Save dialog writes no export.');
  const beforeInvalid=globalThis.__contentSave.options.length;
  await assert.rejects(()=>dispatch('logs:export',{profileId:'missing',text:'Fixture log'}));await assert.rejects(()=>dispatch('logs:export',{profileId:profile.id,text:'界'.repeat(800000)}),/2 MB/);
  check(globalThis.__contentSave.options.length===beforeInvalid,'Invalid profiles and excessive UTF-8 bytes are rejected before opening Save.');
  const exportPath=path.join(fixture,'diagnostics.log');globalThis.__contentSave.selection={canceled:false,filePath:exportPath};
  exported=await dispatch('logs:export',{profileId:profile.id,text:'Authorization: Bearer private-fixture-token\nOpened C:\\Users\\Fixture\\secret.log\nConnected play.private.example:25565'});
  const exportedText=await fs.readFile(exportPath,'utf8');
  check(exported.saved&&exported.name==='diagnostics.log'&&!exportedText.includes('private-fixture-token')&&!exportedText.includes('C:\\Users')&&!exportedText.includes('play.private.example'),'Diagnostic IPC independently redacts secrets, paths and server addresses before saving.');
  globalThis.__contentSave.selection={canceled:false,filePath:path.join(fixture,'wrong.exe')};await assert.rejects(()=>dispatch('logs:export',{profileId:profile.id,text:'Fixture log'}),/\.log or \.txt/);passed.push('Diagnostic exports require a log or text extension.');
  const privateFolder=path.join(fixture,'private-game');await fs.mkdir(path.join(privateFolder,'saves','Private World'),{recursive:true});await fs.writeFile(path.join(privateFolder,'saves','Private World','level.dat'),'world bytes');await repository.updateProfile(profile.id,{gameDirectory:privateFolder,shareContent:false});await repository.preferences({homeProfileId:profile.id});await repository.removeProfile(profile.id);check(await fs.readFile(path.join(privateFolder,'saves','Private World','level.dat'),'utf8')==='world bytes','Removing a private profile keeps all private world data.');await repository.removeProfile(vanilla.id);check(repository.snapshot().profiles.length===0&&repository.snapshot().preferences.homeProfileId===''&&await fs.readFile(path.join(mods,'collision.jar.disabled'),'utf8')==='different saved copy','Removing the last profile leaves an empty library while preserving shared game content.');
  const report={result:'PASS',checks:passed.length,passed,fixtureDirectory:fixture,scope:'Isolated repository and local compatibility fixtures. No real profiles, mods, worlds or game sessions changed.'};await fs.writeFile(path.join(verification,'content-workflows.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{repository.close();}

