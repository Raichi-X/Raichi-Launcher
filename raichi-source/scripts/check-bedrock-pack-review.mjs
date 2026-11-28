import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const root=path.resolve('../verification');
const fixture=await fs.mkdtemp(path.join(root,'bedrock-pack-review-'));
const compiled=path.join(fixture,'test.cjs');
await build({stdin:{contents:"export * from './electron/bedrock-pack-review';export * from './electron/game/zip';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:compiled});
const {reviewBedrockImport,crc32}=createRequire(import.meta.url)(compiled);
function zip(files){
  const local=[],central=[];let offset=0;
  for(const [name,value] of Object.entries(files)){
    const filename=Buffer.from(name),data=Buffer.from(value),crc=crc32(data),record=Buffer.alloc(30),entry=Buffer.alloc(46);
    record.writeUInt32LE(0x04034b50);record.writeUInt16LE(20,4);record.writeUInt32LE(crc,14);record.writeUInt32LE(data.length,18);record.writeUInt32LE(data.length,22);record.writeUInt16LE(filename.length,26);
    entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);entry.writeUInt16LE(20,6);entry.writeUInt32LE(crc,16);entry.writeUInt32LE(data.length,20);entry.writeUInt32LE(data.length,24);entry.writeUInt16LE(filename.length,28);entry.writeUInt32LE(offset,42);
    local.push(record,filename,data);central.push(entry,filename);offset+=record.length+filename.length+data.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}
const put=async(name,bytes)=>{const file=path.join(fixture,name);await fs.writeFile(file,bytes);return file;};
const manifest=(version,minimum,format=2)=>JSON.stringify({format_version:format,header:{name:'Raichi test pack',uuid:'cd021e99-5f9e-481c-a2de-6bc5ade17c80',version,min_engine_version:minimum},modules:[{type:'resources',uuid:'b82d2fe4-d827-48aa-8669-f201a44e4427',version}]});
const checks=[];
const legacy=zip({'manifest.json':manifest([1,0,0],[1,21,0]),'textures/example.png':'fixture'});
const legacyFile=await put('legacy.mcpack',legacy);
const read=await reviewBedrockImport(legacyFile);assert.equal(read.packs[0].minimumEngine,'1.21.0');assert.equal(read.packs[0].version,'1.0.0');
assert.deepEqual(await fs.readFile(legacyFile),legacy);checks.push('Valid version 2 resource pack metadata is shown without modifying the file.');
const newer=zip({'manifest.json':manifest('1.2.0-beta.1','1.26.30',3)});
const newFile=await put('new.mcpack',newer);assert.equal((await reviewBedrockImport(newFile)).packs[0].version,'1.2.0-beta.1');checks.push('Version 3 semantic versions and minimum-engine strings are readable.');
const addon=await put('multi.mcaddon',zip({'packs/a.mcpack':legacy,'packs/b.mcpack':newer}));assert.equal((await reviewBedrockImport(addon)).packs.length,2);checks.push('Nested official MCADDON packs receive individual reviews.');
const world=await put('world.mcworld',zip({'level.dat':'test metadata','db/0001.ldb':'fixture'}));assert.equal((await reviewBedrockImport(world)).kind,'world');checks.push('A Bedrock world archive remains supported.');
for(const [name,bytes,matcher] of [
  ['fake.mcpack',Buffer.from('not a ZIP'),/ZIP/],
  ['native.mcpack',zip({'manifest.json':manifest([1,0,0],[1,21,0]),'native.dll':'test'}),/native executables/],
  ['nested.mcaddon',zip({'pack.mcpack':zip({'manifest.json':manifest([1,0,0],[1,21,0]),'runner.exe':'test'})}),/native executables/],
  ['traversal.mcpack',zip({'manifest.json':manifest([1,0,0],[1,21,0]),'../outside.txt':'test'}),/unsafe/],
  ['dupe.mcpack',zip({'manifest.json':manifest([1,0,0],[1,21,0]),'MANIFEST.JSON':'test'}),/duplicate/],
  ['missing.mcpack',zip({'texture.txt':'test'}),/No valid Bedrock manifest/],
]){const file=await put(name,bytes);await assert.rejects(reviewBedrockImport(file),matcher);assert.deepEqual(await fs.readFile(file),bytes);checks.push(`Rejected ${name} before opening or modifying it.`);}
console.log(JSON.stringify({result:'PASS',checks,fixture,scope:'Metadata review of disposable Bedrock ZIP fixtures; Minecraft still determines actual pack/game compatibility.'},null,2));
