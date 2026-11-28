import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {legacyLaunchSettings,legacyValue as get} from './legacy-launch-settings';
import {legacyContentKinds,type LegacyContentKind,type LegacyMigrationReview,type LegacyMigrationInput,type LegacyMigrationResult} from '../src/shared/legacy-migration';
import type {Profile} from '../src/shared/contracts';
import {below,plain,relative,fingerprint,scanPrivate,stageImport,MODPACK_LIMITS} from './modpacks-io';
import {safeDirectory} from './game/files';
import {acquireWorldSnapshotLeases} from './world-lock';

type File={name:string;source:string;kind:LegacyContentKind;bytes:number;digest:string};
type Candidate={view:LegacyMigrationReview['profiles'][number];files:File[]};
type Inspection={view:LegacyMigrationReview;digest:string;rows:Candidate[]};
interface MigrationRepository {directory:string;registerImportedProfile:(input:any)=>Promise<Profile>;updateProfile:(id:string,fields:Partial<Profile>)=>Promise<Profile>}
async function json(file:string){const s=await plain(file);if(!s.isFile()||s.size>4*1024**2)throw Error('The previous launcher metadata is invalid or too large.');return JSON.parse(await fs.readFile(file,'utf8'));}
async function inspect(source:string):Promise<Inspection>{
  if(!(await plain(source)).isDirectory())throw Error('Choose the previous RaichiLauncher folder.');
  const instances=path.join(source,'data','instances.json'),settingsFile=path.join(source,'data','settings.json'),values=await json(instances),global=await json(settingsFile);
  if(!Array.isArray(values)||values.length>1000)throw Error('The previous profile list is invalid or too large.');
  const rows:Candidate[]=[];
  for(const value of values.filter(row=>row&&typeof row==='object'&&!get(row,'IsTrashed'))){
    const name=get(value,'Name'),version=get(value,'MinecraftVersion'),loader=String(get(value,'Loader')??'vanilla').toLowerCase(),folder=get(value,'FolderName'),own=get(value,'UseOwnGameFolder')||get(value,'IsTemporaryBranch');
    if(typeof name!=='string'||!name.trim()||name.length>80||typeof version!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._+ -]{0,79}$/.test(version)||!['vanilla','fabric','quilt','forge','neoforge'].includes(loader))throw Error('A previous profile has unsupported identity metadata.');
    if(own&&(typeof folder!=='string'||path.basename(folder)!==folder||!folder||/[\\/:\x00-\x1f]/.test(folder)))throw Error('A previous profile has an unsafe folder name.');
    const game=own?path.join(source,'instances',folder):get(global,'LinkedMinecraftDataPath');
    if(typeof game!=='string'||!path.isAbsolute(game)||(await plain(game)).isDirectory()!==true)throw Error('A previous profile game folder is unavailable.');
    const files:File[]=[];let bytes=0;const worlds=new Set<string>();
    async function walk(name:string,kind:LegacyContentKind){
      relative(name);const file=below(game,name),stat=await plain(file);
      if(stat.isDirectory()){for(const item of await fs.readdir(file))await walk(name+'/'+item,kind);return;}
      if(path.basename(name)==='session.lock'&&kind==='saves')return;
      if(!stat.isFile()||stat.size>MODPACK_LIMITS.fileBytes)throw Error('A previous content file is unsupported or too large.');
      if(/\.(?:exe|com|cmd|bat|ps1|sh|dll|so|dylib|lnk)$/i.test(name)||name.split('/').some(part=>part.startsWith('.')||/(?:^|[._ -])(?:accounts?|auth|tokens?|credentials?|passwords?|secrets?)(?:[._ -]|$)/i.test(part)))return;
      bytes+=stat.size;if(files.length>=MODPACK_LIMITS.files||bytes>MODPACK_LIMITS.totalBytes)throw Error('A previous profile exceeds the bounded migration size. Use selected portable content imports for larger setups.');
      files.push({name,source:file,kind,bytes:stat.size,digest:await fingerprint(file)});if(kind==='saves')worlds.add(path.join(game,...name.split('/').slice(0,2)));
    }
    for(const kind of legacyContentKinds){const names=kind==='settings'?['options.txt','optionsof.txt','optionsshaders.txt']:kind==='servers'?['servers.dat','servers.dat_old']:[kind];for(const name of names){const exists=await fs.lstat(path.join(game,name)).then(()=>true,(e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return false;throw e;});if(exists)await walk(name,kind);}}
    const normalized=await legacyLaunchSettings(value,global),id=String(rows.length);
    rows.push({view:{id,name:name.trim(),version,loader,source:game,settings:normalized.settings,notes:normalized.notes,categories:legacyContentKinds.map(kind=>({kind,files:files.filter(file=>file.kind===kind).length,bytes:files.filter(file=>file.kind===kind).reduce((sum,file)=>sum+file.bytes,0)}))},files});
  }
  const digest=createHash('sha256').update(await fingerprint(instances)).update(await fingerprint(settingsFile)).update(JSON.stringify(rows)).digest('hex');
  return {digest,rows,view:{ticket:'',source,profiles:rows.map(row=>row.view),warnings:['Each import creates a new private profile. Existing profile choices and original files are preserved.','Select content categories explicitly. Close Minecraft and the previous launcher before copying. Worlds need an existing session.lock for a protected read-only snapshot.','Accounts, tokens, automatic commands and launcher binaries are excluded. Game and loader files are prepared by normal launch checks.']}};
}
export class LegacyMigrationService {
  private reviews=new Map<string,{source:string;inspection:Inspection;expires:number;abort?:AbortController}>();
  constructor(private repository:MigrationRepository,private pick:()=>Promise<string|undefined>,private idle:<T>(run:()=>Promise<T>)=>Promise<T>=run=>run()){}
  async review():Promise<LegacyMigrationReview|undefined>{const source=await this.pick();if(!source)return;const inspection=await inspect(source),ticket=randomUUID();for(const [key,row]of this.reviews)if(!row.abort&&row.expires<Date.now())this.reviews.delete(key);if(this.reviews.size>=8)throw Error('Close an earlier migration review before choosing another source.');this.reviews.set(ticket,{source,inspection,expires:Date.now()+15*60_000});return {...inspection.view,ticket};}
  async release(input:{ticket:string}){const row=this.reviews.get(input?.ticket);if(row?.abort)row.abort.abort();else this.reviews.delete(input?.ticket);}
  async apply(input:LegacyMigrationInput):Promise<LegacyMigrationResult>{
    const review=this.reviews.get(input?.ticket);if(!review||review.expires<Date.now()||review.abort)throw Error('Choose a current migration review.');
    if(!Array.isArray(input.kinds)||new Set(input.kinds).size!==input.kinds.length||input.kinds.some(kind=>!legacyContentKinds.includes(kind))||typeof input.copyLaunchSettings!=='boolean')throw Error('Choose only reviewed content categories and launch settings.');
    const selected=review.inspection.rows.find(row=>row.view.id===input.profileId);if(!selected)throw Error('Choose a reviewed source profile.');
    const controller=new AbortController();review.abort=controller;
    try{return await this.idle(async()=>{
      const fresh=await inspect(review.source);controller.signal.throwIfAborted();if(fresh.digest!==review.inspection.digest)throw Error('The previous launcher or its content changed after review. Review it again.');
      const files=selected.files.filter(file=>input.kinds.includes(file.kind)),worlds=[...new Set(files.filter(file=>file.kind==='saves').map(file=>path.join(selected.view.source,...file.name.split('/').slice(0,2))))],lease=await acquireWorldSnapshotLeases(worlds);
      let imported;
      try{imported=await stageImport(path.join(this.repository.directory,'profiles'),selected.view.name,async stage=>{
        for(const file of files){lease.assertHeld();controller.signal.throwIfAborted();if(await fingerprint(file.source)!==file.digest)throw Error('A selected source file changed after review.');const target=below(stage,file.name);await safeDirectory(path.dirname(target));if(file.kind==='config'||file.kind==='settings')scanPrivate(await fs.readFile(file.source),file.name==='optionsof.txt'||file.name==='optionsshaders.txt'?'options.txt':file.name);await fs.copyFile(file.source,target,1);if(await fingerprint(target)!==file.digest||await fingerprint(file.source)!==file.digest)throw Error('A source file changed during copying.');}
        lease.assertHeld();controller.signal.throwIfAborted();if((await inspect(review.source)).digest!==fresh.digest)throw Error('The previous source changed while copying.');
      },controller.signal);}finally{await lease.release();}
      let profile;try{profile=await this.repository.registerImportedProfile({name:selected.view.name,version:selected.view.version,loader:selected.view.loader,loaderVersion:selected.view.settings.loaderVersion,...imported});profile=await this.repository.updateProfile(profile.id,{independentSettings:true,importNotes:selected.view.notes,...(input.copyLaunchSettings?{launch:{...selected.view.settings,playerName:selected.view.settings.playerName||profile.launch?.playerName||''}}:{})});}catch(error){throw Error('Verified imported files were preserved at '+imported.gameDirectory+'. '+(error instanceof Error?error.message:'Profile registration failed.'));}
      return {profile,files:files.length,bytes:files.reduce((sum,file)=>sum+file.bytes,0),notes:selected.view.notes};
    });}finally{review.abort=undefined;}
  }
  close(){for(const row of this.reviews.values())row.abort?.abort();this.reviews.clear();}
}
