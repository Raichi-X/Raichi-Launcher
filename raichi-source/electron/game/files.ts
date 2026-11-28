import {promises as fs,createReadStream,realpathSync} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
export type Fetcher=(url:string,init?:RequestInit)=>Promise<Response>;
const hosts=new Set(['piston-meta.mojang.com','launchermeta.mojang.com','launcher.mojang.com','piston-data.mojang.com','libraries.minecraft.net','resources.download.minecraft.net','meta.fabricmc.net','maven.fabricmc.net','meta.quiltmc.org','maven.quiltmc.org','maven.quiltmc.net','maven.minecraftforge.net','maven.neoforged.net']);
export function officialURL(value:unknown){if(typeof value!=='string'||value.length>2048)throw new Error('Invalid game download location.');const u=new URL(value);if(u.protocol!=='https:'||!hosts.has(u.hostname)||u.username||u.password||u.port||u.hash)throw new Error('Unexpected game download location.');return u.href;}
export function relativePath(value:unknown){if(typeof value!=='string'||!value||value.length>400||/[\\\x00-\x1f:<>"|?*]/.test(value)||value.startsWith('/')||value.split('/').some(x=>!x||x==='.'||x==='..'||/[. ]$/.test(x)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x)))throw new Error('Unsafe game file path.');return value;}
export function below(root:string,relative:string){const base=path.resolve(root),target=path.resolve(base,relativePath(relative));if(!target.toLowerCase().startsWith(base.toLowerCase()+path.sep))throw new Error('Game file escaped its cache.');return target;}
/** Canonical directory key, including folders that are about to be created. */
export function gameDirectoryKey(directory: string): string {
  let ancestor = path.resolve(directory);
  const missing: string[] = [];
  while (true) {
    try {
      ancestor = realpathSync.native(ancestor);
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      const parent = path.dirname(ancestor);
      if (parent === ancestor) break;
      missing.push(path.basename(ancestor));
      ancestor = parent;
    }
  }
  const resolved = path.resolve(ancestor, ...missing.reverse()).normalize('NFC');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function gameDirectoryKeysOverlap(left: string, right: string): boolean {
  const contains = (parent: string, child: string) => {
    const relative = path.relative(parent, child);
    return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
  };
  return contains(left, right) || contains(right, left);
}

export async function safeDirectory(folder:string){
  const absolute=path.resolve(folder);const parsed=path.parse(absolute);let current=parsed.root;
  for(const part of absolute.slice(current.length).split(path.sep).filter(Boolean)){current=path.join(current,part);try{const s=await fs.lstat(current);if(!s.isDirectory()||s.isSymbolicLink())throw new Error('Choose a Minecraft folder without symbolic links or junctions.');}catch(e:any){if(e.code!=='ENOENT')throw e;try{await fs.mkdir(current);}catch(created:any){if(created.code!=='EEXIST')throw created;const s=await fs.lstat(current);if(!s.isDirectory()||s.isSymbolicLink())throw new Error('Game directory changed while preparing files.');}}}
  return absolute;
}
export async function hashFile(file:string,algorithm='sha1',signal?:AbortSignal){signal?.throwIfAborted();const hash=createHash(algorithm);for await(const chunk of createReadStream(file)){signal?.throwIfAborted();hash.update(chunk as Buffer);}return hash.digest('hex');}
export async function validFile(file:string,sha1:string,size?:number,signal?:AbortSignal){try{const stat=await fs.lstat(file);return stat.isFile()&&!stat.isSymbolicLink()&&(size===undefined||stat.size===size)&&await hashFile(file,'sha1',signal)===sha1.toLowerCase();}catch(e:any){if(signal?.aborted)throw e;return false;}}
const hardlinkFallbackCodes=new Set(['EXDEV','EPERM','EACCES','EMLINK','ENOSYS','EOPNOTSUPP','ENOTSUP','EINVAL','EEXIST']);
export async function boundedResponse(response:Response,max:number){if(!response.ok||!response.body)throw new Error(`Game service returned ${response.status}.`);if(Number(response.headers.get('content-length'))>max)throw new Error('Game metadata exceeded its size limit.');const chunks:Buffer[]=[];let bytes=0;for await(const raw of response.body as any){const b=Buffer.from(raw);bytes+=b.length;if(bytes>max)throw new Error('Game metadata exceeded its size limit.');chunks.push(b);}return Buffer.concat(chunks);}
function transientDownloadError(error:unknown){
  const seen=new Set<unknown>();let current:any=error;
  while(current&&!seen.has(current)){seen.add(current);const code=String(current.code??'');const message=String(current.message??'');
    if(current.name==='TimeoutError'||current.name==='AbortError'||/(?:ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_PROXY_CONNECTION_FAILED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_TIMED_OUT|ERR_NETWORK_CHANGED|ECONNRESET|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET|fetch failed|operation was aborted due to timeout)/i.test(`${code} ${message}`))return true;
    current=current.cause;
  }
  return false;
}
function retryDelay(attempt:number,signal:AbortSignal){signal.throwIfAborted();return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},500*2**attempt);const abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(signal.reason??new Error('Download canceled.'));};signal.addEventListener('abort',abort,{once:true});});}
export class GameFiles {
  // Checksummed game assets are immutable in normal use. Cache a successful
  // verification for this process while the file identity and timestamps match;
  // a replaced or edited file is still hashed again before it is trusted.
  private verified=new Map<string,{signature:string;sha1:string}>();
  private ready:Promise<void>;private persistSerial:Promise<void>=Promise.resolve();private persistTimer?:ReturnType<typeof setTimeout>;private dirty=false;
  constructor(readonly root:string,readonly fetcher:Fetcher,readonly reuseRoots:string[]=[],private readonly verificationCache?:string){this.ready=this.loadVerificationCache();}
  private signature(stat:import('node:fs').Stats){return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;}
  private trustedCachePath(file:string){const resolved=path.resolve(file).toLowerCase();return [this.root,...this.reuseRoots].some(root=>resolved.startsWith(path.resolve(root).toLowerCase()+path.sep.toLowerCase()));}
  private async loadVerificationCache(){if(!this.verificationCache)return;try{const stat=await fs.lstat(this.verificationCache);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>24_000_000)return;const value=JSON.parse(await fs.readFile(this.verificationCache,'utf8'));if(value?.schema!==1||!Array.isArray(value.files)||value.files.length>100_000)return;for(const row of value.files){if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||!path.isAbsolute(row[0])||!this.trustedCachePath(row[0])||typeof row[1]!=='string'||row[1].length>180||!/^[0-9a-f]{40}$/i.test(row[2]))continue;this.verified.set(path.resolve(row[0]).toLowerCase(),{signature:row[1],sha1:row[2].toLowerCase()});}}catch{/* A missing, old or invalid cache only costs a checksum pass. */}}
  private scheduleCacheWrite(){if(!this.verificationCache)return;this.dirty=true;if(this.persistTimer)return;this.persistTimer=setTimeout(()=>{this.persistTimer=undefined;void this.flushVerificationCache().catch(()=>{});},1500);this.persistTimer.unref?.();}
  async flushVerificationCache(){if(this.persistTimer)clearTimeout(this.persistTimer);this.persistTimer=undefined;await this.ready;if(!this.verificationCache||!this.dirty)return;this.dirty=false;let rows=[...this.verified.entries()].slice(-100_000).map(([file,row])=>[file,row.signature,row.sha1]);let encoded=JSON.stringify({schema:1,files:rows});while(Buffer.byteLength(encoded)>20_000_000&&rows.length>5_000){rows=rows.slice(-Math.ceil(rows.length/2));encoded=JSON.stringify({schema:1,files:rows});}const task=this.persistSerial.then(async()=>{await safeDirectory(path.dirname(this.verificationCache!));const previous=await fs.lstat(this.verificationCache!).catch((error:any)=>{if(error?.code==='ENOENT')return null;throw error;});if(previous&&(previous.isSymbolicLink()||!previous.isFile()))throw new Error('The game verification cache is not a regular file.');const temporary=this.verificationCache!+'.'+randomUUID()+'.tmp';try{await fs.writeFile(temporary,encoded,{flag:'wx'});await fs.rename(temporary,this.verificationCache!);}finally{await fs.rm(temporary,{force:true}).catch(()=>{});}});this.persistSerial=task.catch(()=>{});await task;}
  private remember(file:string,sha1:string,signature:string){if(this.verified.size>=200_000){for(let i=0;i<50_000;i++){const oldest=this.verified.keys().next().value;if(oldest===undefined)break;this.verified.delete(oldest);}}this.verified.set(path.resolve(file).toLowerCase(),{signature,sha1:sha1.toLowerCase()});this.scheduleCacheWrite();}
  private async rememberVerified(file:string,sha1:string){try{const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())return;this.remember(file,sha1,this.signature(stat));}catch{/* A missing cache entry only costs a checksum pass on the next launch. */}}
  private async verifiedFile(file:string,sha1:string,size:number|undefined,signal?:AbortSignal){
    await this.ready;signal?.throwIfAborted();let stat:import('node:fs').Stats;
    try{stat=await fs.lstat(file);}catch(error:any){if(signal?.aborted)throw error;if(error?.code==='ENOENT')return false;throw error;}
    if(!stat.isFile()||stat.isSymbolicLink()||size!==undefined&&stat.size!==size)return false;
    const key=path.resolve(file).toLowerCase(),signature=this.signature(stat),cached=this.verified.get(key);
    if(cached?.signature===signature&&cached.sha1===sha1.toLowerCase())return true;
    const actual=await hashFile(file,'sha1',signal),after=await fs.lstat(file);
    if(this.signature(after)!==signature||!after.isFile()||after.isSymbolicLink())return false;
    if(actual!==sha1.toLowerCase())return false;
    this.remember(file,actual,signature);return true;
  }
  private async metadataResponse(url:string,signal:AbortSignal){
    const address=officialURL(url),maxAttempts=4;
    for(let attempt=0;attempt<maxAttempts;attempt++){
      signal.throwIfAborted();
      try{
        const response=await this.fetcher(address,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
        if([408,429,500,502,503,504].includes(response.status)&&attempt+1<maxAttempts){await response.body?.cancel().catch(()=>{});await retryDelay(attempt,signal);continue;}
        return response;
      }catch(error){
        if(signal.aborted)throw error;
        if(attempt+1>=maxAttempts||!transientDownloadError(error))throw this.networkDiagnostic(error,url,'read game metadata');
        await retryDelay(attempt,signal);
      }
    }
    throw new Error('Official metadata could not be reached after several attempts.');
  }
  async json(url:string,signal:AbortSignal){const r=await this.metadataResponse(url,signal);return JSON.parse((await boundedResponse(r,8_000_000)).toString('utf8'));}
  async text(url:string,limit:number,signal:AbortSignal){const r=await this.metadataResponse(url,signal);return (await boundedResponse(r,limit)).toString('utf8');}
  private networkDiagnostic(error:unknown,url:string,action:string){
    if(!transientDownloadError(error))return error;
    const seen=new Set<unknown>();let current:any=error,detail='network request failed';
    while(current&&!seen.has(current)){seen.add(current);const value=`${current.code??''} ${current.message??''}`;const match=value.match(/ERR_[A-Z_]+|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ENETUNREACH|EHOSTUNREACH/i);if(match){detail=match[0];break;}current=current.cause;}
    let host='the Minecraft file service';try{host=new URL(url).hostname;}catch{}
    const wrapped=new Error(`Raichi could not ${action} from ${host} (${detail}). Check that Windows and Raichi have network access, then retry. Existing game files were left untouched.`);(wrapped as Error&{cause?:unknown}).cause=error;return wrapped;
  }
  async ensure(relative:string,url:string,sha1:string,size:number|undefined,signal:AbortSignal,onBytes:(bytes:number)=>void=()=>{}){
    if(!/^[a-f0-9]{40}$/i.test(sha1))throw new Error('A game file is missing its required checksum.');
    if(size!==undefined&&(!Number.isSafeInteger(size)||size<0||size>512_000_000))throw new Error('Invalid game file size.');
    relativePath(relative);officialURL(url);const target=below(this.root,relative);
    if(await this.verifiedFile(target,sha1,size,signal))return target;
    for(const root of this.reuseRoots){
      const source=below(root,relative);
      if(!await this.verifiedFile(source,sha1,size,signal))continue;
      await safeDirectory(path.dirname(target));
      const object=/^assets\/objects\/([a-f\d]{2})\/([a-f\d]{40})$/i.exec(relative);
      const immutableObject=!!object&&object[2].toLowerCase()===sha1.toLowerCase()&&object[1].toLowerCase()===object[2].slice(0,2).toLowerCase();
      if(immutableObject){
        let linked=false;
        try{await fs.link(source,target);linked=true;signal.throwIfAborted();if(await this.verifiedFile(target,sha1,size,signal))return target;await fs.rm(target,{force:true});throw new Error('An existing game file changed during preparation.');}
        catch(error:any){if(linked)await fs.rm(target,{force:true});if(error?.code==='EEXIST'&&await this.verifiedFile(target,sha1,size,signal))return target;if(!hardlinkFallbackCodes.has(error?.code))throw error;}
      }
      const temporary=target+'.'+randomUUID()+'.part';
      try{await fs.copyFile(source,temporary,1);signal.throwIfAborted();if(!await this.verifiedFile(temporary,sha1,size,signal))throw new Error('An existing game file changed during preparation.');await fs.rename(temporary,target);await this.rememberVerified(target,sha1);return target;}
      finally{await fs.rm(temporary,{force:true});}
    }
    await safeDirectory(path.dirname(target));
    const maxAttempts=4;
    for(let attempt=0;attempt<maxAttempts;attempt++){
      const temporary=target+'.'+randomUUID()+'.part';
      try{
        const r=await this.fetcher(url,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(180000)])});
        if(!r.ok||!r.body){
          const retryable=[408,429,500,502,503,504].includes(r.status);
          if(retryable&&attempt+1<maxAttempts){await r.body?.cancel().catch(()=>{});await retryDelay(attempt,signal);continue;}
          throw new Error(`Could not download ${path.basename(target)} (${r.status}).`);
        }
        const h=await fs.open(temporary,'wx');const hash=createHash('sha1');let bytes=0;
        try{for await(const raw of r.body as any){signal.throwIfAborted();const b=Buffer.from(raw);bytes+=b.length;if(bytes>(size??512_000_000))throw new Error('Game file exceeded its declared size.');hash.update(b);await h.writeFile(b);onBytes(b.length);}}finally{await h.close();}
        if((size!==undefined&&bytes!==size)||(size!==0&&!bytes)||hash.digest('hex').toLowerCase()!==sha1.toLowerCase())throw new Error(`Checksum verification failed for ${path.basename(target)}.`);
        signal.throwIfAborted();await fs.rename(temporary,target);await this.rememberVerified(target,sha1);return target;
      }catch(error){
        if(signal.aborted)throw error;
        if(attempt+1>=maxAttempts||!transientDownloadError(error))throw this.networkDiagnostic(error,url,`download ${path.basename(target)}`);
        await retryDelay(attempt,signal);
      }finally{await fs.rm(temporary,{force:true});}
    }
    throw new Error(`Could not download ${path.basename(target)} after ${maxAttempts} attempts.`);
  }
  async checkedJSON(relative:string,url:string,sha1:string,size:number|undefined,signal:AbortSignal){const file=await this.ensure(relative,url,sha1,size,signal);return JSON.parse(await fs.readFile(file,'utf8'));}
}
