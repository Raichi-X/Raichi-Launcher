import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const checks=[];
const equal=(actual,expected,label)=>{assert.equal(actual,expected,label);checks.push(label);};
await fs.mkdir(path.resolve('../verification'),{recursive:true});
const fixture=await fs.mkdtemp(path.resolve('../verification/identity-icons-'));
const bundle=path.join(fixture,'checks.cjs');
await build({stdin:{contents:"export * from './src/shared/player-identity';export * from './electron/content/local-icons';export * from './electron/repository';export * from './electron/content/installations';export {crc32} from './electron/game/zip';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:bundle});
const {defaultPlayerIdentity,playerName,readLocalContentIcon,Repository,Installations,crc32}=createRequire(import.meta.url)(bundle);
const profile=(id,name,lastPlayed)=>({id,launch:{playerName:name},lastPlayed});
const workspace={profiles:[profile('generic','RaichiPlayer','2026-10-20'),profile('alice','AliceCraft','2026-10-17'),profile('bob','BobBuilds','2026-10-19')],preferences:{homeProfileId:'bob'}};
equal(defaultPlayerIdentity(workspace,'alice'),'AliceCraft','Selected account wins over list order and home preference');
equal(defaultPlayerIdentity(workspace,'missing'),'BobBuilds','Missing selected account falls back to home account');
equal(defaultPlayerIdentity({...workspace,preferences:{homeProfileId:'missing'}}),'BobBuilds','Most recent personalized identity wins over old seeded generic name');
equal(defaultPlayerIdentity({profiles:[],preferences:{homeProfileId:''}}),'','No identity is invented for an empty workspace');
equal(defaultPlayerIdentity({...workspace,preferences:{homeProfileId:''}},'generic'),'RaichiPlayer','An explicitly selected existing identity remains the user choice');
equal(playerName(' AliceCraft '),'AliceCraft','Valid local identity is normalized');
equal(playerName('invalid account'),undefined,'Invalid account identity is rejected');

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBaUAAAAASUVORK5CYII=','base64');
const pngUrl='data:image/png;base64,'+png.toString('base64');
function zip(files,attributes={}){
  const local=[],central=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const bytes=Buffer.isBuffer(value)?value:Buffer.from(value),filename=Buffer.from(name),crc=crc32(bytes),header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt32LE(crc,14);header.writeUInt32LE(bytes.length,18);header.writeUInt32LE(bytes.length,22);header.writeUInt16LE(filename.length,26);
    local.push(header,filename,bytes);const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(0x0314,4);directory.writeUInt16LE(20,6);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(bytes.length,20);directory.writeUInt32LE(bytes.length,24);directory.writeUInt16LE(filename.length,28);directory.writeUInt32LE((attributes[name]??0)>>>0,38);directory.writeUInt32LE(offset,42);central.push(directory,filename);offset+=header.length+filename.length+bytes.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,directory,end]);
}
async function archive(name,files,kind='mods',attributes={}){const file=path.join(fixture,name);await fs.writeFile(file,zip(files,attributes));return readLocalContentIcon(file,kind);}
equal(await archive('fabric.jar',{'fabric.mod.json':JSON.stringify({icon:'assets/local/logo.png'}),'assets/local/logo.png':png}),pngUrl,'Fabric metadata resolves the real embedded icon');
equal(await archive('fabric-sizes.jar.disabled',{'fabric.mod.json':JSON.stringify({icon:{32:'missing.png',128:'art/actual.png'}}),'art/actual.png':png}),pngUrl,'Fabric size maps and disabled JARs resolve local icons');
equal(await archive('quilt.jar',{'quilt.mod.json':JSON.stringify({quilt_loader:{metadata:{icon:{128:'quilt.png'}}}}),'quilt.png':png}),pngUrl,'Quilt metadata resolves its local icon');
equal(await archive('forge.jar',{'META-INF/mods.toml':'[[mods]]\nlogoFile="forge.png"\n','forge.png':png}),pngUrl,'Forge TOML logo resolves locally');
equal(await archive('neoforge.jar',{'META-INF/neoforge.mods.toml':"[[mods]]\nlogoFile='neo.png'\n",'neo.png':png}),pngUrl,'NeoForge TOML logo resolves locally');
equal(await archive('legacy.jar',{'mcmod.info':JSON.stringify([{modid:'fixture',logoFile:'legacy.png'}]),'legacy.png':png}),pngUrl,'Legacy mcmod.info logo resolves locally');
equal(await archive('pack.zip',{'pack.png':png},'resourcepacks'),pngUrl,'Resource pack ZIP uses its actual pack.png');
equal(await archive('shader.zip',{'pack.png':png},'shaderpacks'),pngUrl,'Shader pack ZIP uses its actual pack.png');
equal(await archive('outside.jar',{'fabric.mod.json':JSON.stringify({icon:'../../outside.png'}),'../../outside.png':png}),undefined,'Archive traversal icon path is rejected');
equal(await archive('absolute.jar',{'fabric.mod.json':JSON.stringify({icon:'C:\\private\\outside.png'}),'C:/private/outside.png':png}),undefined,'Absolute archive icon path is rejected');
equal(await archive('linked.jar',{'fabric.mod.json':JSON.stringify({icon:'linked.png'}),'linked.png':png},'mods',{'linked.png':0o120777<<16}),undefined,'ZIP symlink icon entries are rejected');
equal(await archive('invalid-image.jar',{'icon.png':Buffer.from('not an image')}),undefined,'Unvalidated image bytes never become a data URL');
const oversized=Buffer.from(png);oversized.writeUInt32BE(100_000,16);
equal(await archive('oversized-dimensions.jar',{'icon.png':oversized}),undefined,'Oversized decoded image dimensions are rejected');
equal(await archive('oversized-file.jar',{'icon.png':Buffer.alloc(1_000_001)}),undefined,'Oversized image file is rejected before inflate');
const broken=path.join(fixture,'broken.jar');await fs.writeFile(broken,'not a zip');equal(await readLocalContentIcon(broken,'mods'),undefined,'Malformed content archive remains readable as a list row');
const packFolder=path.join(fixture,'folder-pack');await fs.mkdir(packFolder);await fs.writeFile(path.join(packFolder,'pack.png'),png);
equal(await readLocalContentIcon(packFolder,'resourcepacks'),pngUrl,'Unpacked resource pack folder has its icon offline');
equal(await readLocalContentIcon(packFolder,'shaderpacks'),pngUrl,'Unpacked shader folder has its icon offline');
await fs.writeFile(path.join(packFolder,'pack.png'),Buffer.from('replaced without changing folder entries'));
equal(await readLocalContentIcon(packFolder,'resourcepacks'),undefined,'Changing an unpacked icon invalidates the prior visual immediately');
const outside=path.join(fixture,'outside');await fs.mkdir(outside);await fs.writeFile(path.join(outside,'logo.png'),png);
const linkedFolder=path.join(fixture,'linked-folder-mod');await fs.mkdir(linkedFolder);await fs.writeFile(path.join(linkedFolder,'fabric.mod.json'),JSON.stringify({icon:'assets/logo.png'}));
await fs.symlink(outside,path.join(linkedFolder,'assets'),process.platform==='win32'?'junction':'dir');
equal(await readLocalContentIcon(linkedFolder,'mods'),undefined,'Unpacked metadata cannot follow a linked directory outside its content root');

const repo=new Repository(path.join(fixture,'workspace'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});await repo.initialize();
assert.throws(()=>repo.create({name:'Needs identity',version:'1.21.11',loader:'fabric',shared:true}),/local player name/);checks.push('Backend requires a real identity when none exists');
const alice=await repo.create({name:'Custom setup name',playerName:'AliceCraft',version:'1.21.11',loader:'fabric',shared:true});
const bob=await repo.create({name:'Bob setup',playerName:'BobBuilds',version:'1.21.11',loader:'fabric',shared:true});
await repo.preferences({homeProfileId:bob.id});
const inherited=await repo.create({name:'New setup',version:'1.21.11',loader:'fabric',shared:true});
equal(inherited.launch.playerName,'BobBuilds','Backend fallback mirrors the selected home account');
equal(repo.profile(alice.id).name,'Custom setup name','Existing setup titles are never overwritten by identity inheritance');
equal(repo.profile(alice.id).launch.playerName,'AliceCraft','Existing account names are never overwritten');
const custom=await repo.create({name:'Editable identity',playerName:'MyCustomName',version:'1.21.11',loader:'fabric',shared:true});equal(custom.launch.playerName,'MyCustomName','Explicit edited identity wins over inherited default');

const mods=repo.contentFolder(alice.id,'mods');await fs.mkdir(mods,{recursive:true});
const modArchive=zip({'fabric.mod.json':JSON.stringify({icon:'art/logo.png'}),'art/logo.png':png});
await Promise.all(Array.from({length:107},(_,i)=>fs.writeFile(path.join(mods,`local-${String(i).padStart(3,'0')}.jar`),modArchive)));
const rows=await repo.entries(alice.id,'mods');equal(rows.filter(row=>row.preview===pngUrl).length,107,'Immediate offline list includes icons beyond the old first-100 cutoff');
let calls=0;const provider={hashes:async hashes=>{calls++;throw new Error('Offline fixture');},project:async()=>{throw new Error('No online artwork should be needed');}};
const content=new Installations(repo,provider,()=>{});
const icons=await content.contentIcons(alice.id,'mods');equal(Object.keys(icons).length,107,'Icon enrichment preserves every local icon');equal(calls,0,'Embedded icons do not wait for any online hash lookup');
const unknown=path.join(mods,'private.jar');await fs.writeFile(unknown,zip({'fabric.mod.json':'{"id":"private"}'}));await content.contentIcons(alice.id,'mods');equal(calls,1,'Only an archive missing local artwork asks the optional public lookup');
await fs.writeFile(unknown,modArchive);const recovered=await content.contentIcons(alice.id,'mods');equal(recovered['private.jar'],pngUrl,'A cached online failure cannot hide newly available embedded artwork');equal(calls,1,'New local artwork bypasses the previous remote failure cache');
const resourcepacks=repo.contentFolder(alice.id,'resourcepacks');await fs.mkdir(path.join(resourcepacks,'Unpacked'),{recursive:true});await fs.writeFile(path.join(resourcepacks,'Unpacked','pack.png'),png);
equal((await repo.entries(alice.id,'resourcepacks'))[0].preview,pngUrl,'Repository returns unpacked pack preview in the initial response');
repo.close();
const report={result:'PASS',checks:checks.length,labels:checks,fixture,scope:'Shared identity precedence and backend persistence; real embedded/local artwork, more than 100 icons, offline behavior, metadata families, cache recovery and traversal/symlink/size rejection. No user Minecraft files modified.'};
await fs.writeFile(path.resolve('../verification/identity-icons-v2-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({result:report.result,checks:report.checks,fixture},null,2));
