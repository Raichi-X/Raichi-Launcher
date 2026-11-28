import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {safeDirectory} from '../game/files';
import {cdn,filename,type Fetcher,type VersionFile} from './modrinth';

export interface CatalogFile {file:string;release:()=>Promise<void>}
/** Only verified Modrinth metadata supplies URLs, names, sizes and hashes. */
export async function downloadCatalogFile(directory:string,file:VersionFile,extension:'.zip'|'.mrpack',fetcher:Fetcher,signal:AbortSignal):Promise<CatalogFile>{
  const name=filename(file.name);if(!name.toLowerCase().endsWith(extension)||!Number.isSafeInteger(file.size)||file.size<1||file.size>256*1024**2||!/^[a-f0-9]{128}$/i.test(file.sha512))throw new Error('Choose a supported pack archive up to 256 MiB with a SHA-512 checksum.');
  const url=cdn(file.url,true)!;signal.throwIfAborted();const root=await safeDirectory(path.join(directory,'catalog-downloads')),folder=path.join(root,randomUUID());await fs.mkdir(folder);
  const destination=path.join(folder,name),temporary=path.join(folder,'download.pending');let released=false;
  const release=async()=>{if(released)return;released=true;const stat=await fs.lstat(folder).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return;throw error;});if(!stat)return;if(stat.isSymbolicLink()||!stat.isDirectory()||path.dirname(await fs.realpath(folder)).toLowerCase()!==root.toLowerCase())throw new Error('The pack download folder changed; cleanup was stopped.');for(const target of [temporary,destination])await fs.unlink(target).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});await fs.rmdir(folder).catch((error:NodeJS.ErrnoException)=>{if(!['ENOENT','ENOTEMPTY'].includes(error.code??''))throw error;});};
  let response:Response|undefined;let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  try{
    response=await fetcher(url,{redirect:'error',signal,headers:{'User-Agent':'Raichi pack installation','Accept':'application/octet-stream'}});if(!response.ok)throw new Error(`The pack download returned ${response.status}. Retry later.`);if(response.url&&cdn(response.url,true)!==url)throw new Error('The pack download location changed.');
    const length=Number(response.headers.get('content-length'));if(response.headers.has('content-length')&&(!Number.isSafeInteger(length)||length!==file.size))throw new Error('The pack download size changed.');if(!response.body)throw new Error('The pack download was empty.');
    reader=response.body.getReader();const handle=await fs.open(temporary,'wx',0o600),hash=createHash('sha512');let size=0;
    try{for(;;){signal.throwIfAborted();const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>file.size)throw new Error('The pack download exceeded its reviewed size.');hash.update(next.value);await handle.writeFile(next.value);}signal.throwIfAborted();if(size!==file.size||hash.digest('hex')!==file.sha512.toLowerCase())throw new Error('The pack download failed SHA-512 verification.');await handle.sync();}finally{await reader.cancel().catch(()=>{});await handle.close();}
    await safeDirectory(folder);await fs.rename(temporary,destination);return {file:destination,release};
  }catch(error){await release();throw error;}finally{await reader?.cancel().catch(()=>{});await response?.body?.cancel().catch(()=>{});}
}
