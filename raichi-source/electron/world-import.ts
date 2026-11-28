import {promises as fs,createWriteStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createInflateRaw} from 'node:zlib';
import {safeDirectory} from './game/files';
import {zipEntries,type ZipEntry} from './game/zip';

export interface WorldImportOptions {sources:string[];savesDirectory:string;stagingDirectory:string}
export interface WorldImportResult {imported:number;skipped:number;warnings:string[]}
export const WORLD_IMPORT_LIMITS={sources:100,worlds:200,files:100_000,depth:32,fileBytes:256*1024*1024,levelBytes:32*1024*1024,archiveBytes:1_000_000_000,worldBytes:8*1024**3,totalBytes:16*1024**3,expansionRatio:500} as const;
type Identity={dev:number;ino:number;size:number;mtimeMs:number};
type FolderFile={relative:string;source:string;identity:Identity};
type ArchiveFile={relative:string;entry:ZipEntry;dataOffset:number};
type Candidate={label:string;key:string;sourceRoot?:string;directories:string[];files:FolderFile[];bytes:number;pathCount:number;archive?:{file:string;identity:Identity;entries:ArchiveFile[]}};
const serial=new Map<string,Promise<WorldImportResult>>();
const folded=(value:string)=>value.normalize('NFC').toLowerCase();
const inside=(base:string,target:string)=>{const relative=path.relative(base,target);return relative!==''&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};
const same=(a:string,b:string)=>folded(path.resolve(a))===folded(path.resolve(b));
const overlaps=(a:string,b:string)=>same(a,b)||inside(path.resolve(a),path.resolve(b))||inside(path.resolve(b),path.resolve(a));
const identity=(stat:Identity):Identity=>({dev:stat.dev,ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs});
const matches=(a:Identity,b:Identity)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs;
function relative(value:string){
  if(!value||value.length>400||/[\\\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||value.startsWith('/'))throw new Error('The world contains an unsafe file path.');
  const parts=value.split('/');
  if(parts.length>WORLD_IMPORT_LIMITS.depth||parts.some(part=>!part||part==='.'||part==='..'||/[. ]$/.test(part)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)))throw new Error('The world contains an unsafe or excessively deep file path.');
  return value;
}
function target(base:string,name:string){const result=path.resolve(base,relative(name));if(!inside(base,result))throw new Error('A world file escaped its destination.');return result;}
/** Read-only source validation, including every ancestor and Windows junction. */
async function plain(file:string){
  if(typeof file!=='string'||!path.isAbsolute(file)||file.length>4096||/[\x00-\x1f]/.test(file))throw new Error('Choose an absolute local world path.');
  const absolute=path.resolve(file),root=path.parse(absolute).root;let current=root;
  const parts=absolute.slice(root.length).split(path.sep).filter(Boolean);let last=await fs.lstat(root);
  for(let i=0;i<parts.length;i++){
    current=path.join(current,parts[i]);last=await fs.lstat(current);
    if(last.isSymbolicLink()||(i<parts.length-1&&!last.isDirectory()))throw new Error('World imports do not follow symbolic links or junctions.');
  }
  return last;
}
async function levelFile(folder:string){
  try{const stat=await fs.lstat(path.join(folder,'level.dat'));if(stat.isSymbolicLink()||!stat.isFile()||stat.size<1||stat.size>WORLD_IMPORT_LIMITS.levelBytes)throw new Error('level.dat must be a nonempty regular world file.');return true;}
  catch(error:any){if(error.code==='ENOENT')return false;throw error;}
}
class Paths {
  private names=new Map<string,{raw:string;directory:boolean;explicit:boolean}>();
  get size(){return this.names.size;}
  add(name:string,directory:boolean){
    relative(name);const parts=name.split('/');
    for(let i=1;i<=parts.length;i++){
      const raw=parts.slice(0,i).join('/'),key=folded(raw),dir=i<parts.length||directory,found=this.names.get(key);
      if(found&&(found.raw!==raw||found.directory!==dir||i===parts.length&&found.explicit))throw new Error('The world has duplicate, case-colliding or conflicting file paths.');
      this.names.set(key,{raw,directory:dir,explicit:i===parts.length||!!found?.explicit});
      if(this.names.size>WORLD_IMPORT_LIMITS.files)throw new Error('The world has too many files and folders, including implied ZIP directories.');
    }
  }
}
async function folderCandidate(folder:string,label:string):Promise<Candidate>{
  await plain(folder);if(!await levelFile(folder))throw new Error('No level.dat was found in this world folder.');
  const sourceRoot=await fs.realpath(folder),plan:Candidate={label,key:'folder:'+folded(sourceRoot),sourceRoot,directories:[],files:[],bytes:0,pathCount:0};const names=new Paths();let count=0;
  async function walk(directory:string,prefix:string){
    const handle=await fs.opendir(directory);
    for await(const row of handle){
      const name=prefix?prefix+'/'+row.name:row.name;relative(name);
      if(++count>WORLD_IMPORT_LIMITS.files)throw new Error('The world has too many files and folders.');
      const source=path.join(directory,row.name),stat=await fs.lstat(source);
      if(stat.isSymbolicLink()||!stat.isDirectory()&&!stat.isFile())throw new Error('The world contains a linked or unsupported file.');
      names.add(name,stat.isDirectory());
      if(stat.isDirectory()){plan.directories.push(name);await walk(source,name);}
      else{
        if(stat.size>WORLD_IMPORT_LIMITS.fileBytes)throw new Error('An individual world file exceeds the import size limit.');
        plan.bytes+=stat.size;if(plan.bytes>WORLD_IMPORT_LIMITS.worldBytes)throw new Error('The world exceeds the import size limit.');
        plan.files.push({relative:name,source,identity:identity(stat)});
      }
    }
  }
  await walk(folder,'');plan.pathCount=names.size;return plan;
}
async function validateArchive(file:string,entries:ZipEntry[],archive:Identity){
  const names=new Paths(),ranges:{start:number;end:number}[]=[],offsets=new Map<string,number>();const handle=await fs.open(file,'r');let total=0;
  try{
    if(!matches(archive,await handle.stat()))throw new Error('The world archive changed while it was being inspected.');
    const tail=Buffer.alloc(Math.min(65557,archive.size));await handle.read(tail,0,tail.length,archive.size-tail.length);
    let central=-1;for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50&&i+22+tail.readUInt16LE(i+20)===tail.length){central=tail.readUInt32LE(i+16);if(central+tail.readUInt32LE(i+12)!==archive.size-tail.length+i)throw new Error('The ZIP directory has an invalid data range.');break;}
    if(central<0)throw new Error('The ZIP directory is missing.');
    for(const entry of entries){
      const directory=entry.name.endsWith('/'),name=directory?entry.name.slice(0,-1):entry.name;
      const mode=(entry.attributes>>>16)&0xf000;
      if(![0,0x4000,0x8000].includes(mode)||mode===0x4000&&!directory||mode===0x8000&&directory||entry.attributes&0x400||!directory&&(entry.attributes&16))throw new Error('The world archive contains a link or unsupported file type.');
      names.add(name,directory);
      if(entry.flags&~0x080e||![0,8].includes(entry.method)||directory&&(entry.size!==0||entry.crc!==0))throw new Error('The world ZIP has an encrypted or unsupported entry.');
      if(entry.size>WORLD_IMPORT_LIMITS.fileBytes||entry.packed>WORLD_IMPORT_LIMITS.fileBytes+65536||entry.size>Math.max(65536,entry.packed*WORLD_IMPORT_LIMITS.expansionRatio))throw new Error('A world ZIP entry exceeds the size or expansion limit.');
      total+=entry.size;if(total>WORLD_IMPORT_LIMITS.totalBytes)throw new Error('The world ZIP contents exceed the import batch limit.');
      const header=Buffer.alloc(30);const read=await handle.read(header,0,30,entry.offset);
      if(read.bytesRead!==30||header.readUInt32LE(0)!==0x04034b50||header.readUInt16LE(6)!==entry.flags||header.readUInt16LE(8)!==entry.method)throw new Error('A world ZIP local header is invalid.');
      const length=header.readUInt16LE(26),extra=header.readUInt16LE(28),nameBytes=Buffer.alloc(length);const nameRead=await handle.read(nameBytes,0,length,entry.offset+30);
      const dataOffset=entry.offset+30+length+extra;let end=dataOffset+entry.packed;
      if(nameRead.bytesRead!==length||nameBytes.toString('utf8')!==entry.name||end>central||entry.method===0&&entry.size!==entry.packed)throw new Error('A world ZIP entry has an invalid name, size or data range.');
      if(!(entry.flags&8)&&(header.readUInt32LE(14)!==entry.crc||header.readUInt32LE(18)!==entry.packed||header.readUInt32LE(22)!==entry.size))throw new Error('The world ZIP has contradictory entry metadata.');
      if(entry.flags&8){
        const descriptor=Buffer.alloc(16),read=await handle.read(descriptor,0,16,end),skip=read.bytesRead>=4&&descriptor.readUInt32LE(0)===0x08074b50?4:0;
        if(read.bytesRead<skip+12||descriptor.readUInt32LE(skip)!==entry.crc||descriptor.readUInt32LE(skip+4)!==entry.packed||descriptor.readUInt32LE(skip+8)!==entry.size||end+skip+12>central)throw new Error('The world ZIP has an invalid data descriptor.');
        end+=skip+12;
      }
      offsets.set(entry.name,dataOffset);
      ranges.push({start:entry.offset,end});
    }
    ranges.sort((a,b)=>a.start-b.start);for(let i=1;i<ranges.length;i++)if(ranges[i].start<ranges[i-1].end)throw new Error('The world ZIP has overlapping entries.');
    return offsets;
  }finally{await handle.close();}
}
export {validateArchive as validateWorldImportZip};
async function archiveCandidates(file:string):Promise<Candidate[]>{
  const stat=await plain(file);if(!stat.isFile()||stat.size>WORLD_IMPORT_LIMITS.archiveBytes)throw new Error('Choose a world ZIP smaller than one gigabyte.');
  const archive=identity(stat),entries=await zipEntries(file);
  if(entries.length>WORLD_IMPORT_LIMITS.files)throw new Error('The world ZIP has too many entries.');
  const offsets=await validateArchive(file,entries,archive);
  const roots=entries.filter(entry=>!entry.name.endsWith('/')&&folded(entry.name.split('/').at(-1)!)==='level.dat').map(entry=>entry.name.includes('/')?entry.name.slice(0,entry.name.lastIndexOf('/')+1):'').sort((a,b)=>a.length-b.length);
  const selected=roots.filter((root,index)=>!roots.slice(0,index).some(parent=>root.startsWith(parent)));
  if(!selected.length)throw new Error('No world with level.dat was found in the ZIP.');
  if(selected.length>WORLD_IMPORT_LIMITS.worlds)throw new Error('The ZIP contains too many worlds.');
  return selected.map(prefix=>{
    const names=new Paths();for(const entry of entries)if(entry.name.startsWith(prefix)&&entry.name!==prefix)names.add(entry.name.slice(prefix.length).replace(/\/$/,''),entry.name.endsWith('/'));
    const files=entries.filter(entry=>entry.name.startsWith(prefix)&&!entry.name.endsWith('/')).map(entry=>({relative:entry.name.slice(prefix.length),entry,dataOffset:offsets.get(entry.name)!}));
    const level=files.find(row=>folded(row.relative)==='level.dat');if(!level||level.entry.size<1||level.entry.size>WORLD_IMPORT_LIMITS.levelBytes)throw new Error('level.dat must be a nonempty regular world file.');
    const bytes=files.reduce((sum,row)=>sum+row.entry.size,0);if(bytes>WORLD_IMPORT_LIMITS.worldBytes)throw new Error('A world in the ZIP exceeds the import size limit.');
    return {label:prefix?prefix.slice(0,-1).split('/').at(-1)!:path.basename(file,path.extname(file)),key:'zip:'+folded(path.resolve(file))+':'+prefix,directories:entries.filter(entry=>entry.name.startsWith(prefix)&&entry.name.endsWith('/')&&entry.name!==prefix).map(entry=>entry.name.slice(prefix.length,-1)),files:[],bytes,pathCount:names.size,archive:{file,identity:archive,entries:files}};
  });
}
async function discover(source:string,wrapperDepth=0):Promise<Candidate[]>{
  const stat=await plain(source);
  if(stat.isFile()){
    if(folded(path.basename(source))==='level.dat')return [await folderCandidate(path.dirname(source),path.basename(path.dirname(source)))];
    if(path.extname(source).toLowerCase()==='.zip')return archiveCandidates(source);
    throw new Error('Choose a world ZIP, level.dat, or a world folder.');
  }
  if(!stat.isDirectory())throw new Error('Choose a normal world folder.');
  if(await levelFile(source))return [await folderCandidate(source,path.basename(source))];
  const result:Candidate[]=[],folders:string[]=[];let scanned=0;
  for await(const row of await fs.opendir(source)){
    if(++scanned>1000)throw new Error('The selected dump folder has too many immediate entries. Choose its world folders directly.');
    if(row.isSymbolicLink())throw new Error('The selected world dump contains a symbolic link or junction.');
    if(row.isDirectory()){
      const folder=path.join(source,row.name);folders.push(folder);
      if(await levelFile(folder))result.push(await folderCandidate(folder,row.name));
    }
    if(result.length>WORLD_IMPORT_LIMITS.worlds)throw new Error('Choose fewer world folders at once.');
  }
  if(!result.length&&folders.length===1&&wrapperDepth<3)return discover(folders[0],wrapperDepth+1);
  if(!result.length)throw new Error('No world folders with level.dat were found.');return result;
}
async function copyFile(row:FolderFile,destination:string){
  const stat=await plain(row.source);if(!stat.isFile()||!matches(row.identity,stat))throw new Error('A world source file changed during import. Retry after saving and closing that world.');
  await safeDirectory(path.dirname(destination));const input=await fs.open(row.source,'r');let output:fs.FileHandle|undefined;
  try{
    if(!matches(row.identity,await input.stat()))throw new Error('A world source file changed during import.');
    output=await fs.open(destination,'wx');let bytes=0;
    for await(const raw of input.createReadStream({autoClose:false,highWaterMark:512*1024})){const chunk=raw as Buffer;bytes+=chunk.length;if(bytes>row.identity.size)throw new Error('A world source file grew during import.');await output.writeFile(chunk);}
    if(bytes!==row.identity.size||!matches(row.identity,await input.stat()))throw new Error('A world source file changed during import.');
  }finally{await output?.close();await input.close();}
}
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
/** Stream each entry with its declared size as a hard ceiling, including forged ZIP sizes. */
async function extractFile(archive:NonNullable<Candidate['archive']>,row:ArchiveFile,destination:string){
  const handle=await fs.open(archive.file,'r');
  try{
    if(!matches(archive.identity,await handle.stat()))throw new Error('The world ZIP changed during import.');
    if(row.entry.packed===0){
      if(row.entry.size!==0||row.entry.crc!==0||row.entry.method!==0)throw new Error('The world ZIP has an invalid empty entry.');
      await fs.writeFile(destination,Buffer.alloc(0),{flag:'wx'});return;
    }
    let bytes=0,crc=0xffffffff;
    const guard=new Transform({transform(raw:Buffer,_encoding,done){
      bytes+=raw.length;
      if(bytes>row.entry.size){done(new Error('A world ZIP entry expanded beyond its declared size.'));return;}
      for(const value of raw)crc=crcTable[(crc^value)&255]^(crc>>>8);
      done(null,raw);
    }});
    const input=handle.createReadStream({start:row.dataOffset,end:row.dataOffset+row.entry.packed-1,autoClose:false});
    const output=createWriteStream(destination,{flags:'wx'});
    if(row.entry.method===8)await pipeline(input,createInflateRaw(),guard,output);else await pipeline(input,guard,output);
    if(bytes!==row.entry.size||((crc^0xffffffff)>>>0)!==row.entry.crc)throw new Error('A world ZIP entry failed its size or checksum check.');
    if(!matches(archive.identity,await handle.stat()))throw new Error('The world ZIP changed during import.');
  }finally{await handle.close();}
}
async function stage(plan:Candidate,directory:string){
  for(const name of plan.directories)await safeDirectory(target(directory,name));
  if(plan.archive){
    if(!matches(plan.archive.identity,await plain(plan.archive.file)))throw new Error('The world ZIP changed during import.');
    for(const row of plan.archive.entries){
      const output=target(directory,row.relative);await safeDirectory(path.dirname(output));
      await extractFile(plan.archive,row,output);
    }
    if(!matches(plan.archive.identity,await plain(plan.archive.file)))throw new Error('The world ZIP changed during import.');
  }else for(const row of plan.files)await copyFile(row,target(directory,row.relative));
}
async function cleanup(directory:string,root:string){
  if(!same(path.dirname(directory),root)||!/^\.?(?:raichi-world-import-|import-)/.test(path.basename(directory)))throw new Error('Refused cleanup outside the import staging directory.');
  const stat=await fs.lstat(directory).catch((error:any)=>{if(error.code==='ENOENT')return undefined;throw error;});if(!stat)return;
  if(stat.isSymbolicLink()){await fs.unlink(directory);return;}
  if(!same(await fs.realpath(path.dirname(directory)),root)||!same(path.dirname(await fs.realpath(directory)),root))throw new Error('The staging directory changed during cleanup.');
  await fs.rm(directory,{recursive:true,force:true});
}
function stem(label:string){let name=label.normalize('NFC').replace(/[\\\x00-\x1f\x7f:<>"|?*]/g,'_').replace(/[. ]+$/,'').trim().slice(0,80);if(!name)name='Imported world';if(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))name='_'+name;return name;}
async function commit(directory:string,saves:string,label:string){
  const existing=new Set<string>();for await(const row of await fs.opendir(saves))existing.add(folded(row.name));
  const base=stem(label);
  for(let n=1;n<=10000;n++){
    const name=n===1?base:`${base} (${n})`;if(existing.has(folded(name)))continue;
    const destination=target(saves,name),lock=target(saves,`.raichi-world-import-${createHash('sha256').update(folded(name)).digest('hex').slice(0,32)}.lock`);
    let handle:fs.FileHandle;try{handle=await fs.open(lock,'wx');}catch(error:any){if(error.code==='EEXIST')continue;throw error;}
    try{
      await handle.close();await plain(saves);
      if(await fs.lstat(destination).then(()=>true,(error:any)=>{if(error.code==='ENOENT')return false;throw error;}))continue;
      await fs.rename(directory,destination);return;
    }catch(error:any){if(['EEXIST','ENOTEMPTY'].includes(error.code))continue;throw error;}
    finally{await fs.rm(lock,{force:true});}
  }
  throw new Error('No unused destination name is available for this world.');
}
async function run(options:WorldImportOptions):Promise<WorldImportResult>{
  const result:WorldImportResult={imported:0,skipped:0,warnings:[]},plans:Candidate[]=[],seen=new Set<string>();let total=0,totalFiles=0;
  for(const source of options.sources){
    try{
      for(const plan of await discover(source)){
        if(seen.has(plan.key)){result.skipped++;result.warnings.push(`${plan.label}: this world was selected more than once.`);continue;}
        const count=plan.pathCount;
        if(plans.length>=WORLD_IMPORT_LIMITS.worlds||total+plan.bytes>WORLD_IMPORT_LIMITS.totalBytes||totalFiles+count>WORLD_IMPORT_LIMITS.files)throw new Error('The selected worlds exceed the import batch limit.');
        if(plan.sourceRoot&&[options.savesDirectory,options.stagingDirectory].some(root=>overlaps(plan.sourceRoot!,root)))throw new Error('Choose a source world outside its destination and staging folders.');
        if(plan.archive&&[options.savesDirectory,options.stagingDirectory].some(root=>same(root,plan.archive!.file)||inside(path.resolve(root),path.resolve(plan.archive!.file))))throw new Error('Choose a source ZIP outside its destination and staging folders.');
        seen.add(plan.key);plans.push(plan);total+=plan.bytes;totalFiles+=count;
      }
    }catch(error){result.skipped++;result.warnings.push(`${path.basename(source)}: ${error instanceof Error?error.message:'This world could not be inspected.'}`);}
  }
  if(!plans.length)return result;
  const saves=await fs.realpath(await safeDirectory(options.savesDirectory)),staging=await fs.realpath(await safeDirectory(options.stagingDirectory));
  if(overlaps(saves,staging))throw new Error('World saves and import staging must be separate folders.');
  for(const plan of plans){
    let temporary:string|undefined,local:string|undefined;
    try{
      if(plan.sourceRoot&&[saves,staging].some(root=>overlaps(plan.sourceRoot!,root)))throw new Error('Choose a source world outside its destination and staging folders.');
      temporary=await fs.mkdtemp(path.join(staging,'import-'));
      await stage(plan,temporary);
      try{await commit(temporary,saves,plan.label);temporary=undefined;}
      catch(error:any){
        if(error.code!=='EXDEV')throw error;
        local=await fs.mkdtemp(path.join(saves,'.raichi-world-import-'));
        const copy=await folderCandidate(temporary!,plan.label);await stage(copy,local);
        await commit(local,saves,plan.label);local=undefined;
      }
      result.imported++;
    }catch(error){result.skipped++;result.warnings.push(`${plan.label}: ${error instanceof Error?error.message:'This world could not be imported.'}`);}
    finally{
      for(const [directory,root] of [[temporary,staging],[local,saves]])if(directory)try{await cleanup(directory,root!);}catch{result.warnings.push(`${plan.label}: an import temporary folder could not be removed.`);}
    }
  }
  return result;
}
/** Copies only validated local world files, then commits a new name; source worlds are never moved. */
export async function importWorlds(options:WorldImportOptions):Promise<WorldImportResult>{
  if(!options||!Array.isArray(options.sources)||options.sources.length<1||options.sources.length>WORLD_IMPORT_LIMITS.sources||options.sources.some(value=>typeof value!=='string'||!path.isAbsolute(value)))throw new Error('Choose between one and 100 local world files or folders.');
  if(typeof options.savesDirectory!=='string'||typeof options.stagingDirectory!=='string'||!path.isAbsolute(options.savesDirectory)||!path.isAbsolute(options.stagingDirectory)||[options.savesDirectory,options.stagingDirectory].some(value=>value.length>4096||/[\x00-\x1f]/.test(value)))throw new Error('World import directories must be absolute local paths.');
  if(overlaps(options.savesDirectory,options.stagingDirectory))throw new Error('World saves and import staging must be separate folders.');
  const key=folded(path.resolve(options.savesDirectory)),previous=serial.get(key);
  const pending=(previous??Promise.resolve()).catch(()=>{}).then(()=>run(options));serial.set(key,pending);
  try{return await pending;}finally{if(serial.get(key)===pending)serial.delete(key);}
}
