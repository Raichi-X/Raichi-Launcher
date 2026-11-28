import {promises as fs,createWriteStream} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createInflateRaw} from 'node:zlib';
import {safeDirectory} from './game/files';
import {crc32,zipEntries,zipRead,type ZipEntry} from './game/zip';

/** Raichi's local portable format. This does not import third-party modpack manifests. */
export interface PortableProfile {name:string;version:string;loader:'vanilla'|'fabric'|'quilt'|'forge'|'neoforge';client:boolean;loaderVersion:string}
export interface ProfileArchiveFile {path:string;size:number;sha256:string}
export interface ProfileArchiveSummary {profile:PortableProfile;files:ProfileArchiveFile[];bytes:number;created:string;format:'raichi-profile-v1'}
export interface ProfileExportOptions {gameDirectory:string;profile:PortableProfile;destination:string;selectedPaths?:string[]}
export interface ProfileImportOptions {archive:string;profilesDirectory:string;name?:string;expected?:ProfileArchiveSummary}
export interface ImportedProfileArchive extends ProfileArchiveSummary {gameDirectory:string;folderName:string}
export const PROFILE_ARCHIVE_LIMITS={files:2000,depth:16,fileBytes:256*1024**2,configBytes:4*1024**2,totalBytes:768*1024**2,archiveBytes:1_000_000_000,manifestBytes:1024**2,expansionRatio:500} as const;
type Manifest={format:'raichi-profile-v1';schema:1;created:string;profile:PortableProfile;files:ProfileArchiveFile[]};
type Identity={dev:number;ino:number;size:number;mtimeMs:number};
type Source=ProfileArchiveFile&{source:string;identity:Identity;crc:number};
type Inspection={manifest:Manifest;entries:Map<string,ZipEntry>;offsets:Map<string,number>;identity:Identity};
const queue=new Map<string,Promise<unknown>>();
const folded=(value:string)=>value.normalize('NFC').toLowerCase();
const identity=(value:Identity):Identity=>({dev:value.dev,ino:value.ino,size:value.size,mtimeMs:value.mtimeMs});
const matches=(a:Identity,b:Identity)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs;
const same=(a:string,b:string)=>folded(path.resolve(a))===folded(path.resolve(b));
const inside=(base:string,target:string)=>{const relative=path.relative(base,target);return relative!==''&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};
const overlaps=(a:string,b:string)=>same(a,b)||inside(path.resolve(a),path.resolve(b))||inside(path.resolve(b),path.resolve(a));
function absolute(value:unknown):asserts value is string{if(typeof value!=='string'||!path.isAbsolute(value)||value.length>4096||/[\x00-\x1f]/.test(value))throw new Error('Choose an absolute local profile archive path.');}
function relative(value:unknown):asserts value is string{
  if(typeof value!=='string'||!value||value.length>350||/[\\\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||value.startsWith('/'))throw new Error('The profile archive contains an unsafe file path.');
  const parts=value.split('/');if(parts.length>PROFILE_ARCHIVE_LIMITS.depth||parts.some(part=>!part||part==='.'||part==='..'||/[. ]$/.test(part)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)))throw new Error('The profile archive contains an unsafe or excessively deep file path.');
}
function target(base:string,name:string){relative(name);const output=path.resolve(base,name);if(!inside(base,output))throw new Error('A profile archive file escaped its destination.');return output;}
/** Ancestors matter: an otherwise normal file inside a junction is still rejected. */
async function plain(file:string){
  absolute(file);const resolved=path.resolve(file),root=path.parse(resolved).root;let current=root,last=await fs.lstat(root);const parts=resolved.slice(root.length).split(path.sep).filter(Boolean);
  for(let i=0;i<parts.length;i++){current=path.join(current,parts[i]);last=await fs.lstat(current);if(last.isSymbolicLink()||(i<parts.length-1&&!last.isDirectory()))throw new Error('Profile archives do not follow symbolic links or junctions.');}return last;
}
function exactKeys(value:unknown,keys:string[]):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));}
function profile(value:unknown):PortableProfile{
  if(!exactKeys(value,['name','version','loader','client','loaderVersion'])||typeof value.name!=='string'||value.name.trim()!==value.name||value.name.length<1||value.name.length>80||/[\x00-\x1f\x7f]/.test(value.name)||typeof value.version!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._+\- ]{0,79}$/.test(value.version)||!['vanilla','fabric','quilt','forge','neoforge'].includes(value.loader as string)||typeof value.client!=='boolean'||typeof value.loaderVersion!=='string'||value.loaderVersion.length>100||value.loaderVersion&&!/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{0,99}$/.test(value.loaderVersion))throw new Error('The profile archive has invalid profile metadata.');
  if(value.loader==='vanilla'&&(value.client||value.loaderVersion))throw new Error('A Vanilla portable profile cannot include a Fabric client or loader build.');
  return {...value} as unknown as PortableProfile;
}
/** No game binaries, account stores, logs, worlds, skins or arbitrary root files. Configs require an explicit selection. */
function contentPath(value:unknown):asserts value is string{
  relative(value);const parts=value.split('/'),kind=parts[0],name=parts.at(-1)!;
  if(parts.some(part=>part.startsWith('.'))||kind==='config'&&parts.some(part=>/(?:auth|session|token|credential|password|secret|private[-_ ]?key|account|skin|cape|backup|license)/i.test(part)))throw new Error('Account, session, skin and private configuration files cannot be included in a profile archive.');
  if(kind==='mods'&&parts.length===2&&/\.jar(?:\.disabled)?$/i.test(name))return;
  if(['resourcepacks','shaderpacks'].includes(kind)&&parts.length===2&&/\.zip(?:\.disabled)?$/i.test(name))return;
  if(kind==='config'&&parts.length>=2&&/\.(?:json5?|toml|ya?ml|properties|txt|cfg|conf|ini)$/i.test(name))return;
  throw new Error('Choose mod JARs, resource/shader ZIPs or supported text configuration files.');
}
function configSafe(bytes:Buffer){
  const value=bytes.toString('utf8');if(value.includes('\ufffd')||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)||/(?:access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd|private[_-]?key|authorization|bearer\s+[a-z\d._-]+|-----BEGIN [A-Z ]*PRIVATE KEY-----|[a-z][a-z\d+.-]*:\/\/[^\s/@]+:[^\s/@]+@)/i.test(value))throw new Error('A selected configuration appears to contain private credentials. Export it separately after removing those values.');
}
class Names{
  private names=new Map<string,{raw:string;directory:boolean}>();
  add(raw:string){relative(raw);const parts=raw.split('/');for(let i=1;i<=parts.length;i++){const name=parts.slice(0,i).join('/'),key=folded(name),directory=i<parts.length,found=this.names.get(key);if(found&&(found.raw!==name||found.directory!==directory||!directory))throw new Error('The profile archive has duplicate, case-colliding or conflicting paths.');this.names.set(key,{raw:name,directory});}}
}
function parseManifest(value:unknown):Manifest{
  if(!exactKeys(value,['format','schema','created','profile','files'])||value.format!=='raichi-profile-v1'||value.schema!==1||typeof value.created!=='string'||!Number.isFinite(Date.parse(value.created))||new Date(value.created).toISOString()!==value.created||!Array.isArray(value.files)||value.files.length>PROFILE_ARCHIVE_LIMITS.files)throw new Error('This is not a supported Raichi portable profile archive.');
  const parsed=profile(value.profile),names=new Names();let bytes=0;
  for(const row of value.files){if(!exactKeys(row,['path','size','sha256'])||!Number.isSafeInteger(row.size)||Number(row.size)<0||Number(row.size)>PROFILE_ARCHIVE_LIMITS.fileBytes||typeof row.sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.sha256))throw new Error('The profile archive has an invalid file record.');contentPath(row.path);names.add(row.path);if(row.path.startsWith('config/')&&Number(row.size)>PROFILE_ARCHIVE_LIMITS.configBytes)throw new Error('A profile configuration exceeds its size limit.');bytes+=Number(row.size);if(bytes>PROFILE_ARCHIVE_LIMITS.totalBytes)throw new Error('The profile archive exceeds its total content limit.');}
  return {format:'raichi-profile-v1',schema:1,created:value.created,profile:parsed,files:value.files as ProfileArchiveFile[]};
}
const summary=(manifest:Manifest):ProfileArchiveSummary=>({format:manifest.format,created:manifest.created,profile:{...manifest.profile},files:manifest.files.map(row=>({...row})),bytes:manifest.files.reduce((sum,row)=>sum+row.size,0)});
function queued<T>(key:string,run:()=>Promise<T>){const canonical=folded(path.resolve(key)),task=(queue.get(canonical)??Promise.resolve()).catch(()=>{}).then(run);queue.set(canonical,task);void task.finally(()=>{if(queue.get(canonical)===task)queue.delete(canonical);}).catch(()=>{});return task;}
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function updateCrc(crc:number,bytes:Buffer){for(const value of bytes)crc=crcTable[(crc^value)&255]^(crc>>>8);return crc;}
async function readSource(source:string):Promise<{identity:Identity;size:number;sha256:string;crc:number}>{
  const stat=await plain(source);if(!stat.isFile()||stat.size>PROFILE_ARCHIVE_LIMITS.fileBytes)throw new Error('Choose a regular content file within the profile archive size limit.');const before=identity(stat),handle=await fs.open(source,'r'),hash=createHash('sha256');let bytes=0,crc=0xffffffff;
  try{if(!matches(before,await handle.stat()))throw new Error('Profile content changed while it was being inspected.');for await(const raw of handle.createReadStream({autoClose:false,highWaterMark:512*1024})){const chunk=raw as Buffer;bytes+=chunk.length;if(bytes>before.size)throw new Error('Profile content grew while it was being inspected.');hash.update(chunk);crc=updateCrc(crc,chunk);}if(bytes!==before.size||!matches(before,await handle.stat())||!matches(before,await plain(source)))throw new Error('Profile content changed while it was being inspected.');return {identity:before,size:bytes,sha256:hash.digest('hex'),crc:(crc^0xffffffff)>>>0};}finally{await handle.close();}
}
async function prepareSource(gameDirectory:string,paths:string[]){
  absolute(gameDirectory);if(!paths.length)return [];if(!(await plain(gameDirectory)).isDirectory())throw new Error('Choose a regular Minecraft profile folder.');if(paths.length>PROFILE_ARCHIVE_LIMITS.files)throw new Error('Too many files were selected for the profile archive.');const names=new Names(),files:Source[]=[];let total=0;
  for(const name of paths){contentPath(name);names.add(name);const source=target(gameDirectory,name),info=await readSource(source);if(name.startsWith('config/')){if(info.size>PROFILE_ARCHIVE_LIMITS.configBytes)throw new Error('A selected configuration exceeds its size limit.');const bytes=await fs.readFile(source);if(bytes.length!==info.size||createHash('sha256').update(bytes).digest('hex')!==info.sha256)throw new Error('Profile configuration changed during inspection.');configSafe(bytes);}total+=info.size;if(total>PROFILE_ARCHIVE_LIMITS.totalBytes)throw new Error('Selected profile content exceeds the archive size limit.');files.push({path:name,source,...info});}return files;
}
function headers(name:string,size:number,crc:number,offset:number){const encoded=Buffer.from(name,'utf8'),local=Buffer.alloc(30),central=Buffer.alloc(46);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt32LE(crc,14);local.writeUInt32LE(size,18);local.writeUInt32LE(size,22);local.writeUInt16LE(encoded.length,26);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x0314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt32LE(crc,16);central.writeUInt32LE(size,20);central.writeUInt32LE(size,24);central.writeUInt16LE(encoded.length,28);central.writeUInt32LE(0x81a40000,38);central.writeUInt32LE(offset,42);return {local:Buffer.concat([local,encoded]),central:Buffer.concat([central,encoded])};}
async function writeArchive(stage:string,manifest:Manifest,files:Source[]){
  const output=await fs.open(stage,'wx');const directories:Buffer[]=[];let offset=0;
  try{
    const bytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');if(bytes.length>PROFILE_ARCHIVE_LIMITS.manifestBytes)throw new Error('The profile manifest exceeds its size limit.');let head=headers('manifest.json',bytes.length,crc32(bytes),offset);await output.writeFile(head.local);await output.writeFile(bytes);offset+=head.local.length+bytes.length;directories.push(head.central);
    for(const file of files){if(!matches(file.identity,await plain(file.source)))throw new Error('Profile content changed during export. Close Minecraft and retry.');const input=await fs.open(file.source,'r');let bytes=0,crc=0xffffffff;const hash=createHash('sha256');try{if(!matches(file.identity,await input.stat()))throw new Error('Profile content changed during export.');head=headers('content/'+file.path,file.size,file.crc,offset);await output.writeFile(head.local);for await(const raw of input.createReadStream({autoClose:false,highWaterMark:512*1024})){const chunk=raw as Buffer;bytes+=chunk.length;if(bytes>file.size)throw new Error('Profile content grew during export.');hash.update(chunk);crc=updateCrc(crc,chunk);await output.writeFile(chunk);}if(bytes!==file.size||hash.digest('hex')!==file.sha256||((crc^0xffffffff)>>>0)!==file.crc||!matches(file.identity,await input.stat()))throw new Error('Profile content changed during export.');offset+=head.local.length+bytes;directories.push(head.central);}finally{await input.close();}}
    for(const file of files)if(!matches(file.identity,await plain(file.source)))throw new Error('Profile content changed during export.');
    const directory=Buffer.concat(directories),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(directories.length,8);end.writeUInt16LE(directories.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);await output.writeFile(directory);await output.writeFile(end);await output.sync();
  }finally{await output.close();}
}
/** Creates a ZIP exclusively; an existing destination is never replaced. Omitted selectedPaths means metadata only. */
export async function exportProfileArchive(options:ProfileExportOptions):Promise<ProfileArchiveSummary>{
  absolute(options?.gameDirectory);absolute(options?.destination);if(path.extname(options.destination).toLowerCase()!=='.zip')throw new Error('Save portable profiles with a .zip extension.');if(overlaps(options.gameDirectory,options.destination))throw new Error('Save the archive outside the source Minecraft folder.');const metadata=profile(options.profile);if(options.selectedPaths!==undefined&&(!Array.isArray(options.selectedPaths)||options.selectedPaths.some(row=>typeof row!=='string')))throw new Error('Choose supported profile files.');
  return queued(options.destination,async()=>{
    const parent=path.dirname(path.resolve(options.destination));await safeDirectory(parent);await plain(parent);const files=await prepareSource(options.gameDirectory,options.selectedPaths??[]),manifest:Manifest={format:'raichi-profile-v1',schema:1,created:new Date().toISOString(),profile:metadata,files:files.map(({path,size,sha256})=>({path,size,sha256}))};const stage=path.join(parent,'.raichi-profile-export-'+randomUUID()+'.tmp');
    try{await writeArchive(stage,manifest,files);await plain(parent);if(!same(await fs.realpath(parent),parent))throw new Error('The export destination changed.');await fs.link(stage,options.destination);return summary(manifest);}finally{await fs.rm(stage,{force:true});}
  });
}
async function validateZip(file:string,entries:ZipEntry[],before:Identity){
  const handle=await fs.open(file,'r'),offsets=new Map<string,number>(),ranges:{start:number;end:number}[]=[],names=new Names();let total=0;
  try{
    if(!matches(before,await handle.stat()))throw new Error('The profile archive changed during inspection.');const tail=Buffer.alloc(Math.min(65557,before.size));await handle.read(tail,0,tail.length,before.size-tail.length);let central=-1;
    for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50&&i+22+tail.readUInt16LE(i+20)===tail.length){central=tail.readUInt32LE(i+16);if(central+tail.readUInt32LE(i+12)!==before.size-tail.length+i)throw new Error('The profile ZIP directory has an invalid range.');break;}if(central<0)throw new Error('The profile ZIP directory is missing.');
    for(const entry of entries){
      relative(entry.name);names.add(entry.name);const mode=(entry.attributes>>>16)&0xf000;if(entry.name.endsWith('/')||![0,0x8000].includes(mode)||entry.attributes&0x410||entry.flags&~0x080e||![0,8].includes(entry.method))throw new Error('The profile archive contains an unsupported, linked or encrypted entry.');if(entry.name!=='manifest.json'&&!entry.name.startsWith('content/'))throw new Error('The profile archive contains an unexpected file.');
      const limit=entry.name==='manifest.json'?PROFILE_ARCHIVE_LIMITS.manifestBytes:PROFILE_ARCHIVE_LIMITS.fileBytes;if(entry.size>limit||entry.packed>limit+65536||entry.size>Math.max(65536,entry.packed*PROFILE_ARCHIVE_LIMITS.expansionRatio))throw new Error('A profile archive entry exceeds its size or expansion limit.');total+=entry.size;if(total>PROFILE_ARCHIVE_LIMITS.totalBytes+PROFILE_ARCHIVE_LIMITS.manifestBytes)throw new Error('The profile archive contents exceed their size limit.');
      const header=Buffer.alloc(30),read=await handle.read(header,0,30,entry.offset);if(read.bytesRead!==30||header.readUInt32LE(0)!==0x04034b50||header.readUInt16LE(6)!==entry.flags||header.readUInt16LE(8)!==entry.method)throw new Error('A profile ZIP local header is invalid.');const length=header.readUInt16LE(26),extra=header.readUInt16LE(28),encoded=Buffer.alloc(length),nameRead=await handle.read(encoded,0,length,entry.offset+30),dataOffset=entry.offset+30+length+extra;let end=dataOffset+entry.packed;
      if(nameRead.bytesRead!==length||encoded.toString('utf8')!==entry.name||!Buffer.from(entry.name,'utf8').equals(encoded)||end>central||entry.method===0&&entry.size!==entry.packed)throw new Error('A profile ZIP entry has an invalid name or data range.');if(!(entry.flags&8)&&(header.readUInt32LE(14)!==entry.crc||header.readUInt32LE(18)!==entry.packed||header.readUInt32LE(22)!==entry.size))throw new Error('A profile ZIP entry has conflicting metadata.');
      if(entry.flags&8){const descriptor=Buffer.alloc(16),read=await handle.read(descriptor,0,16,end),skip=read.bytesRead>=4&&descriptor.readUInt32LE(0)===0x08074b50?4:0;if(read.bytesRead<skip+12||descriptor.readUInt32LE(skip)!==entry.crc||descriptor.readUInt32LE(skip+4)!==entry.packed||descriptor.readUInt32LE(skip+8)!==entry.size||end+skip+12>central)throw new Error('A profile ZIP data descriptor is invalid.');end+=skip+12;}offsets.set(entry.name,dataOffset);ranges.push({start:entry.offset,end});
    }
    ranges.sort((a,b)=>a.start-b.start);for(let n=1;n<ranges.length;n++)if(ranges[n].start<ranges[n-1].end)throw new Error('The profile ZIP has overlapping entries.');if(!matches(before,await handle.stat()))throw new Error('The profile archive changed during inspection.');return offsets;
  }finally{await handle.close();}
}
async function inspect(file:string):Promise<Inspection>{
  absolute(file);const stat=await plain(file);if(!stat.isFile()||stat.size<22||stat.size>PROFILE_ARCHIVE_LIMITS.archiveBytes)throw new Error('Choose a profile ZIP smaller than one gigabyte.');const before=identity(stat),entries=await zipEntries(file);if(entries.length>PROFILE_ARCHIVE_LIMITS.files+1)throw new Error('The profile archive has too many files.');const offsets=await validateZip(file,entries,before),marker=entries.find(row=>row.name==='manifest.json');if(!marker)throw new Error('No Raichi profile manifest was found.');let value:unknown;try{value=JSON.parse((await zipRead(file,marker,PROFILE_ARCHIVE_LIMITS.manifestBytes)).toString('utf8'));}catch{throw new Error('The Raichi profile manifest is corrupt. The archive was preserved.');}const manifest=parseManifest(value),byName=new Map(entries.map(row=>[row.name,row]));if(entries.length!==manifest.files.length+1)throw new Error('The profile archive contains missing or unlisted files.');for(const row of manifest.files)if(byName.get('content/'+row.path)?.size!==row.size)throw new Error('The profile archive file list does not match its contents.');if(!matches(before,await plain(file)))throw new Error('The profile archive changed during inspection.');return {manifest,entries:byName,offsets,identity:before};
}
/** Lists metadata and declared files for review. Full payload checks occur again during import. */
export async function inspectProfileArchive(file:string):Promise<ProfileArchiveSummary>{return summary((await inspect(file)).manifest);}
async function extract(file:string,inspection:Inspection,row:ProfileArchiveFile,destination:string){
  const name='content/'+row.path,entry=inspection.entries.get(name)!,offset=inspection.offsets.get(name)!,handle=await fs.open(file,'r');
  try{
    if(!matches(inspection.identity,await handle.stat()))throw new Error('The profile archive changed during import.');if(entry.size===0&&entry.packed===0){if(entry.crc!==0||entry.method!==0||row.sha256!==createHash('sha256').update(Buffer.alloc(0)).digest('hex'))throw new Error('A profile archive empty entry is corrupt.');await fs.writeFile(destination,Buffer.alloc(0),{flag:'wx'});return;}
    if(!entry.packed)throw new Error('A profile archive entry has no compressed data.');let bytes=0,crc=0xffffffff;const hash=createHash('sha256'),config:Buffer[]=[];
    const guard=new Transform({transform(raw:Buffer,_encoding,done){bytes+=raw.length;if(bytes>entry.size){done(new Error('A profile ZIP entry expanded beyond its declared size.'));return;}hash.update(raw);crc=updateCrc(crc,raw);if(row.path.startsWith('config/'))config.push(Buffer.from(raw));done(null,raw);}}),input=handle.createReadStream({start:offset,end:offset+entry.packed-1,autoClose:false}),output=createWriteStream(destination,{flags:'wx'});
    if(entry.method===8)await pipeline(input,createInflateRaw(),guard,output);else await pipeline(input,guard,output);if(bytes!==row.size||((crc^0xffffffff)>>>0)!==entry.crc||hash.digest('hex')!==row.sha256)throw new Error('A profile archive file failed its checksum check.');if(config.length)configSafe(Buffer.concat(config));if(!matches(inspection.identity,await handle.stat()))throw new Error('The profile archive changed during import.');
  }finally{await handle.close();}
}
function stem(value:string){let name=value.normalize('NFC').replace(/[\\\x00-\x1f\x7f:<>"|?*]/g,'_').replace(/[. ]+$/,'').trim().slice(0,80);if(!name)name='Imported profile';if(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))name='_'+name;return name;}
async function cleanup(stage:string,root:string){if(!same(path.dirname(stage),root)||!/^\.raichi-profile-import-[a-f\d-]{36}$/.test(path.basename(stage)))throw new Error('Refused cleanup outside the profile import staging folder.');const stat=await fs.lstat(stage).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(!stat)return;if(stat.isSymbolicLink()){await fs.unlink(stage);return;}await plain(root);if(!same(path.dirname(await fs.realpath(stage)),root))throw new Error('The import staging folder changed during cleanup.');await fs.rm(stage,{recursive:true,force:true});}
/** Imports into a fresh unique folder only. Caller registers the returned profile separately and prevents game/content writes. */
export async function importProfileArchive(options:ProfileImportOptions):Promise<ImportedProfileArchive>{
  absolute(options?.archive);absolute(options?.profilesDirectory);if(options.name!==undefined&&(typeof options.name!=='string'||!options.name.trim()||options.name.length>80||/[\x00-\x1f\x7f]/.test(options.name)))throw new Error('Choose a profile name between 1 and 80 characters.');if(overlaps(options.archive,options.profilesDirectory))throw new Error('Choose a profile archive outside its destination folder.');
  return queued(options.profilesDirectory,async()=>{
    const root=path.resolve(options.profilesDirectory),inspection=await inspect(options.archive);if(options.expected&&JSON.stringify(summary(inspection.manifest))!==JSON.stringify(options.expected))throw new Error('The selected profile archive changed after review. Choose it again before importing.');await safeDirectory(root);await plain(root);const stage=path.join(root,'.raichi-profile-import-'+randomUUID());await fs.mkdir(stage);let committed=false;
    try{
      for(const row of inspection.manifest.files){const destination=target(stage,row.path);await safeDirectory(path.dirname(destination));await extract(options.archive,inspection,row,destination);}if(!matches(inspection.identity,await plain(options.archive)))throw new Error('The profile archive changed during import.');
      const base=stem(options.name?.trim()??inspection.manifest.profile.name),existing=new Set<string>();for await(const row of await fs.opendir(root))existing.add(folded(row.name));
      for(let n=1;n<=10000;n++){const name=n===1?base:`${base} (${n})`;if(existing.has(folded(name)))continue;const destination=target(root,name),lock=path.join(root,'.raichi-profile-reserve-'+createHash('sha256').update(folded(name)).digest('hex').slice(0,32)+'.lock');let reserved=false;
        try{const handle=await fs.open(lock,'wx');reserved=true;await handle.close();await plain(root);if(await fs.lstat(destination).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;}))continue;await fs.rename(stage,destination);committed=true;const result=summary(inspection.manifest);if(options.name)result.profile.name=options.name.trim();return {...result,gameDirectory:destination,folderName:name};}catch(error:any){if(['EEXIST','ENOTEMPTY'].includes(error.code))continue;throw error;}finally{if(reserved)await fs.rm(lock,{force:true});}}
      throw new Error('No unused profile folder name is available.');
    }finally{if(!committed)await cleanup(stage,root);}
  });
}
