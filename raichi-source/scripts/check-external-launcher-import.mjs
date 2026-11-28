import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const base=path.resolve('../verification');await fs.mkdir(base,{recursive:true});
const fixture=await fs.mkdtemp(path.join(base,'external-launcher-import-')),compiled=path.join(fixture,'compiled');
await build({entryPoints:['electron/external-launcher-import.ts','electron/repository.ts'],bundle:true,format:'cjs',platform:'node',outdir:compiled,outbase:'.',outExtension:{'.js':'.cjs'},logLevel:'silent'});
const require=createRequire(import.meta.url),{ExternalLauncherImport}=require(path.join(compiled,'electron/external-launcher-import.cjs')),{Repository}=require(path.join(compiled,'electron/repository.cjs'));
const repository=new Repository(path.join(fixture,'raichi'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{}),checks=[];
let source='',idleCalls=0;
const service=new ExternalLauncherImport(repository,async()=>source||undefined,async run=>{idleCalls++;return run();},async()=>({release:'1.21.11',snapshot:'26.4-snapshot-5'}));
const write=async(root,name,body)=>{const file=path.join(root,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,typeof body==='object'&&!Buffer.isBuffer(body)?JSON.stringify(body):body);};
const missing=async file=>fs.lstat(file).then(()=>false,error=>{if(error.code==='ENOENT')return true;throw error;});
const check=(value,message)=>{assert.ok(value,message);checks.push(message);};
async function snapshot(root){const files=[];async function walk(current){for(const item of(await fs.readdir(current,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(current,item.name);if(item.isDirectory())await walk(file);else if(item.isFile())files.push([path.relative(root,file),createHash('sha256').update(await fs.readFile(file)).digest('hex')]);}}await walk(root);return files;}

try{
  await repository.initialize();
  source=path.join(fixture,'official');await fs.mkdir(source);
  await write(source,'launcher_profiles.json',{profiles:{fabric:{name:'My Fabric',lastVersionId:'fabric-loader-0.18.4-1.21.11',javaArgs:'-Xmx2G -Xms512M -javaagent:unsafe.jar -Dauth.token=never-import',resolution:{width:1100,height:700}},latest:{name:'Latest official',lastVersionId:'latest-release'},custom:{name:'Unavailable custom',lastVersionId:'custom-private-build'}},authenticationDatabase:{sensitive:'fixture-account-token'}});
  await write(source,'versions/fabric-loader-0.18.4-1.21.11/fabric-loader-0.18.4-1.21.11.json',{id:'fabric-loader-0.18.4-1.21.11',inheritsFrom:'1.21.11',mainClass:'net.fabricmc.loader.impl.launch.knot.KnotClient',libraries:[{name:'net.fabricmc:fabric-loader:0.18.4'}]});
  await write(source,'versions/1.21.11/1.21.11.json',{id:'1.21.11',mainClass:'net.minecraft.client.main.Main'});
  await write(source,'mods/my-mod.jar','fixture mod bytes');await write(source,'mods/my-mod-old.jar.disabled','older fixture mod bytes');
  await write(source,'config/normal.json',{setting:'safe'});await write(source,'config/plugin.json',{access_token:'fixture-secret'});await write(source,'config/auth.json',{name:'excluded by path'});
  await write(source,'options.txt','key_key.jump:key.keyboard.space\nrenderDistance:8');await write(source,'screenshots/shot.png',Buffer.from([137,80,78,71]));await write(source,'resourcepacks/art.zip','pack');await write(source,'servers.dat',Buffer.from([10,0,0,0]));await write(source,'accounts.json',{token:'never copy'});await write(source,'config/launch.bat','echo never copy');
  const beforeOfficial=await snapshot(source),review=await service.review({mode:'detect'}),fabric=review.profiles.find(row=>row.name==='My Fabric');
  check(review.profiles.length===2&&review.warnings.some(row=>row.includes('Unavailable custom')),'Official installations are detected independently; an unsupported custom installation does not hide valid profiles.');
  check(fabric.version==='1.21.11'&&fabric.loader==='fabric'&&fabric.settings.loaderVersion==='0.18.4','Official inherited metadata resolves the actual Minecraft version and Fabric loader build.');
  check(review.profiles.find(row=>row.name==='Latest official').version==='1.21.11','Official latest-release aliases resolve through the launcher’s verified catalog.');
  check(fabric.settings.memoryMb===2048&&fabric.settings.width===1100&&fabric.settings.height===700&&fabric.settings.jvmArguments.length===0&&fabric.settings.javaPath==='','Only bounded memory and window settings are normalized; arbitrary JVM flags and source Java selection are excluded.');
  check(fabric.categories.find(row=>row.kind==='config').files===1&&fabric.notes.some(row=>row.includes('excluded')),'Credential-bearing configurations, private paths and executable scripts are omitted from the reviewed copy inventory.');
  const result=await service.apply({ticket:review.ticket,profileId:fabric.id,kinds:['mods','config','settings'],copyLaunchSettings:true});
  check(result.profile.privateContent===true&&result.profile.independentSettings===true&&result.profile.version==='1.21.11'&&result.profile.loader==='fabric','Import registers a separate profile with independent game settings and the detected version/loader.');
  check(result.profile.gameDirectory!==source&&await fs.readFile(path.join(result.profile.gameDirectory,'mods/my-mod.jar'),'utf8')==='fixture mod bytes'&&await fs.readFile(path.join(result.profile.gameDirectory,'mods/my-mod-old.jar.disabled'),'utf8')==='older fixture mod bytes','Both active and disabled mod copies retain their exact contents in the imported folder.');
  check(await missing(path.join(result.profile.gameDirectory,'accounts.json'))&&await missing(path.join(result.profile.gameDirectory,'config/plugin.json'))&&await missing(path.join(result.profile.gameDirectory,'config/launch.bat'))&&await missing(path.join(result.profile.gameDirectory,'resourcepacks')),'The new folder includes only selected game categories and excludes account metadata, credential configurations and scripts.');
  check(JSON.stringify(await snapshot(source))===JSON.stringify(beforeOfficial),'Official launcher metadata and every original content file remain byte-for-byte unchanged.');
  await assert.rejects(()=>service.apply({ticket:review.ticket,profileId:fabric.id,kinds:[],copyLaunchSettings:false}),/current launcher import review/);checks.push('A consumed review cannot import the same installation a second time accidentally.');

  source=path.join(fixture,'PrismLauncher');
  await write(source,'instances/PrismOne/mmc-pack.json',{formatVersion:1,components:[{uid:'net.minecraft',version:'1.20.1'},{uid:'net.fabricmc.fabric-loader',version:'0.16.10'},{uid:'org.lwjgl3',version:'3.3.3'},{uid:'custom.agent',version:'1'}]});
  await write(source,'instances/PrismOne/instance.cfg','[General]\nname=Prism adventure\nOverrideMemory=true\nMaxMemAlloc=1536\nMinMemAlloc=512\nOverrideWindow=true\nMinecraftWinWidth=1000\nMinecraftWinHeight=650\nJvmArgs=-javaagent:never.jar\nPreLaunchCommand=never-run');
  await write(source,'instances/PrismOne/.minecraft/config/adventure.json',{safe:true});
  await write(source,'instances/MultiMCTwo/mmc-pack.json',{formatVersion:1,components:[{uid:'net.minecraft',version:'1.21.1'},{uid:'net.neoforged',version:'21.1.1'}]});
  await write(source,'instances/MultiMCTwo/instance.cfg','name=NeoForge world\nOverrideMemory=false\nMaxMemAlloc=1024');await write(source,'instances/MultiMCTwo/minecraft/options.txt','renderDistance:6');
  const prismReview=await service.review({mode:'detect'}),prism=prismReview.profiles.find(row=>row.name==='Prism adventure'),neo=prismReview.profiles.find(row=>row.name==='NeoForge world');
  check(prismReview.profiles.length===2&&prism.loader==='fabric'&&prism.version==='1.20.1'&&prism.settings.loaderVersion==='0.16.10','A Prism/MultiMC launcher root finds individual instances and resolves mmc-pack components.');
  check(prism.settings.memoryMb===1536&&prism.settings.width===1000&&prism.settings.jvmArguments.length===0&&prism.notes.some(row=>row.includes('additional launch components')),'Prism instance overrides are normalized while custom components and prelaunch commands remain excluded.');
  check(neo.loader==='neoforge'&&neo.settings.loaderVersion==='21.1.1'&&neo.source.endsWith(path.join('MultiMCTwo','minecraft')),'MultiMC-style minecraft game folders and NeoForge components are supported.');
  const prismResult=await service.apply({ticket:prismReview.ticket,profileId:prism.id,kinds:['config'],copyLaunchSettings:true});
  check(prismResult.profile.name==='Prism adventure'&&prismResult.profile.launch.memoryMb===1536&&await fs.readFile(path.join(prismResult.profile.gameDirectory,'config/adventure.json'),'utf8')==='{"safe":true}','A reviewed Prism instance imports its chosen configuration and memory preference into a working profile record.');

  source=path.join(fixture,'Modrinth','profiles','My game');await write(source,'mods/utility.jar','utility');await write(source,'config/useful.toml','enabled = true');
  const folderReview=await service.review({mode:'folder',name:'From Modrinth',version:'1.21.11',loader:'quilt',loaderVersion:'0.29.2'});
  check(folderReview.profiles[0].format==='folder'&&folderReview.profiles[0].loader==='quilt','A game folder from Modrinth or another launcher imports using the player’s explicit version and loader selection.');
  await write(source,'mods/new-after-review.jar','new');
  await assert.rejects(()=>service.apply({ticket:folderReview.ticket,profileId:'folder',kinds:['mods'],copyLaunchSettings:false}),/changed after review/);checks.push('Adding content after review invalidates the import before committing a destination.');
  const refreshed=await service.review({mode:'folder',name:'From Modrinth',version:'1.21.11',loader:'quilt',loaderVersion:'0.29.2'});
  await service.release({ticket:refreshed.ticket});await assert.rejects(()=>service.apply({ticket:refreshed.ticket,profileId:'folder',kinds:[],copyLaunchSettings:false}),/current launcher import review/);checks.push('Closing the import review revokes its ticket.');
  await assert.rejects(()=>service.review({mode:'folder',name:'Unsafe',version:'../outside',loader:'fabric',loaderVersion:''}),/unsupported Minecraft version/);checks.push('Unsafe version paths are rejected before the source picker or copy operation.');
  const generic=await service.review({mode:'folder',name:'From Modrinth',version:'1.21.11',loader:'quilt',loaderVersion:'0.29.2'}),genericResult=await service.apply({ticket:generic.ticket,profileId:'folder',kinds:['mods'],copyLaunchSettings:false});
  check(genericResult.profile.launch.loaderVersion==='0.29.2'&&genericResult.profile.loader==='quilt'&&await missing(path.join(genericResult.profile.gameDirectory,'config')),'Game-folder import preserves the chosen loader build without copying unselected settings.');

  source=path.join(fixture,'world-source');await write(source,'saves/World/level.dat','fixture level');
  const worldReview=await service.review({mode:'folder',name:'World import',version:'1.21.11',loader:'vanilla',loaderVersion:''});
  await assert.rejects(()=>service.apply({ticket:worldReview.ticket,profileId:'folder',kinds:['saves'],copyLaunchSettings:false}),/no session.lock/);check(await missing(path.join(source,'saves/World/session.lock')),'World import requires an existing snapshot lock and never creates one in the source.');
  if(process.argv.includes('--world-lock')){
    await write(source,'saves/World/session.lock',Buffer.from([226,152,131]));const worldBefore=await snapshot(source);
    const lockedReview=await service.review({mode:'folder',name:'World snapshot',version:'1.21.11',loader:'vanilla',loaderVersion:''}),lockedResult=await service.apply({ticket:lockedReview.ticket,profileId:'folder',kinds:['saves'],copyLaunchSettings:false});
    check(await fs.readFile(path.join(lockedResult.profile.gameDirectory,'saves/World/level.dat'),'utf8')==='fixture level'&&await missing(path.join(lockedResult.profile.gameDirectory,'saves/World/session.lock')),'A real Windows read-only world lease permits verified world copying without carrying the source session lock.');
    check(JSON.stringify(worldBefore)===JSON.stringify(await snapshot(source)),'The protected world import leaves the source lock and world files byte-for-byte unchanged.');
  }
  source='';check(await service.review({mode:'detect'})===undefined,'Canceling the native source-folder picker performs no import.');
  check(idleCalls>=5,'Every copy transaction passes through the launcher’s idle/workspace write gate.');
  console.log(JSON.stringify({status:'PASS',checks:checks.length,observations:checks},null,2));
}finally{
  service.close();repository.close();
  if(path.dirname(fixture)!==base||!path.basename(fixture).startsWith('external-launcher-import-'))throw Error('Unexpected import fixture cleanup location.');
  await fs.rm(fixture,{recursive:true,force:true});
}
