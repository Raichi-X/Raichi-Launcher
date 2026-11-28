import {promises as fs} from 'node:fs';
import path from 'node:path';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';

export interface ZipEntry {name:string;size:number;packed:number;method:number;offset:number;crc:number;flags:number;attributes:number}
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
export function crc32(data:Buffer){let n=0xffffffff;for(const b of data)n=table[(n^b)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
async function read(handle:fs.FileHandle,offset:number,length:number){const b=Buffer.alloc(length);const {bytesRead}=await handle.read(b,0,length,offset);if(bytesRead!==length)throw new Error('Truncated ZIP archive.');return b;}
// Read the directory and individual entries, never inflate an entire mod into memory.
export async function zipEntries(file:string):Promise<ZipEntry[]>{
  const h=await fs.open(file,'r');try{
    const stat=await h.stat();if(!stat.isFile()||stat.size<22||stat.size>1_000_000_000)throw new Error('Unsupported ZIP size.');
    const tail=await read(h,Math.max(0,stat.size-65557),Math.min(stat.size,65557));let end=-1;
    for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50&&i+22+tail.readUInt16LE(i+20)===tail.length){end=i;break;}
    if(end<0||tail.readUInt16LE(end+4)||tail.readUInt16LE(end+6))throw new Error('Invalid or multipart ZIP archive.');
    const count=tail.readUInt16LE(end+10),size=tail.readUInt32LE(end+12),offset=tail.readUInt32LE(end+16);
    if(count===65535||size>16_000_000||offset+size>stat.size||tail.readUInt16LE(end+8)!==count)throw new Error('Unsupported ZIP directory.');
    const directory=await read(h,offset,size);const entries:ZipEntry[]=[];const names=new Set<string>();let pos=0;
    for(let n=0;n<count;n++){
      if(pos+46>size||directory.readUInt32LE(pos)!==0x02014b50)throw new Error('Invalid ZIP entry.');
      const length=directory.readUInt16LE(pos+28),extra=directory.readUInt16LE(pos+30),comment=directory.readUInt16LE(pos+32);
      if(pos+46+length+extra+comment>size)throw new Error('Truncated ZIP name.');
      const name=directory.subarray(pos+46,pos+46+length).toString('utf8');
      if(!name||name.length>512||name.includes('\0')||names.has(name))throw new Error('Invalid or duplicate ZIP name.');names.add(name);
      entries.push({name,size:directory.readUInt32LE(pos+24),packed:directory.readUInt32LE(pos+20),method:directory.readUInt16LE(pos+10),offset:directory.readUInt32LE(pos+42),crc:directory.readUInt32LE(pos+16),flags:directory.readUInt16LE(pos+8),attributes:directory.readUInt32LE(pos+38)});
      pos+=46+length+extra+comment;
    }if(pos!==size)throw new Error('Unexpected ZIP directory content.');return entries;
  }finally{await h.close();}
}
export async function zipRead(file:string,entry:ZipEntry,max=2_000_000):Promise<Buffer>{
  if(entry.flags&1||![0,8].includes(entry.method)||entry.size>max||entry.packed>max+65536)throw new Error('ZIP entry exceeds the supported limits.');
  const h=await fs.open(file,'r');try{
    const header=await read(h,entry.offset,30);if(header.readUInt32LE(0)!==0x04034b50||header.readUInt16LE(8)!==entry.method)throw new Error('Invalid ZIP local entry.');
    const nameLength=header.readUInt16LE(26),name=await read(h,entry.offset+30,nameLength);if(name.toString('utf8')!==entry.name)throw new Error('ZIP name mismatch.');
    const compressed=await read(h,entry.offset+30+nameLength+header.readUInt16LE(28),entry.packed);
    const result=entry.method===0?compressed:inflateRawSync(compressed,{maxOutputLength:max});
    if(result.length!==entry.size||crc32(result)!==entry.crc)throw new Error('ZIP entry checksum mismatch.');return result;
  }finally{await h.close();}
}
/** Rebuilds a small installer archive with selected metadata entries replaced. */
export async function zipReplaceEntries(file:string,replacements:Map<string,Buffer>,stripSignatures=false):Promise<string>{
  const stat=await fs.stat(file);if(!stat.isFile()||stat.size>128_000_000)throw new Error('The loader installer exceeds the safe patch limit.');
  const entries=(await zipEntries(file)).filter(entry=>!(stripSignatures&&/^META-INF\/[^/]+\.(?:SF|RSA|DSA|EC)$/i.test(entry.name))),found=new Set<string>(),contents:Buffer[]=[],directory:Buffer[]=[];let offset=0,total=0;
  if(entries.length>50_000)throw new Error('The loader installer contains too many files.');
  for(const entry of entries){
    if(!stripSignatures&&/^META-INF\/[^/]+\.(?:SF|RSA|DSA|EC)$/i.test(entry.name))throw new Error('A signed loader installer cannot be safely adjusted.');
    let body=replacements.get(entry.name);if(body){found.add(entry.name);}else body=await zipRead(file,entry,64_000_000);
    total+=body.length;if(total>256_000_000)throw new Error('The loader installer contents exceed the safe patch limit.');
    const name=Buffer.from(entry.name,'utf8'),packed=deflateRawSync(body),crc=crc32(body),local=Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(body.length,22);local.writeUInt16LE(name.length,26);
    contents.push(local,name,packed);
    const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(0x0314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(8,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(body.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(entry.attributes,38);central.writeUInt32LE(offset,42);
    directory.push(central,name);offset+=local.length+name.length+packed.length;if(offset>0xffff_ffff)throw new Error('The rebuilt loader installer exceeds the ZIP format limit.');
  }
  for(const name of replacements.keys())if(!found.has(name))throw new Error(`The loader installer is missing ${name}.`);
  const directoryOffset=offset,directoryBytes=Buffer.concat(directory),end=Buffer.alloc(22);
  if(entries.length>=65_535||directoryBytes.length>0xffff_ffff)throw new Error('The loader installer exceeds the ZIP directory limit.');
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directoryBytes.length,12);end.writeUInt32LE(directoryOffset,16);
  const output=path.join(path.dirname(file),`${path.basename(file,'.jar')}.raichi-${randomUUID()}.jar`),temporary=output+'.tmp';
  try{await fs.writeFile(temporary,Buffer.concat([...contents,directoryBytes,end]),{flag:'wx'});await fs.rename(temporary,output);const rebuilt=await zipEntries(output);for(const [name,body] of replacements){const entry=rebuilt.find(row=>row.name===name);if(!entry||!(await zipRead(output,entry,body.length+1)).equals(body))throw new Error('The adjusted loader installer failed its integrity check.');}return output;}
  catch(error){await fs.rm(temporary,{force:true});await fs.rm(output,{force:true});throw error;}
}
export async function modIdentity(file:string){const entries=await zipEntries(file);const entry=entries.find(e=>e.name==='fabric.mod.json');if(!entry)return undefined;const data=JSON.parse((await zipRead(file,entry)).toString('utf8'));return data as {id:string;version:string;depends?:Record<string,unknown>;jars?:{file:string}[]};}
