import{promises as fs}from'node:fs';import path from'node:path';import{gunzipSync,inflateSync}from'node:zlib';import{decodeNbt,stringValue}from'./minecraft/nbt';
let active=0;const waiting:Array<()=>void>=[];
/** Read-only, bounded world labels; a malformed or changing save keeps its folder label. */
export async function worldDisplayName(world:string,fallback:string):Promise<string>{
 if(active>=4)await new Promise<void>(resolve=>waiting.push(resolve));else active++;
 try{const file=path.join(world,'level.dat'),before=await fs.lstat(file);if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size<1||before.size>524288)return fallback;const handle=await fs.open(file,'r');let bytes:Buffer;
  try{const opened=await handle.stat();if(opened.dev!==before.dev||opened.ino!==before.ino||opened.size!==before.size)return fallback;bytes=Buffer.alloc(opened.size);const result=await handle.read(bytes,0,bytes.length,0),after=await handle.stat();if(result.bytesRead!==bytes.length||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)return fallback;}finally{await handle.close();}
  const decoded=bytes[0]===0x1f&&bytes[1]===0x8b?gunzipSync(bytes,{maxOutputLength:1048576}):bytes[0]===0x78?inflateSync(bytes,{maxOutputLength:1048576}):bytes;const root=decodeNbt(decoded),data=root.children?.filter(row=>row.name==='Data'),names=data?.length===1&&data[0].type===10?data[0].children?.filter(row=>row.name==='LevelName'):undefined;if(names?.length!==1||names[0].type!==8)return fallback;const name=stringValue(names[0]);return name.trim()&&name.length<=512&&!/[\x00-\x1f\x7f]/.test(name)?name:fallback;
 }catch{return fallback;}finally{const next=waiting.shift();if(next)next();else active--;}
}
