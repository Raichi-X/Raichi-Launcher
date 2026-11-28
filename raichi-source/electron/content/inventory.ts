import {createReadStream,promises as fs} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import type {ContentKind,Entry} from '../../src/shared/contracts';
import {zipEntries,zipRead} from '../game/zip';

const digests=new Map<string,{signature:string;hash:string}>();
export async function contentDigest(file:string){
  const stat=await fs.lstat(file);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>512_000_000)throw new Error('Cannot safely inspect this content file.');
  const key=path.resolve(file),signature=`${stat.size}:${stat.mtimeMs}:${stat.ino}`,cached=digests.get(key);
  if(cached?.signature===signature)return cached.hash;
  const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);
  const after=await fs.lstat(file);if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ino!==stat.ino)throw new Error('The content changed while it was being inspected. Try again.');
  const value=hash.digest('hex');if(digests.size>4000)digests.clear();digests.set(key,{signature,hash:value});return value;
}
export function contentArchive(kind:ContentKind,name:string){
  return (kind==='mods'?/\.jar(?:\.disabled)?$/i:/\.zip(?:\.disabled)?$/i).test(name);
}
function copyOrder(a:Entry,b:Entry){
  return Number(b.enabled)-Number(a.enabled)||Number(/\.raichi-[\w-]+\.jar/i.test(a.id))-Number(/\.raichi-[\w-]+\.jar/i.test(b.id))||a.id.localeCompare(b.id);
}
/** Physical copies stay on disk; an identical archive gets one honest inventory row. */
export async function collapseContentCopies(folder:string,kind:ContentKind,rows:Entry[]):Promise<Entry[]>{
  if(!['mods','resourcepacks','shaderpacks'].includes(kind))return rows.sort((a,b)=>a.name.localeCompare(b.name));
  const sizes=new Map<number,Entry[]>(),result:Entry[]=[];
  for(const row of rows){if(row.directory){result.push(row);continue;}const bucket=sizes.get(row.size)??[];bucket.push(row);sizes.set(row.size,bucket);}
  let budget=0;
  for(const bucket of sizes.values()){
    if(bucket.length<2){result.push(...bucket);continue;}
    const groups=new Map<string,Entry[]>();
    for(const row of bucket){
      let key=row.id;
      if(budget+row.size<=1_000_000_000){try{key=await contentDigest(path.join(folder,row.id));budget+=row.size;}catch{/* Unreadable files remain individually visible. */}}
      const group=groups.get(key)??[];group.push(row);groups.set(key,group);
    }
    for(const copies of groups.values()){
      copies.sort(copyOrder);const winner={...copies[0]};
      if(copies.length>1){winner.duplicateIds=copies.map(row=>row.id);winner.copies=copies.length;}
      result.push(winner);
    }
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name));
}
/** Local identities avoid enabling two known releases of one mod. Unknown JARs are preserved. */
export async function localModIds(file:string):Promise<string[]>{
  try{
    const entries=await zipEntries(file),fabric=entries.find(row=>row.name==='fabric.mod.json'),quilt=entries.find(row=>row.name==='quilt.mod.json');
    if(fabric){const value=JSON.parse((await zipRead(file,fabric)).toString('utf8'));return typeof value.id==='string'?[value.id]:[];}
    if(quilt){const value=JSON.parse((await zipRead(file,quilt)).toString('utf8'));return typeof value.quilt_loader?.id==='string'?[value.quilt_loader.id]:[];}
    const forge=entries.find(row=>['META-INF/neoforge.mods.toml','META-INF/mods.toml'].includes(row.name));
    if(forge){const text=(await zipRead(file,forge)).toString('utf8');return [...text.matchAll(/\[\[mods\]\]([\s\S]*?)(?=\n\s*\[|$)/g)].flatMap(match=>{const id=/\bmodId\s*=\s*["']([^"']+)["']/.exec(match[1]);return id?[id[1]]:[];});}
  }catch{/* An unknown local JAR must not be mistaken for a known duplicate. */}
  return [];
}
