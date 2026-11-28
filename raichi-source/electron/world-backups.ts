import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {safeDirectory} from './game/files';
import {importWorlds,type WorldImportResult,WORLD_IMPORT_LIMITS} from './world-import';
import {acquireWorldSnapshotLease} from './world-lock';

export type WorldBackupReason='manual'|'scheduled'|'game-exit';
export interface WorldBackup {id:string;worldId:string;name:string;created:string;files:number;bytes:number;reason?:WorldBackupReason}
export interface WorldBackupOptions {savesDirectory:string;backupDirectory:string}
export const WORLD_BACKUP_LIMITS={backups:200,paths:20_000,depth:32,fileBytes:WORLD_IMPORT_LIMITS.fileBytes,worldBytes:WORLD_IMPORT_LIMITS.worldBytes,totalBytes:32*1024**3,manifestBytes:16*1024**2} as const;
type Identity={dev:number;ino:number;size:number;mtimeMs:number;ctimeMs:number};
type FilePlan={path:string;source:string;identity:Identity};
type Snapshot={directories:Map<string,Identity>;files:FilePlan[];bytes:number};
type StoredFile={path:string;size:number;sha256:string};
type Manifest={schema:1|2;backup:WorldBackup;directories:string[];entries:StoredFile[]};
const pending=new Map<string,Promise<unknown>>();
const folded=(value:string)=>value.normalize('NFC').toLowerCase();
const same=(a:string,b:string)=>folded(path.resolve(a))===folded(path.resolve(b));
const inside=(base:string,value:string)=>{const relative=path.relative(base,value);return relative!==''&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};
const overlap=(a:string,b:string)=>same(a,b)||inside(path.resolve(a),path.resolve(b))||inside(path.resolve(b),path.resolve(a));
const identity=(stat:Identity):Identity=>({dev:stat.dev,ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs});
const matches=(a:Identity,b:Identity)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
function worldName(value:unknown):asserts value is string{
  if(typeof value!=='string'||!value||value.length>120||value==='.'||value==='..'||/[\\/\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||/[. ]$/.test(value)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value))throw new Error('Choose a valid world folder.');
}
function relative(value:unknown):asserts value is string{
  if(typeof value!=='string'||!value||value.length>400||/[\\\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||value.startsWith('/'))throw new Error('The backup contains an unsafe world path.');
  const parts=value.split('/');if(parts.length>WORLD_BACKUP_LIMITS.depth||parts.some(part=>!part||part==='.'||part==='..'||/[. ]$/.test(part)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)))throw new Error('The backup contains an unsafe or excessively deep world path.');
}
function target(base:string,name:string){relative(name);const result=path.resolve(base,name);if(!inside(base,result))throw new Error('A backup file escaped its folder.');return result;}
async function plain(file:string){
  const absolute=path.resolve(file),root=path.parse(absolute).root;let current=root,last=await fs.lstat(root);
  for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){current=path.join(current,part);last=await fs.lstat(current);if(last.isSymbolicLink())throw new Error('World backups do not follow symbolic links or junctions.');if(current!==absolute&&!last.isDirectory())throw new Error('A world backup ancestor is not a regular folder.');}
  return last;
}
function keys(value:unknown,expected:string[]):value is Record<string,unknown>{return Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===expected.length&&expected.every(key=>Object.hasOwn(value,key)));}
async function inspectWorld(source:string):Promise<Snapshot>{
  const stat=await plain(source);if(!stat.isDirectory())throw new Error('Choose a regular world folder.');
  const marker=await plain(path.join(source,'level.dat'));if(!marker.isFile()||marker.size<1||marker.size>WORLD_IMPORT_LIMITS.levelBytes)throw new Error('The world needs a nonempty regular level.dat file.');
  const result:Snapshot={directories:new Map([['',identity(stat)]]),files:[],bytes:0},names=new Map<string,string>();let count=0;
  async function walk(directory:string,prefix:string){
    if(!(await plain(directory)).isDirectory())throw new Error('The world changed while it was being inspected.');
    for await(const row of await fs.opendir(directory)){
      const name=prefix?prefix+'/'+row.name:row.name;relative(name);const key=folded(name);
      if(names.has(key))throw new Error('The world has duplicate or case-colliding paths.');names.set(key,name);
      if(++count>WORLD_BACKUP_LIMITS.paths)throw new Error('The world has too many files and folders for one backup.');
      const file=path.join(directory,row.name),child=await fs.lstat(file);
      if(child.isSymbolicLink()||!child.isDirectory()&&!child.isFile())throw new Error('The world contains a link or unsupported file.');
      if(child.isDirectory()){result.directories.set(name,identity(child));await walk(file,name);}
      else{
        if(child.size>WORLD_BACKUP_LIMITS.fileBytes)throw new Error('A world file exceeds the backup size limit.');
        result.bytes+=child.size;if(result.bytes>WORLD_BACKUP_LIMITS.worldBytes)throw new Error('The world exceeds the backup size limit.');
        result.files.push({path:name,source:file,identity:identity(child)});
      }
    }
  }
  await walk(source,'');result.files.sort((a,b)=>a.path.localeCompare(b.path));return result;
}
function unchanged(before:Snapshot,after:Snapshot){
  if(before.bytes!==after.bytes||before.files.length!==after.files.length||before.directories.size!==after.directories.size)throw new Error('The world changed during backup. Save and close it before retrying.');
  for(const [name,stat] of before.directories){const actual=after.directories.get(name);if(!actual||!matches(stat,actual))throw new Error('A world folder changed during backup.');}
  for(let index=0;index<before.files.length;index++){const a=before.files[index],b=after.files[index];if(a.path!==b.path||!matches(a.identity,b.identity))throw new Error('A world file changed during backup.');}
}
async function copyFile(row:FilePlan,destination:string):Promise<StoredFile>{
  const source=await plain(row.source);if(!source.isFile()||!matches(row.identity,source))throw new Error('A world source file changed during backup.');
  await safeDirectory(path.dirname(destination));const input=await fs.open(row.source,'r');let output:fs.FileHandle|undefined;const hash=createHash('sha256');let bytes=0;
  try{
    if(!matches(row.identity,await input.stat()))throw new Error('A world source file changed during backup.');
    output=await fs.open(destination,'wx');
    for await(const raw of input.createReadStream({autoClose:false,highWaterMark:512*1024})){const chunk=raw as Buffer;bytes+=chunk.length;if(bytes>row.identity.size)throw new Error('A world source file grew during backup.');hash.update(chunk);await output.writeFile(chunk);}
    if(bytes!==row.identity.size||!matches(row.identity,await input.stat()))throw new Error('A world source file changed during backup.');
  }finally{await output?.close();await input.close();}
  return {path:row.path,size:bytes,sha256:hash.digest('hex')};
}
function validatePayload(plan:Snapshot,manifest:Manifest){
  const directories=[...plan.directories.keys()].filter(Boolean).sort(),expected=[...manifest.directories].sort();
  if(JSON.stringify(directories)!==JSON.stringify(expected)||plan.bytes!==manifest.backup.bytes||plan.files.length!==manifest.entries.length)throw new Error('The backup contents do not match their manifest.');
  const entries=new Map(manifest.entries.map(row=>[row.path,row]));
  for(const row of plan.files)if(entries.get(row.path)?.size!==row.identity.size)throw new Error('A backup file is missing, extra or has changed size.');
}
async function snapshotCopy(source:string,destination:string,plan:Snapshot,manifest?:Manifest){
  if(manifest)validatePayload(plan,manifest);
  await fs.mkdir(destination,{recursive:true});
  for(const name of plan.directories.keys())if(name)await safeDirectory(target(destination,name));
  const entries:StoredFile[]=[],expected=new Map(manifest?.entries.map(row=>[row.path,row.sha256]));
  for(const row of plan.files){const copied=await copyFile(row,target(destination,row.path));if(manifest&&copied.sha256!==expected.get(row.path))throw new Error('A backup file failed its checksum check.');entries.push(copied);}
  unchanged(plan,await inspectWorld(source));return entries;
}
async function cleanup(stage:string,root:string){
  if(!same(path.dirname(stage),root)||!/^\.world-(?:backup|restore)-[a-f0-9-]{36}$/.test(path.basename(stage)))throw new Error('Refused backup cleanup outside its staging folder.');
  const stat=await fs.lstat(stage).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(!stat)return;
  if(stat.isSymbolicLink()){await fs.unlink(stage);return;}
  await plain(root);if(!same(path.dirname(await fs.realpath(stage)),root))throw new Error('The backup staging folder moved during cleanup.');
  await fs.rm(stage,{recursive:true,force:true});
}
function parseManifest(value:unknown,id:string):Manifest{
  if(!keys(value,['schema','backup','directories','entries'])||value.schema!==1&&value.schema!==2||!keys(value.backup,value.schema===2?['id','worldId','name','created','files','bytes','reason']:['id','worldId','name','created','files','bytes']))throw new Error('The backup manifest is corrupt or unsupported. Its original was preserved.');
  const meta=value.backup;worldName(meta.worldId);worldName(meta.name);
  if(value.schema===2&&!['manual','scheduled','game-exit'].includes(String(meta.reason)))throw new Error('The backup has an invalid creation reason.');
  if(meta.id!==id||!uuid(meta.id)||meta.name!==meta.worldId||typeof meta.created!=='string'||!Number.isFinite(Date.parse(meta.created))||new Date(meta.created).toISOString()!==meta.created||!Number.isSafeInteger(meta.files)||Number(meta.files)<1||Number(meta.files)>WORLD_BACKUP_LIMITS.paths||!Number.isSafeInteger(meta.bytes)||Number(meta.bytes)<1||Number(meta.bytes)>WORLD_BACKUP_LIMITS.worldBytes||!Array.isArray(value.directories)||!Array.isArray(value.entries)||value.entries.length!==meta.files||value.directories.length+value.entries.length>WORLD_BACKUP_LIMITS.paths)throw new Error('The backup manifest has invalid metadata.');
  const names=new Map<string,{raw:string;directory:boolean}>();
  const add=(raw:unknown,directory:boolean)=>{relative(raw);const key=folded(raw);if(names.has(key))throw new Error('The backup manifest has duplicate or conflicting paths.');names.set(key,{raw,directory});};
  for(const name of value.directories)add(name,true);
  let bytes=0,level=false;
  for(const row of value.entries){
    if(!keys(row,['path','size','sha256'])||!Number.isSafeInteger(row.size)||Number(row.size)<0||Number(row.size)>WORLD_BACKUP_LIMITS.fileBytes||typeof row.sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.sha256))throw new Error('The backup manifest has an invalid file record.');
    add(row.path,false);bytes+=Number(row.size);if(row.path==='level.dat'){if(Number(row.size)<1||Number(row.size)>WORLD_IMPORT_LIMITS.levelBytes)throw new Error('The backup has an invalid world marker.');level=true;}
  }
  for(const {raw} of names.values()){const parts=raw.split('/');for(let n=1;n<parts.length;n++){const parent=parts.slice(0,n).join('/'),found=names.get(folded(parent));if(!found?.directory||found.raw!==parent)throw new Error('The backup manifest has a missing or conflicting parent folder.');}}
  if(!level||bytes!==meta.bytes)throw new Error('The backup manifest has inconsistent file totals.');
  return value as unknown as Manifest;
}

