import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {gunzipSync,gzipSync} from 'node:zlib';
await build({stdin:{contents:"export * from './electron/game/launch';export * from './electron/repository';export * from './electron/catalog';export * from './electron/minecraft/nbt';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:'../checks/studio-visual-check.cjs'});
const {LaunchService,Repository,CatalogService,decodeNbt,encodeNbt}=createRequire(import.meta.url)('../../checks/studio-visual-check.cjs');
const smoke=JSON.parse(await fs.readFile('docs/MINECRAFT_LAUNCH_SMOKE.json','utf8'));
const fixture=smoke.fixture,repository=new Repository(path.join(fixture,'workspace'),path.join(fixture,'empty-local'),path.join(fixture,'empty-roaming'),()=>{});await repository.initialize();
const profile=repository.profile(smoke.profileId),source=path.join(process.env.APPDATA,'.minecraft','saves','PvP Drills By Corzen01'),world=path.join(profile.gameDirectory,'saves','Raichi Studio Visual Test');
// Reuse only this disposable fixture; never replace an existing user world.
if(!await fs.stat(world).then(s=>s.isDirectory(),()=>false))await fs.cp(source,world,{recursive:true,errorOnExist:true,force:false});
await fs.rm(path.join(fixture,'stop-visual-check'),{force:true});
await repository.updateProfile(profile.id,{launch:{...profile.launch,width:1280,height:720}});
const get=(tag,name)=>tag.children?.find(t=>t.name===name);
const root=decodeNbt(gunzipSync(await fs.readFile(path.join(world,'level.dat')))),data=get(root,'Data'),player=get(data,'Player');
function number(tag,name,type,value){const width=type===1?1:4,raw=Buffer.alloc(width);type===1?raw.writeInt8(value):raw.writeInt32BE(value);const child=get(tag,name);if(child){child.raw=raw;}else(tag.children??=[]).push({type,name,raw});tag.raw=undefined;}
number(data,'GameType',3,1);number(data,'hardcore',1,0);number(player,'playerGameType',3,1);const abilities=get(player,'abilities');if(abilities){for(const name of ['invulnerable','mayfly','instabuild','mayBuild'])number(abilities,name,1,1);number(abilities,'flying',1,0);}player.raw=undefined;data.raw=undefined;root.raw=undefined;
const rotation=get(player,'Rotation');if(rotation?.type===9&&rotation.itemType===5&&rotation.items?.length===2){rotation.items=rotation.items.map(()=>{const raw=Buffer.alloc(4);raw.writeFloatBE(0);return {type:5,raw};});rotation.raw=undefined;}
await fs.writeFile(path.join(world,'level.dat'),gzipSync(encodeNbt(root)));
await fs.writeFile(path.join(profile.gameDirectory,'options.txt'),'onboardAccessibility:false\npauseOnLostFocus:true\nguiScale:2\ntutorialStep:none\n');
let stage='';const service=new LaunchService(repository,new CatalogService(repository.directory,fetch),fetch,path.resolve('resources/client'),()=>{const s=service.list()[0];if(s?.stage!==stage){stage=s.stage;console.log(stage);}});
const session=await service.start({profileId:profile.id,mode:'local',playerName:'RaichiSmoke'});
console.log(JSON.stringify({fixture,world,profileId:profile.id,sessionId:session.id,stopFile:path.join(fixture,'stop-visual-check')}));
for(let n=0;n<2400;n++){const row=service.list().find(s=>s.id===session.id);if(['failed','exited','canceled'].includes(row.state))break;if(await fs.access(path.join(fixture,'stop-visual-check')).then(()=>true,()=>false)){await service.cancel(session.id);break;}await new Promise(r=>setTimeout(r,500));}
if(service.busyDirectory(profile.gameDirectory))await service.cancel(session.id);repository.close();service.close();
