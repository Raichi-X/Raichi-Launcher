import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {safeDirectory} from './game/files';
import {WorldBackups,type WorldBackupReason} from './world-backups';

export interface WorldBackupPolicy {worldId:string;intervalHours:0|1|6|12|24|168;onGameExit:boolean;keepAutomatic:number|null;nextDue?:string}
export interface WorldBackupRunStatus {worldId:string;state:'pending'|'running'|'complete'|'deferred'|'error';reason:'scheduled'|'game-exit';updated:string;message:string;lastBackup?:string}
export interface WorldBackupAutomationView {policies:WorldBackupPolicy[];status:WorldBackupRunStatus[]}
type Stored={schema:1;policies:WorldBackupPolicy[];status:WorldBackupRunStatus[];pendingExit:string[]};
type Options={backups:WorldBackups;withSafeAccess:<T>(operation:()=>Promise<T>)=>Promise<T>;changed?:()=>void;now?:()=>number};
const intervals=[0,1,6,12,24,168],states=['pending','running','complete','deferred','error'],limit=64,maxBytes=128*1024;
const validWorld=(value:unknown):value is string=>typeof value==='string'&&Boolean(value)&&value.length<=120&&value!=='.'&&value!=='..'&&!/[\\/\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)&&!/[. ]$/.test(value)&&!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value);
const date=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value:unknown,required:string[],optional:string[]=[]):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>required.includes(key)||optional.includes(key)));
const empty=():Stored=>({schema:1,policies:[],status:[],pendingExit:[]});
function policy(value:unknown):WorldBackupPolicy{
  if(!exact(value,['worldId','intervalHours','onGameExit','keepAutomatic'],['nextDue'])||!validWorld(value.worldId)||!intervals.includes(Number(value.intervalHours))||typeof value.intervalHours!=='number'||typeof value.onGameExit!=='boolean'||value.keepAutomatic!==null&&(!Number.isSafeInteger(value.keepAutomatic)||Number(value.keepAutomatic)<1||Number(value.keepAutomatic)>100)||value.nextDue!==undefined&&!date(value.nextDue))throw new Error('Choose a world, backup interval and a retention count from 1 to 100, or preserve all.');
  return value as unknown as WorldBackupPolicy;
}
function decode(value:unknown):Stored{
  if(!exact(value,['schema','policies','status','pendingExit'])||value.schema!==1||!Array.isArray(value.policies)||value.policies.length>limit||!Array.isArray(value.status)||value.status.length>limit||!Array.isArray(value.pendingExit)||value.pendingExit.length>limit)throw new Error('Automatic backup settings are corrupt. They were preserved and no automatic backup was run.');
  const policies=value.policies.map(policy),names=new Set(policies.map(row=>row.worldId.normalize('NFC').toLowerCase()));
  if(names.size!==policies.length)throw new Error('Automatic backup settings contain duplicate worlds.');
  const seen=new Set<string>();for(const row of value.status){if(!exact(row,['worldId','state','reason','updated','message'],['lastBackup'])||!validWorld(row.worldId)||!states.includes(String(row.state))||!['scheduled','game-exit'].includes(String(row.reason))||!date(row.updated)||typeof row.message!=='string'||row.message.length>500||row.lastBackup!==undefined&&(typeof row.lastBackup!=='string'||!/^[a-f0-9-]{36}$/.test(row.lastBackup))||seen.has(row.worldId))throw new Error('Automatic backup status is corrupt.');seen.add(row.worldId);}
  if(value.pendingExit.some(row=>!validWorld(row)||!policies.some(item=>item.worldId===row&&item.onGameExit))||new Set(value.pendingExit).size!==value.pendingExit.length)throw new Error('Automatic backup pending jobs are corrupt.');
  return {schema:1,policies,status:value.status as WorldBackupRunStatus[],pendingExit:value.pendingExit as string[]};
}
async function plain(file:string){const absolute=path.resolve(file),root=path.parse(absolute).root;let current=root,last=await fs.lstat(root);for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){current=path.join(current,part);last=await fs.lstat(current);if(last.isSymbolicLink()||current!==absolute&&!last.isDirectory())throw new Error('Automatic backups do not follow links or junctions.');}return last;}

