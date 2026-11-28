import {promises as fs,type Stats} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Repository} from './repository';
import type {WorldExportReview,WorldExportResult} from '../src/shared/world-export';
import {safeDirectory} from './game/files';
import {WORLD_IMPORT_LIMITS} from './world-import';
import {acquireWorldSnapshotLease,type WorldLease} from './world-lock';
import {plainWorldPath,resolveSavedWorld,savedWorldName} from './world-paths';
export const WORLD_EXPORT_LIMITS={paths:20_000,depth:32,fileBytes:WORLD_IMPORT_LIMITS.fileBytes,levelBytes:WORLD_IMPORT_LIMITS.levelBytes,archiveBytes:WORLD_IMPORT_LIMITS.archiveBytes,reviewMinutes:10} as const;
type Identity=Pick<Stats,'dev'|'ino'|'size'|'mtimeMs'|'ctimeMs'>;
type Source={relative:string;source:string;directory:boolean;identity:Identity;size:number};
type Plan={rows:Source[];files:number;bytes:number;archiveBytes:number;revision:string};
type Target=ReturnType<typeof resolveSavedWorld>;
type Review={profileId:string;worldId:string;target:Target;plan:Plan;expires:number;busy:boolean};
interface Dialogs {save(name:string):Promise<string|undefined>}
interface Options {now?:()=>number;lease?:(world:string)=>Promise<WorldLease>}
const folded=(value:string)=>value.normalize('NFC').toLowerCase();
const same=(a:string,b:string)=>folded(path.resolve(a))===folded(path.resolve(b));
const inside=(base:string,target:string)=>{const relative=path.relative(path.resolve(base),path.resolve(target));return relative!==''&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};
const identity=(value:Identity):Identity=>({dev:value.dev,ino:value.ino,size:value.size,mtimeMs:value.mtimeMs,ctimeMs:value.ctimeMs});
const equal=(a:Identity,b:Identity)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const key=(target:Target)=>[target.game,target.saves,target.world].map(folded).join('|');
function relative(value:string){if(!value||value.length>400||value.split('/').length>WORLD_EXPORT_LIMITS.depth)throw Error('The world contains an unsafe or excessively deep path.');for(const part of value.split('/'))savedWorldName(part);return value;}
async function inspect(target:Target,worldName:string):Promise<Plan>{
 const root=await plainWorldPath(target.world);if(!root.isDirectory())throw Error('Choose a regular saved world folder.');const marker=await plainWorldPath(path.join(target.world,'level.dat'));if(!marker.isFile()||marker.size<1||marker.size>WORLD_EXPORT_LIMITS.levelBytes)throw Error('The selected world needs a nonempty regular level.dat file.');
 const rows:Source[]=[{relative:'',source:target.world,directory:true,identity:identity(root),size:0}],names=new Set<string>();let files=0,bytes=0;
 async function walk(directory:string,prefix:string){const before=await plainWorldPath(directory);if(!before.isDirectory())throw Error('A world folder changed during inspection.');for(const name of (await fs.readdir(directory)).sort()){
  // Portable sharing exports contain the playable world, not privately removed pack payloads.
  if(!prefix&&folded(name)==='.raichi-datapack-recovery')continue;
  const rel=relative(prefix?prefix+'/'+name:name),fold=folded(rel);if(names.has(fold))throw Error('The world contains duplicate or case-colliding paths.');names.add(fold);if(rows.length>=WORLD_EXPORT_LIMITS.paths)throw Error('This world has more than 20,000 files and folders.');
  const source=path.join(directory,name),stat=await plainWorldPath(source);if(!stat.isFile()&&!stat.isDirectory())throw Error('The world contains an unsupported file.');const directoryFlag=stat.isDirectory();if(!directoryFlag){if(stat.size>WORLD_EXPORT_LIMITS.fileBytes)throw Error('A world file exceeds the 256 MiB export limit.');bytes+=stat.size;files++;if(bytes>WORLD_EXPORT_LIMITS.archiveBytes)throw Error('This world exceeds the 1 GB portable ZIP limit.');}rows.push({relative:rel,source,directory:directoryFlag,identity:identity(stat),size:directoryFlag?0:stat.size});if(directoryFlag)await walk(source,rel);
 }if(!equal(before,await plainWorldPath(directory)))throw Error('A world folder changed during inspection.');}
 await walk(target.world,'');for(const row of rows)relative(worldName+(row.relative?'/'+row.relative:''));const archiveBytes=22+rows.reduce((sum,row)=>sum+76+Buffer.byteLength(worldName+(row.relative?'/'+row.relative:'')+(row.directory?'/':''),'utf8')*2+row.size,0);if(archiveBytes>WORLD_EXPORT_LIMITS.archiveBytes)throw Error('This world exceeds the 1 GB portable ZIP limit including its file index.');
 const revision=createHash('sha256').update(JSON.stringify(rows.map(row=>[row.relative,row.directory,row.identity]))).digest('hex');return{rows,files,bytes,archiveBytes,revision};
}
const crcTable=Array.from({length:256},(_,value)=>{for(let bit=0;bit<8;bit++)value=value&1?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
function crcUpdate(crc:number,bytes:Buffer){for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);return crc;}
async function readSource(row:Source){
 if(!equal(row.identity,await plainWorldPath(row.source)))throw Error('The world changed. Review the export again.');const handle=await fs.open(row.source,'r'),hash=createHash('sha256');let bytes=0,crc=0xffffffff;
 try{if(!equal(row.identity,await handle.stat()))throw Error('A world file changed before exporting.');const buffer=Buffer.alloc(512*1024);while(true){const result=await handle.read(buffer,0,buffer.length,null);if(!result.bytesRead)break;const chunk=buffer.subarray(0,result.bytesRead);bytes+=chunk.length;if(bytes>row.size)throw Error('A world file grew during export.');hash.update(chunk);crc=crcUpdate(crc,chunk);}if(bytes!==row.size||!equal(row.identity,await handle.stat())||!equal(row.identity,await plainWorldPath(row.source)))throw Error('A world file changed during export.');return{crc:(crc^0xffffffff)>>>0,sha256:hash.digest('hex')};}finally{await handle.close();}
}
function zipHeaders(name:string,row:Source,crc:number,offset:number){
 const encoded=Buffer.from(name,'utf8'),local=Buffer.alloc(30),central=Buffer.alloc(46),date=new Date(Math.max(Date.UTC(1980,0,1),Math.min(Date.UTC(2107,11,31),row.identity.mtimeMs))),time=(date.getUTCHours()<<11)|(date.getUTCMinutes()<<5)|(date.getUTCSeconds()>>1),day=((date.getUTCFullYear()-1980)<<9)|((date.getUTCMonth()+1)<<5)|date.getUTCDate();
 local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(time,10);local.writeUInt16LE(day,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(row.size,18);local.writeUInt32LE(row.size,22);local.writeUInt16LE(encoded.length,26);
 central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x0314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(time,12);central.writeUInt16LE(day,14);central.writeUInt32LE(crc,16);central.writeUInt32LE(row.size,20);central.writeUInt32LE(row.size,24);central.writeUInt16LE(encoded.length,28);central.writeUInt32LE(row.directory?0x41ed0010:0x81a40000,38);central.writeUInt32LE(offset,42);return{local:Buffer.concat([local,encoded]),central:Buffer.concat([central,encoded])};
}
async function writeZip(file:string,worldName:string,plan:Plan,held:WorldLease){
 const output=await fs.open(file,'wx'),archiveHash=createHash('sha256'),central:Buffer[]=[];let offset=0;
 const write=async(bytes:Buffer)=>{await output.writeFile(bytes);archiveHash.update(bytes);offset+=bytes.length;};
 try{for(const row of plan.rows){held.assertHeld();if(!equal(row.identity,await plainWorldPath(row.source)))throw Error('The world changed during export.');const checks=row.directory?{crc:0,sha256:''}:await readSource(row),headers=zipHeaders(worldName+(row.relative?'/'+row.relative:'')+(row.directory?'/':''),row,checks.crc,offset);await write(headers.local);central.push(headers.central);if(row.directory)continue;
  const input=await fs.open(row.source,'r'),hash=createHash('sha256');let bytes=0,crc=0xffffffff;try{if(!equal(row.identity,await input.stat()))throw Error('A world file changed before copying.');const buffer=Buffer.alloc(512*1024);while(true){const result=await input.read(buffer,0,buffer.length,null);if(!result.bytesRead)break;const chunk=buffer.subarray(0,result.bytesRead);bytes+=chunk.length;if(bytes>row.size)throw Error('A world file grew while copying.');hash.update(chunk);crc=crcUpdate(crc,chunk);await write(chunk);}if(bytes!==row.size||hash.digest('hex')!==checks.sha256||((crc^0xffffffff)>>>0)!==checks.crc||!equal(row.identity,await input.stat()))throw Error('A world file changed while copying.');}finally{await input.close();}
 }const centralOffset=offset,index=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(central.length,8);end.writeUInt16LE(central.length,10);end.writeUInt32LE(index.length,12);end.writeUInt32LE(centralOffset,16);await write(index);await write(end);await output.sync();if(offset!==plan.archiveBytes)throw Error('The export size did not match its review.');return archiveHash.digest('hex');}finally{await output.close();}
}
async function verifyZip(file:string,expectedSize:number,expectedHash:string){const stat=await plainWorldPath(file);if(!stat.isFile()||stat.size!==expectedSize)throw Error('The exported ZIP size could not be verified.');const input=await fs.open(file,'r'),hash=createHash('sha256');let bytes=0;try{const buffer=Buffer.alloc(512*1024);while(true){const result=await input.read(buffer,0,buffer.length,null);if(!result.bytesRead)break;const chunk=buffer.subarray(0,result.bytesRead);bytes+=chunk.length;if(bytes>expectedSize)throw Error('The exported ZIP changed before verification.');hash.update(chunk);}if(bytes!==expectedSize||hash.digest('hex')!==expectedHash||!equal(stat,await input.stat()))throw Error('The exported ZIP checksum could not be verified.');}finally{await input.close();}}

/** Backend review tickets own source paths. Only a native Save picker supplies a destination. */
export class WorldExportService {
 private reviews=new Map<string,Review>();private now:()=>number;private lease:(world:string)=>Promise<WorldLease>;
 constructor(private repository:Pick<Repository,'profile'|'contentFolder'>,private dialogs:Dialogs,private withProfileChange:<T>(id:string,operation:()=>Promise<T>)=>Promise<T>,options:Options={}){this.now=options.now??Date.now;this.lease=options.lease??acquireWorldSnapshotLease;}
 private target(profileId:unknown,worldId:unknown){return resolveSavedWorld(this.repository,profileId as string,worldId as string);}
 async inspect(input:{profileId:string;worldId:string}):Promise<WorldExportReview>{
  const target=this.target(input?.profileId,input?.worldId);return this.withProfileChange(input.profileId,async()=>{if(key(this.target(input.profileId,input.worldId))!==key(target))throw Error('This profile world folder changed.');await plainWorldPath(target.world);const held=await this.lease(target.world);try{held.assertHeld();const plan=await inspect(target,input.worldId);held.assertHeld();if(key(this.target(input.profileId,input.worldId))!==key(target))throw Error('This profile world folder changed.');for(const[ticket,review]of this.reviews)if(review.expires<this.now()&&!review.busy)this.reviews.delete(ticket);if(this.reviews.size>=16)throw Error('Too many world export reviews are open. Close an older review and try again.');const ticket=randomUUID();this.reviews.set(ticket,{profileId:input.profileId,worldId:input.worldId,target,plan,expires:this.now()+WORLD_EXPORT_LIMITS.reviewMinutes*60_000,busy:false});return{ticket,worldName:input.worldId,files:plan.files,bytes:plan.bytes,archiveBytes:plan.archiveBytes};}finally{await held.release();}});
 }
 async export(input:{ticket:string}):Promise<WorldExportResult>{
  if(typeof input?.ticket!=='string'||input.ticket.length>100)throw Error('Review a saved world before exporting.');const review=this.reviews.get(input.ticket);if(!review||review.expires<this.now())throw Error('This world export review expired. Review the world again.');if(review.busy)throw Error('This world is already being exported.');review.busy=true;
  try{const destination=await this.dialogs.save(review.worldId+'.zip');if(!destination)return{saved:false};if(typeof destination!=='string'||!path.isAbsolute(destination)||path.extname(destination).toLowerCase()!=='.zip')throw Error('Save the world as a ZIP file.');if(same(review.target.game,destination)||inside(review.target.game,destination))throw Error('Save the world ZIP outside its source Minecraft folder.');
   return await this.withProfileChange(review.profileId,async()=>{if(review.expires<this.now())throw Error('This world export review expired. Review the world again.');if(key(this.target(review.profileId,review.worldId))!==key(review.target))throw Error('The profile world folder changed. Review the world again.');await plainWorldPath(review.target.world);const held=await this.lease(review.target.world),parent=path.dirname(path.resolve(destination));let stage='';try{
    held.assertHeld();const current=await inspect(review.target,review.worldId);if(current.revision!==review.plan.revision)throw Error('The world changed since its review. Review the export again.');await safeDirectory(parent);await plainWorldPath(parent);try{await fs.lstat(destination);throw Error('A file already exists at this destination. Choose a new ZIP filename.');}catch(error:any){if(error.code!=='ENOENT')throw error;}stage=path.join(parent,'.raichi-world-export-'+randomUUID()+'.tmp');const sha256=await writeZip(stage,review.worldId,current,held);await verifyZip(stage,current.archiveBytes,sha256);held.assertHeld();if((await inspect(review.target,review.worldId)).revision!==review.plan.revision||key(this.target(review.profileId,review.worldId))!==key(review.target))throw Error('The world or profile changed before the export finished.');await plainWorldPath(parent);if(!same(await fs.realpath(parent),parent))throw Error('The chosen export folder changed.');await fs.link(stage,destination);this.reviews.delete(input.ticket);return{saved:true,files:current.files,bytes:current.archiveBytes,sha256};
   }finally{try{if(stage){if(path.dirname(stage)!==parent||!/^\.raichi-world-export-[a-f\d-]{36}\.tmp$/.test(path.basename(stage)))throw Error('Refused export cleanup outside its selected folder.');await plainWorldPath(parent);await fs.rm(stage,{force:true});}}finally{await held.release();}}});
  }finally{review.busy=false;}
 }
 release(input:{ticket:string}){if(typeof input?.ticket!=='string'||input.ticket.length>100)throw Error('Choose a valid export review.');const row=this.reviews.get(input.ticket);if(row?.busy)throw Error('Wait for the current export to finish.');this.reviews.delete(input.ticket);}
}
