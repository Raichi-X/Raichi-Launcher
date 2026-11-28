import {appendFileSync,lstatSync,mkdirSync,renameSync,rmSync} from 'node:fs';
import path from 'node:path';

const phases=[
  'process-started','application-ready','workspace-initializing','workspace-ready',
  'bedrock-initializing','bedrock-ready','installations-initializing','installations-ready','content-updates-recovery',
  'services-ready','window-created','page-loading','page-loaded','window-shown','renderer-ready','shutdown',
] as const;
export type StartupPhase=typeof phases[number];
export type StartupFailure='initialization'|'page-load'|'renderer'|'process'|'unhandled'|'window-unresponsive'|'automatic-world-backup';
const failureKinds=new Set<StartupFailure>(['initialization','page-load','renderer','process','unhandled','window-unresponsive','automatic-world-backup']);
const knownPhases=new Set<string>(phases);
const reasons=new Set(['clean-exit','abnormal-exit','killed','crashed','oom','launch-failed','integrity-failure','memory-eviction']);
const processTypes=new Set(['GPU','Utility','Zygote','Sandbox helper','Browser','Renderer','Pepper Plugin','Pepper Plugin Broker']);
const errorNames=new Set(['Error','TypeError','SyntaxError','RangeError','ReferenceError','URIError','EvalError','AbortError','AggregateError','SystemError']);
const codeSummaries:Record<string,string>={
  EACCES:'Access was denied.',EPERM:'A file operation was not permitted.',ENOENT:'A required file or folder was not found.',
  ENOTDIR:'An expected folder is a file.',EISDIR:'An expected file is a folder.',ENOSPC:'The drive has no free space.',
  EROFS:'The drive is read-only.',EBUSY:'A required file is busy.',EMFILE:'Too many files are open.',
  ENFILE:'The system has too many open files.',EIO:'The drive reported an input/output error.',
  EEXIST:'A file already exists at the requested location.',EINVAL:'A file operation received an invalid argument.',
  ERR_ABORTED:'The operation was cancelled.',ERR_FAILED:'The operation failed.',ERR_FILE_NOT_FOUND:'The application page was not found.',
};

/** No arbitrary error text, stacks, URLs, paths or application data enter the log. */
export function startupErrorSummary(error:unknown):{name:string;code?:string;summary:string}{
  let name='Error',code:string|undefined,message='';
  try{
    if(error&&typeof error==='object'){
      const value=error as {name?:unknown;code?:unknown;message?:unknown};
      if(typeof value.name==='string'&&errorNames.has(value.name))name=value.name;
      if(typeof value.code==='string'&&Object.hasOwn(codeSummaries,value.code))code=value.code;
      if(typeof value.message==='string')message=value.message;
    }
  }catch{/* Unusual Error getters must not affect opening the launcher. */}
  if(code)return {name,code,summary:codeSummaries[code]};
  const summary=/unsupported workspace version/i.test(message)?'The saved workspace needs migration.':
    /recovery journal target changed/i.test(message)?'An interrupted installation requires review.':
    /download history (?:is invalid|needs migration)/i.test(message)?'The saved download history requires review.':
    /unsupported bedrock server list/i.test(message)?'The saved Bedrock server list requires review.':
    /cannot read .+original file (?:has been |is )?preserved/i.test(message)?'A saved settings file could not be read; its original was preserved.':
    name==='SyntaxError'?'Saved data or application code could not be parsed.':
    name==='AbortError'?'The operation was cancelled.':'The operation failed; private error details were omitted.';
  return {name,summary};
}

interface Options {maxBytes?:number;now?:()=>Date}
/** Synchronous, best-effort records survive immediate app.exit; a log failure never blocks startup. */
export class StartupDiagnostics{
  readonly directory:string;
  readonly file:string;
  private readonly version:string;
  private readonly maxBytes:number;
  private readonly now:()=>Date;
  private current:StartupPhase='process-started';
  constructor(userDataDirectory:string,version:string,options:Options={}){
    this.directory=path.join(userDataDirectory,'diagnostics');this.file=path.join(this.directory,'startup.log');
    this.version=/^\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]{0,60})?$/.test(version)?version:'unknown';
    this.maxBytes=Number.isSafeInteger(options.maxBytes)&&options.maxBytes!>=512&&options.maxBytes!<=131072?options.maxBytes!:131072;
    this.now=options.now??(()=>new Date());
  }
  phase(phase:StartupPhase):boolean{
    if(!knownPhases.has(phase))return false;
    this.current=phase;return this.write({event:'phase',phase});
  }
  failure(kind:StartupFailure,error:unknown):boolean{
    if(!failureKinds.has(kind))return false;
    return this.write({event:'failure',phase:this.current,kind,error:startupErrorSummary(error)});
  }
  pageLoadFailed(code:number,isMainFrame=true):boolean{
    if(!isMainFrame)return false;
    return this.write({event:'page-load-failed',phase:this.current,code:this.integer(code)});
  }
  rendererGone(reason:unknown,exitCode:unknown):boolean{
    return this.write({event:'renderer-gone',phase:this.current,reason:this.reason(reason),exitCode:this.integer(exitCode)});
  }
  childProcessGone(type:unknown,reason:unknown,exitCode:unknown):boolean{
    return this.write({event:'child-process-gone',phase:this.current,type:typeof type==='string'&&processTypes.has(type)?type:'unknown',reason:this.reason(reason),exitCode:this.integer(exitCode)});
  }
  private integer(value:unknown){return typeof value==='number'&&Number.isSafeInteger(value)&&Math.abs(value)<=2147483647?value:undefined;}
  private reason(value:unknown){return typeof value==='string'&&reasons.has(value)?value:'unknown';}
  private safeFile(file:string){
    try{const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Diagnostic target is not a regular file.');return stat;}
    catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}
  }
  private write(details:Record<string,unknown>):boolean{
    try{
      mkdirSync(this.directory,{recursive:true});const directory=lstatSync(this.directory);
      if(!directory.isDirectory()||directory.isSymbolicLink())return false;
      const line=JSON.stringify({schema:1,at:this.now().toISOString(),version:this.version,pid:process.pid,...details})+'\n';
      if(Buffer.byteLength(line)>this.maxBytes)return false;
      const files=[this.file,this.file+'.1',this.file+'.2'];
      const stats=files.map(file=>this.safeFile(file));
      // Bound old oversized files too, including files from an earlier diagnostic implementation.
      for(let index=0;index<files.length;index++)if(stats[index]&&stats[index]!.size>this.maxBytes){rmSync(files[index]);stats[index]=undefined;}
      if(stats[0]&&stats[0].size+Buffer.byteLength(line)>this.maxBytes){
        rmSync(this.file+'.2',{force:true});
        if(stats[1])renameSync(this.file+'.1',this.file+'.2');
        renameSync(this.file,this.file+'.1');
      }
      appendFileSync(this.file,line,{encoding:'utf8',mode:0o600});return true;
    }catch{return false;}
  }
}
export const createStartupDiagnostics=(userDataDirectory:string,version:string)=>new StartupDiagnostics(userDataDirectory,version);