/** One bounded world job per tick, active only while the launcher is open. */
export class WorldBackupAutomation{
  private readonly file:string;private readonly clock:()=>number;private readonly runningSessions=new Set<string>();private readonly retryAfter=new Map<string,number>();private tail:Promise<unknown>=Promise.resolve();
  constructor(private readonly options:Options){this.file=path.join(options.backups.backupDirectory,'.automation.json');this.clock=options.now??Date.now;}
  private serial<T>(operation:()=>Promise<T>){const task=this.tail.catch(()=>{}).then(operation);this.tail=task;return task;}
  private async read():Promise<Stored>{
    let stat;try{stat=await plain(this.file);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return empty();throw error;}
    if(!stat.isFile()||stat.size<1||stat.size>maxBytes)throw new Error('Automatic backup settings cannot be read safely.');
    const handle=await fs.open(this.file,'r');try{const before=await handle.stat();if(before.ino!==stat.ino||before.dev!==stat.dev||before.size!==stat.size||before.mtimeMs!==stat.mtimeMs)throw new Error('Automatic backup settings changed while reading.');const bytes=Buffer.alloc(stat.size+1);let offset=0;while(offset<bytes.length){const row=await handle.read(bytes,offset,bytes.length-offset,null);if(!row.bytesRead)break;offset+=row.bytesRead;}const after=await handle.stat();if(offset!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ctimeMs!==stat.ctimeMs)throw new Error('Automatic backup settings changed while reading.');return decode(JSON.parse(bytes.subarray(0,offset).toString('utf8')));}finally{await handle.close();}
  }
  private async save(value:Stored){
    decode(value);await safeDirectory(this.options.backups.backupDirectory);await plain(this.options.backups.backupDirectory);
    const old=await plain(this.file).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(old&&!old.isFile())throw new Error('Automatic backup settings are not a regular file.');
    const temporary=path.join(this.options.backups.backupDirectory,'.automation-'+randomUUID()+'.tmp');
    try{await fs.writeFile(temporary,JSON.stringify(value,null,2)+'\n',{flag:'wx'});await plain(this.options.backups.backupDirectory);const current=await plain(this.file).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(Boolean(current)!==Boolean(old)||old&&current&&(old.dev!==current.dev||old.ino!==current.ino||old.mtimeMs!==current.mtimeMs||old.ctimeMs!==current.ctimeMs))throw new Error('Automatic backup settings changed before saving.');await fs.rename(temporary,this.file);}finally{await fs.unlink(temporary).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});}
    this.options.changed?.();
  }
  private viewOf(value:Stored):WorldBackupAutomationView{return {policies:value.policies,status:value.status};}
  view():Promise<WorldBackupAutomationView>{return this.serial(async()=>this.viewOf(await this.read()));}
  configure(input:Omit<WorldBackupPolicy,'nextDue'>):Promise<WorldBackupAutomationView>{
    const next=policy(input);if(Object.hasOwn(input,'nextDue'))throw new Error('The next backup time is managed by the launcher.');
    return this.serial(async()=>{const value=await this.read(),prior=value.policies.find(row=>row.worldId===next.worldId);if(!prior&&value.policies.length>=limit)throw new Error('At most 64 worlds can have backup settings.');
      const row:WorldBackupPolicy={...next,...(next.intervalHours?{nextDue:prior?.intervalHours===next.intervalHours&&prior.nextDue?prior.nextDue:new Date(this.clock()+next.intervalHours*3600_000).toISOString()}:{})};
      value.policies=value.policies.filter(item=>item.worldId!==row.worldId);value.policies.push(row);if(!row.onGameExit)value.pendingExit=value.pendingExit.filter(name=>name!==row.worldId);if(!row.onGameExit&&!row.intervalHours){value.status=value.status.filter(item=>item.worldId!==row.worldId);this.retryAfter.delete(row.worldId);}await this.save(value);return this.viewOf(value);
    });
  }
  observeSessions(sessions:{id:string;state:string}[]):Promise<void>{
    const ended=sessions.some(row=>this.runningSessions.has(row.id)&&['exited','failed','canceled'].includes(row.state));
    for(const row of sessions){if(row.state==='running')this.runningSessions.add(row.id);else if(['exited','failed','canceled'].includes(row.state))this.runningSessions.delete(row.id);}
    // A restarted launcher never invents a game exit from old session history.
    for(const id of this.runningSessions)if(!sessions.some(row=>row.id===id))this.runningSessions.delete(id);
    if(!ended)return Promise.resolve();
    return this.serial(async()=>{const value=await this.read();let changed=false;for(const row of value.policies)if(row.onGameExit&&!value.pendingExit.includes(row.worldId)){value.pendingExit.push(row.worldId);value.status=value.status.filter(item=>item.worldId!==row.worldId);value.status.push({worldId:row.worldId,state:'pending',reason:'game-exit',updated:new Date(this.clock()).toISOString(),message:'Game closed. Waiting for a safe backup check.'});changed=true;}if(changed)await this.save(value);});
  }
  tick():Promise<WorldBackupAutomationView>{return this.serial(async()=>{
    const value=await this.read(),now=this.clock();
    const selected=value.policies.filter(row=>(this.retryAfter.get(row.worldId)??0)<=now&&(row.onGameExit&&value.pendingExit.includes(row.worldId)||row.intervalHours&&row.nextDue&&Date.parse(row.nextDue)<=now)).sort((a,b)=>(a.nextDue??'').localeCompare(b.nextDue??''))[0];
    if(!selected)return this.viewOf(value);
    const reason:Exclude<WorldBackupReason,'manual'>=selected.onGameExit&&value.pendingExit.includes(selected.worldId)?'game-exit':'scheduled';
    const report=(state:WorldBackupRunStatus['state'],message:string,lastBackup?:string)=>{value.status=value.status.filter(row=>row.worldId!==selected.worldId);value.status.push({worldId:selected.worldId,state,reason,updated:new Date(this.clock()).toISOString(),message:message.slice(0,500),...(lastBackup?{lastBackup}:{})});};
    try{
      await this.options.withSafeAccess(async()=>{
        report('running','Saving a consistent world snapshot.');await this.save(value);
        const backup=await this.options.backups.create(selected.worldId,reason);value.pendingExit=value.pendingExit.filter(name=>name!==selected.worldId);if(selected.intervalHours)selected.nextDue=new Date(this.clock()+selected.intervalHours*3600_000).toISOString();
        // Retention only runs after a new snapshot succeeds, and keeps manual snapshots.
        report('complete','Automatic backup saved.',backup.id);await this.save(value);
        if(selected.keepAutomatic!==null){const result=await this.options.backups.pruneAutomatic(selected.worldId,selected.keepAutomatic);report('complete',`Automatic backup saved. Removed ${result.deleted} older automatic ${result.deleted===1?'snapshot':'snapshots'}.`,backup.id);await this.save(value);}
      });this.retryAfter.delete(selected.worldId);
    }catch(error){const message=error instanceof Error?error.message:'Automatic backup failed.';const busy=/Close Minecraft|world may be open in Minecraft|world lock check timed out|finish.*installation|file changes|folder.*busy|Wait for/i.test(message);report(busy?'deferred':'error',message,value.status.find(row=>row.worldId===selected.worldId)?.lastBackup);this.retryAfter.set(selected.worldId,this.clock()+(busy?30_000:300_000));await this.save(value);}
    return this.viewOf(value);
  });}
}
