import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {ContentKind} from '../../src/shared/contracts';
import {zipEntries,zipRead,type ZipEntry} from '../game/zip';

const IMAGE_LIMIT=1_000_000,METADATA_LIMIT=256_000,CACHE_LIMIT=16_000_000;
const archiveCache=new Map<string,{icon?:string;until:number}>();let cacheBytes=0;
const extensions=['png','jpg','jpeg','webp'];
const rootImages=['pack','icon','logo','mod-icon'].flatMap(name=>extensions.map(extension=>`${name}.${extension}`));

function safeRelative(value:unknown):string|undefined {
  if(typeof value!=='string'||!value||value.length>512||/[\x00-\x1f:]/.test(value))return undefined;
  const normalized=value.replaceAll('\\','/');
  if(normalized.startsWith('/')||normalized.split('/').some(part=>!part||part==='.'||part==='..'))return undefined;
  return normalized;
}
function regularZip(entry:ZipEntry){return (entry.attributes>>>16&0o170000)!==0o120000&&!entry.name.endsWith('/');}
function dimensions(width:number,height:number){return width>0&&height>0&&width<=4096&&height<=4096&&width*height<=16_777_216;}
function imageUrl(image:Buffer):string|undefined {
  if(image.length<12||image.length>IMAGE_LIMIT)return undefined;
  let mime:string|undefined;
  if(image.length>=24&&image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&image.toString('ascii',12,16)==='IHDR'){
    if(!dimensions(image.readUInt32BE(16),image.readUInt32BE(20)))return undefined;mime='image/png';
  }else if(image[0]===0xff&&image[1]===0xd8&&image[2]===0xff){
    // Bound the decoded dimensions using JPEG's frame header before rendering it.
    let found=false,cursor=2;
    while(cursor+4<=image.length){
      if(image[cursor++]!==0xff)break;
      while(image[cursor]===0xff)cursor++;
      const marker=image[cursor++];if(marker===0xda||marker===0xd9)break;
      if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;
      if(cursor+2>image.length)break;
      const length=image.readUInt16BE(cursor);if(length<2||cursor+length>image.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
        if(length<8||!dimensions(image.readUInt16BE(cursor+5),image.readUInt16BE(cursor+3)))return undefined;found=true;break;
      }
      cursor+=length;
    }
    if(!found)return undefined;mime='image/jpeg';
  }else if(image.toString('ascii',0,4)==='RIFF'&&image.toString('ascii',8,12)==='WEBP'&&image.readUInt32LE(4)+8===image.length){
    const format=image.toString('ascii',12,16);let width=0,height=0;
    if(format==='VP8X'&&image.length>=30){width=image.readUIntLE(24,3)+1;height=image.readUIntLE(27,3)+1;}
    else if(format==='VP8L'&&image.length>=25&&image[20]===0x2f){const bits=image.readUInt32LE(21);width=(bits&0x3fff)+1;height=(bits>>>14&0x3fff)+1;}
    else if(format==='VP8 '&&image.length>=30&&image.subarray(23,26).equals(Buffer.from([0x9d,0x01,0x2a]))){width=image.readUInt16LE(26)&0x3fff;height=image.readUInt16LE(28)&0x3fff;}
    if(!dimensions(width,height))return undefined;mime='image/webp';
  }
  return mime?`data:${mime};base64,${image.toString('base64')}`:undefined;
}
function iconPaths(icon:unknown):string[]{
  if(typeof icon==='string')return [icon];
  if(!icon||typeof icon!=='object'||Array.isArray(icon))return [];
  return Object.entries(icon as Record<string,unknown>).filter((entry):entry is [string,string]=>typeof entry[1]==='string')
    .sort((a,b)=>Math.abs((Number(a[0])||128)-128)-Math.abs((Number(b[0])||128)-128)).map(entry=>entry[1]);
}
function manifestPaths(name:string,bytes:Buffer):string[]{
  try{
    const text=bytes.toString('utf8');
    if(name.endsWith('.toml'))return [...text.matchAll(/^\s*logoFile\s*=\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)')/gm)].map(match=>match[1]??match[2]);
    const data=JSON.parse(text);
    if(name==='fabric.mod.json')return iconPaths(data?.icon);
    if(name==='quilt.mod.json')return iconPaths(data?.quilt_loader?.metadata?.icon);
    if(name==='mcmod.info'){
      const mods=Array.isArray(data)?data:Array.isArray(data?.modList)?data.modList:[data];
      return mods.flatMap((mod:any)=>iconPaths(mod?.logoFile??mod?.logo));
    }
  }catch{/* A damaged metadata file does not prevent trying another local manifest. */}
  return [];
}
const manifests=['fabric.mod.json','quilt.mod.json','META-INF/neoforge.mods.toml','META-INF/mods.toml','mcmod.info'];
async function readFolderFile(root:string,relative:string,max:number):Promise<Buffer|undefined>{
  const clean=safeRelative(relative);if(!clean)return undefined;
  let target=root;
  for(const part of clean.split('/')){
    target=path.join(target,part);const stat=await fs.lstat(target).catch(()=>undefined);
    if(!stat||stat.isSymbolicLink())return undefined;
    if(target!==path.join(root,...clean.split('/'))&&!stat.isDirectory())return undefined;
  }
  const stat=await fs.lstat(target);if(!stat.isFile()||stat.size<=0||stat.size>max)return undefined;
  // Resolve after walking components so junctions cannot escape the pack folder.
  const actual=await fs.realpath(target),expected=path.resolve(target);
  if(actual.toLowerCase()!==expected.toLowerCase())return undefined;
  const handle=await fs.open(target,'r');try{const opened=await handle.stat();if(!opened.isFile()||opened.size!==stat.size||opened.size>max)return undefined;const bytes=Buffer.alloc(opened.size);const result=await handle.read(bytes,0,bytes.length,0);return result.bytesRead===bytes.length?bytes:undefined;}finally{await handle.close();}
}
async function localFolderIcon(root:string,kind:ContentKind):Promise<string|undefined>{
  const paths:string[]=[];
  if(kind==='mods')for(const manifest of manifests){const bytes=await readFolderFile(root,manifest,METADATA_LIMIT);if(bytes)paths.push(...manifestPaths(manifest,bytes));}
  paths.push(...rootImages);
  for(const candidate of [...new Set(paths)]){const bytes=await readFolderFile(root,candidate,IMAGE_LIMIT);const icon=bytes&&imageUrl(bytes);if(icon)return icon;}
  return undefined;
}
async function archiveIcon(file:string,kind:ContentKind):Promise<string|undefined>{
  const entries=await zipEntries(file),byName=new Map<string,ZipEntry>();
  for(const entry of entries){const name=safeRelative(entry.name);if(name&&regularZip(entry)&&!byName.has(name))byName.set(name,entry);}
  const paths:string[]=[];
  if(kind==='mods')for(const manifest of manifests){const entry=byName.get(manifest);if(entry&&entry.size<=METADATA_LIMIT)try{paths.push(...manifestPaths(manifest,await zipRead(file,entry,METADATA_LIMIT)));}catch{/* Try other metadata. */}}
  paths.push(...rootImages);
  for(const candidate of [...new Set(paths)]){
    const clean=safeRelative(candidate),entry=clean&&byName.get(clean);if(!entry||entry.size<=0||entry.size>IMAGE_LIMIT)continue;
    try{const icon=imageUrl(await zipRead(file,entry,IMAGE_LIMIT));if(icon)return icon;}catch{/* A corrupt icon never blocks the content list. */}
  }
  return undefined;
}
function cache(key:string,icon:string|undefined){
  for(const [old,value] of archiveCache)if(value.until<Date.now()){archiveCache.delete(old);cacheBytes-=value.icon?.length??0;}
  while(archiveCache.size>=256||cacheBytes+(icon?.length??0)>CACHE_LIMIT){const oldest=archiveCache.keys().next().value as string|undefined;if(!oldest)break;cacheBytes-=archiveCache.get(oldest)?.icon?.length??0;archiveCache.delete(oldest);}
  archiveCache.set(key,{icon,until:Date.now()+(icon?10*60_000:5_000)});cacheBytes+=icon?.length??0;
}

/** Reads actual installed artwork without hashing, network access or extracting archives. */
export async function readLocalContentIcon(file:string,kind:ContentKind):Promise<string|undefined>{
  if(!['mods','resourcepacks','shaderpacks'].includes(kind))return undefined;
  try{
    const resolved=path.resolve(file),stat=await fs.lstat(resolved);
    if(stat.isSymbolicLink())return undefined;
    if((await fs.realpath(resolved)).toLowerCase()!==resolved.toLowerCase())return undefined;
    if(stat.isDirectory())return await localFolderIcon(resolved,kind);
    if(!stat.isFile()||stat.size<=0||stat.size>512_000_000||!(kind==='mods'?/\.jar(?:\.disabled)?$/i:/\.(?:zip|jar)$/i).test(resolved))return undefined;
    const key=`${kind}:${resolved}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
    const previous=archiveCache.get(key);if(previous&&previous.until>Date.now())return previous.icon;
    if(previous){cacheBytes-=previous.icon?.length??0;archiveCache.delete(key);}
    const icon=await archiveIcon(resolved,kind);cache(key,icon);return icon;
  }catch{return undefined;}
}