/** Local snapshots. The caller must hold the shared content lock during every mutation. */
export class WorldBackups{
  readonly savesDirectory:string;readonly backupDirectory:string;
  constructor(options:WorldBackupOptions){
    if(!options||[options.savesDirectory,options.backupDirectory].some(value=>typeof value!=='string'||!path.isAbsolute(value)||value.length>4096||/[\x00-\x1f]/.test(value)))throw new Error('World backup folders must be absolute local paths.');
    this.savesDirectory=path.resolve(options.savesDirectory);this.backupDirectory=path.resolve(options.backupDirectory);
    if(overlap(this.savesDirectory,this.backupDirectory))throw new Error('World saves and backups must use separate folders.');
  }
  private queued<T>(run:()=>Promise<T>):Promise<T>{
    const key=folded(this.backupDirectory),prior=pending.get(key)??Promise.resolve();
    const task=prior.catch(()=>{}).then(run);pending.set(key,task);
    void task.finally(()=>{if(pending.get(key)===task)pending.delete(key);}).catch(()=>{});return task;
  }
  private async prepare(){await safeDirectory(this.backupDirectory);await plain(this.backupDirectory);}
  private root(id:string){if(!uuid(id))throw new Error('Choose a valid backup.');return path.join(this.backupDirectory,id);}
  private async read(id:string):Promise<Manifest>{
    const root=this.root(id),stat=await plain(root);if(!stat.isDirectory())throw new Error('The backup is not a regular folder.');
    const file=path.join(root,'manifest.json'),info=await plain(file);if(!info.isFile()||info.size<1||info.size>WORLD_BACKUP_LIMITS.manifestBytes)throw new Error('The backup manifest cannot be read safely.');
    const handle=await fs.open(file,'r');let raw:string;
    try{if(!matches(info,await handle.stat()))throw new Error('The backup manifest changed while reading.');const chunks:Buffer[]=[];let bytes=0;for await(const chunk of handle.createReadStream({autoClose:false,highWaterMark:256*1024})){bytes+=(chunk as Buffer).length;if(bytes>WORLD_BACKUP_LIMITS.manifestBytes)throw new Error('The backup manifest exceeds its size limit.');chunks.push(chunk as Buffer);}raw=Buffer.concat(chunks).toString('utf8');if(!matches(info,await handle.stat()))throw new Error('The backup manifest changed while reading.');}finally{await handle.close();}
    if(Buffer.byteLength(raw)>WORLD_BACKUP_LIMITS.manifestBytes)throw new Error('The backup manifest exceeds its size limit.');
    let value:unknown;try{value=JSON.parse(raw);}catch{throw new Error('The backup manifest is corrupt. Its original was preserved.');}const manifest=parseManifest(value,id);const marker=await plain(path.join(root,'world',manifest.backup.worldId,'level.dat'));if(!marker.isFile()||marker.size!==manifest.entries.find(row=>row.path==='level.dat')!.size)throw new Error('The backup world marker is missing or changed.');return manifest;
  }
  private async catalog(){
    await this.prepare();const rows:WorldBackup[]=[];let count=0;
    for await(const row of await fs.opendir(this.backupDirectory)){
      if(++count>1000)throw new Error('The backup folder has too many entries. Review it before continuing.');
      if(!uuid(row.name))continue;
      if(row.isSymbolicLink()||!row.isDirectory())throw new Error('The backup catalog contains a linked or invalid backup.');
      rows.push((await this.read(row.name)).backup);if(rows.length>WORLD_BACKUP_LIMITS.backups)throw new Error('The backup catalog exceeds its supported size.');
    }
    return rows.sort((a,b)=>b.created.localeCompare(a.created)||a.id.localeCompare(b.id));
  }
  list(worldId?:string):Promise<WorldBackup[]>{
    if(worldId!==undefined)worldName(worldId);
    return this.queued(async()=>{const rows=await this.catalog();return worldId===undefined?rows:rows.filter(row=>row.worldId===worldId);});
  }
  create(worldId:string,reason:WorldBackupReason='manual'):Promise<WorldBackup>{
    worldName(worldId);
    if(!['manual','scheduled','game-exit'].includes(reason))throw new Error('Choose a valid backup reason.');
    return this.queued(async()=>{
      const previous=await this.catalog();if(previous.length>=WORLD_BACKUP_LIMITS.backups)throw new Error('The backup catalog is full.');
      const source=path.join(this.savesDirectory,worldId);if(!(await plain(source)).isDirectory())throw new Error('Choose a regular world folder.');
      const lease=await acquireWorldSnapshotLease(source);
      try{
      lease.assertHeld();const plan=await inspectWorld(source);
      if(previous.reduce((total,row)=>total+row.bytes,0)+plan.bytes>WORLD_BACKUP_LIMITS.totalBytes)throw new Error('The backups exceed their storage limit.');
      const id=randomUUID(),stage=path.join(this.backupDirectory,'.world-backup-'+id),destination=this.root(id),lock=path.join(this.backupDirectory,'.backup-'+id+'.lock');
      await fs.mkdir(stage);let reserved=false,committed=false;
      try{
        const entries=await snapshotCopy(source,path.join(stage,'world',worldId),plan);
        const backup:WorldBackup={id,worldId,name:worldId,created:new Date().toISOString(),files:entries.length,bytes:plan.bytes,reason};
        const manifest:Manifest={schema:2,backup,directories:[...plan.directories.keys()].filter(Boolean).sort(),entries};
        const text=JSON.stringify(manifest,null,2)+'\n';if(Buffer.byteLength(text)>WORLD_BACKUP_LIMITS.manifestBytes)throw new Error('The backup manifest exceeds its size limit.');
        await fs.writeFile(path.join(stage,'manifest.json'),text,{flag:'wx'});
        const handle=await fs.open(lock,'wx');reserved=true;await handle.close();await plain(this.backupDirectory);
        if(await fs.lstat(destination).then(()=>true,(error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;}))throw new Error('A backup already uses this generated identifier.');
        lease.assertHeld();await fs.rename(stage,destination);committed=true;return backup;
      }finally{try{if(reserved)await fs.rm(lock,{force:true});}finally{if(!committed)await cleanup(stage,this.backupDirectory);}}
      }finally{await lease.release();}
    });
  }
  /** A deletion is deliberately nonrecursive: even a new unknown file cannot be swept away. */
  private async removeVerified(backupId:string){
    const root=this.root(backupId),manifest=await this.read(backupId),source=path.join(root,'world',manifest.backup.worldId),plan=await inspectWorld(source);
    validatePayload(plan,manifest);
    const rootNames=(await fs.readdir(root)).sort(),worldNames=await fs.readdir(path.join(root,'world'));
    if(JSON.stringify(rootNames)!==JSON.stringify(['manifest.json','world'])||worldNames.length!==1||worldNames[0]!==manifest.backup.worldId)throw new Error('The backup contains unknown files. Nothing was deleted.');
    const rootStat=await plain(root),worldStat=await plain(path.join(root,'world')),manifestStat=await plain(path.join(root,'manifest.json'));
    const expectedFiles=new Map(manifest.entries.map(entry=>[entry.path,entry]));
    for(const row of plan.files){
      const expected=expectedFiles.get(row.path)!;
      const handle=await fs.open(row.source,'r');const hash=createHash('sha256');let bytes=0;
      try{if(!matches(row.identity,await handle.stat()))throw new Error('A backup file changed before deletion.');for await(const chunk of handle.createReadStream({autoClose:false,highWaterMark:512*1024})){bytes+=(chunk as Buffer).length;if(bytes>expected.size)throw new Error('A backup file changed before deletion.');hash.update(chunk as Buffer);}if(bytes!==expected.size||hash.digest('hex')!==expected.sha256||!matches(row.identity,await handle.stat()))throw new Error('The backup failed verification. Nothing was deleted.');}finally{await handle.close();}
    }
    unchanged(plan,await inspectWorld(source));
    if(!matches(rootStat,await plain(root))||!matches(worldStat,await plain(path.join(root,'world')))||!matches(manifestStat,await plain(path.join(root,'manifest.json'))))throw new Error('The backup changed before deletion.');
    const sameFolder=async(folder:string,expected:Identity)=>{const stat=await plain(folder);if(!stat.isDirectory()||stat.dev!==expected.dev||stat.ino!==expected.ino)throw new Error('A backup folder moved during deletion.');};
    for(const row of plan.files){await sameFolder(root,rootStat);await sameFolder(source,plan.directories.get('')!);const parts=row.path.split('/');for(let depth=1;depth<parts.length;depth++){const name=parts.slice(0,depth).join('/');await sameFolder(target(source,name),plan.directories.get(name)!);}const stat=await plain(row.source);if(!stat.isFile()||!matches(row.identity,stat))throw new Error('A backup file changed during deletion.');await fs.unlink(row.source);}
    for(const [name,stat] of [...plan.directories].filter(([name])=>Boolean(name)).sort(([a],[b])=>b.split('/').length-a.split('/').length)){const folder=target(source,name);await sameFolder(folder,stat);await fs.rmdir(folder);}
    await sameFolder(source,plan.directories.get('')!);await fs.rmdir(source);await sameFolder(path.join(root,'world'),worldStat);await fs.rmdir(path.join(root,'world'));
    if(!matches(manifestStat,await plain(path.join(root,'manifest.json'))))throw new Error('The backup manifest changed during deletion.');await fs.unlink(path.join(root,'manifest.json'));await sameFolder(root,rootStat);await fs.rmdir(root);
  }
  remove(backupId:string):Promise<{deleted:1}>{this.root(backupId);return this.queued(async()=>{await this.prepare();await this.removeVerified(backupId);return {deleted:1};});}
  pruneAutomatic(worldId:string,keep:number):Promise<{deleted:number}>{
    worldName(worldId);if(!Number.isSafeInteger(keep)||keep<1||keep>100)throw new Error('Keep between 1 and 100 automatic backups.');
    return this.queued(async()=>{const rows=(await this.catalog()).filter(row=>row.worldId===worldId&&(row.reason==='scheduled'||row.reason==='game-exit')).slice(keep);let deleted=0;for(const row of rows){await this.removeVerified(row.id);deleted++;}return {deleted};});
  }
  restore(backupId:string):Promise<WorldImportResult>{
    this.root(backupId);
    return this.queued(async()=>{
      await this.prepare();const manifest=await this.read(backupId),source=path.join(this.root(backupId),'world',manifest.backup.worldId),plan=await inspectWorld(source);
      const stage=path.join(this.backupDirectory,'.world-restore-'+randomUUID());await fs.mkdir(stage);
      try{
        const snapshot=path.join(stage,'world',manifest.backup.worldId);await snapshotCopy(source,snapshot,plan,manifest);
        const result=await importWorlds({sources:[snapshot],savesDirectory:this.savesDirectory,stagingDirectory:path.join(this.backupDirectory,'.restore-imports')});
        if(result.imported!==1)throw new Error(result.warnings[0]??'The backup could not be restored. Existing saves and backups were preserved.');return result;
      }finally{await cleanup(stage,this.backupDirectory);}
    });
  }
}
