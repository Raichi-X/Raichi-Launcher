import {randomUUID} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
import {crc32} from './game/zip';

/** Official Classic/Slim skin-pack format. All archive paths are fixed here. */
export function createBedrockSkinPack(png:Buffer,model:'classic'|'slim',displayName:string){
  if(!Buffer.isBuffer(png)||png.length<33||png.length>2_000_000||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||png.readUInt32BE(16)!==64||png.readUInt32BE(20)!==64||!['classic','slim'].includes(model))throw Error('Choose a validated 64×64 Classic or Slim skin.');
  const name=typeof displayName==='string'?displayName.replace(/[\x00-\x1f\x7f=]/g,' ').trim().slice(0,100):'';
  if(!name)throw Error('Choose a named Minecraft skin.');
  const packId='raichi_'+randomUUID().replaceAll('-','');
  const manifest={format_version:1,header:{name:'pack.name',description:'pack.description',uuid:randomUUID(),version:[1,0,0]},modules:[{type:'skin_pack',uuid:randomUUID(),version:[1,0,0]}]};
  const skins={serialize_name:packId,localization_name:packId,skins:[{localization_name:'skin',geometry:model==='slim'?'geometry.humanoid.customSlim':'geometry.humanoid.custom',texture:'skin.png',type:'free'}]};
  const files=new Map<string,Buffer>([['manifest.json',Buffer.from(JSON.stringify(manifest,null,2))],['skins.json',Buffer.from(JSON.stringify(skins,null,2))],['skin.png',Buffer.from(png)],['texts/en_US.lang',Buffer.from(`pack.name=${name}\npack.description=Classic skin shared from Raichi\nskinpack.${packId}=${name}\nskin.${packId}.skin=${name}\n`)],['texts/languages.json',Buffer.from('["en_US"]')]]);
  const local:Buffer[]=[],central:Buffer[]=[];let offset=0;
  for(const [file,bytes] of files){
    const entry=Buffer.from(file),packed=deflateRawSync(bytes),crc=crc32(bytes),header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(8,8);header.writeUInt32LE(crc,14);header.writeUInt32LE(packed.length,18);header.writeUInt32LE(bytes.length,22);header.writeUInt16LE(entry.length,26);
    local.push(header,entry,packed);const row=Buffer.alloc(46);row.writeUInt32LE(0x02014b50);row.writeUInt16LE(20,4);row.writeUInt16LE(20,6);row.writeUInt16LE(0x800,8);row.writeUInt16LE(8,10);row.writeUInt32LE(crc,16);row.writeUInt32LE(packed.length,20);row.writeUInt32LE(bytes.length,24);row.writeUInt16LE(entry.length,28);row.writeUInt32LE(offset,42);central.push(row,entry);offset+=header.length+entry.length+packed.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.size,8);end.writeUInt16LE(files.size,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return {bytes:Buffer.concat([...local,directory,end]),name,model,packId};
}
