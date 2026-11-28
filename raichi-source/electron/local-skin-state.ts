import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {safeDirectory} from './game/files';

export const appearancePaths=['config/raichi-client/local-skin.png','config/raichi-client/local-skin.json','config/raichi-client/skin-network.json','config/raichi-client.json'] as const;
export type AppearancePath=typeof appearancePaths[number];
const markerPath='config/raichi-client/local-skin-commit.pending';
const queues=new Map<string,Promise<unknown>>();
type Commit={key:string;listeners:Set<()=>void>};
const active=new AsyncLocalStorage<Commit>();
const keyOf=(directory:string)=>{if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('Choose a valid Minecraft profile folder.');return path.resolve(directory).toLowerCase();};
const identity=(stat:{dev:number;ino:number;size:number;mtimeMs:number;ctimeMs:number})=>`${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;

/** A read never creates a missing game folder or follows a linked ancestor. */
async function plainAncestors(folder:string){let current=path.parse(path.resolve(folder)).root;for(const part of path.resolve(folder).slice(current.length).split(path.sep).filter(Boolean)){current=path.join(current,part);let stat;try{stat=await fs.lstat(current);}catch(error:any){if(error.code==='ENOENT')return false;throw error;}if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Local appearance cannot follow a linked Minecraft folder.');}return true;}
async function readPlain(file:string,limit:number):Promise<Buffer|null>{
 if(!await plainAncestors(path.dirname(file)))return null;
 let before;try{before=await fs.lstat(file);}catch(error:any){if(error.code==='ENOENT')return null;throw error;}
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size>limit)throw Error('A local appearance file is linked, unavailable or too large.');
 const handle=await fs.open(file,'r');try{const opened=await handle.stat();if(identity(opened)!==identity(before))throw Error('Local appearance changed while opening. Try again.');const chunks:Buffer[]=[];let size=0;while(size<=limit){const buffer=Buffer.alloc(Math.min(64_000,limit+1-size)),read=await handle.read(buffer,0,buffer.length,null);if(!read.bytesRead)break;size+=read.bytesRead;chunks.push(buffer.subarray(0,read.bytesRead));}const after=await fs.lstat(file);if(size>limit||size!==before.size||identity(after)!==identity(before)||identity(await handle.stat())!==identity(before)||!await plainAncestors(path.dirname(file)))throw Error('Local appearance changed while reading. Try again.');return Buffer.concat(chunks,size);}finally{await handle.close();}
}
export async function readAppearanceFile(directory:string,relative:AppearancePath){keyOf(directory);if(!appearancePaths.includes(relative))throw Error('Unknown local appearance path.');return readPlain(path.join(path.resolve(directory),relative),relative.endsWith('.png')?2_000_000:1_048_576);}
async function queued<T>(directory:string,operation:()=>Promise<T>){const key=keyOf(directory);if(active.getStore()?.key===key)return operation();const previous=queues.get(key)??Promise.resolve(),result=previous.catch(()=>{}).then(operation),tail=result.catch(()=>{});queues.set(key,tail);void tail.finally(()=>{if(queues.get(key)===tail)queues.delete(key);});return result;}
async function noPending(directory:string){if(await readPlain(path.join(directory,markerPath),4096)!==null)throw Error('A local appearance update is unfinished. Its files were preserved; finish or restore that update before changing the skin.');}
export function withLocalSkinRead<T>(directory:string,operation:()=>Promise<T>){return queued(directory,async()=>{if(active.getStore()?.key!==keyOf(directory))await noPending(directory);return operation();});}
async function rename(temporary:string,file:string){for(let attempt=0;;attempt++){try{await fs.rename(temporary,file);return;}catch(error:any){if(attempt>=5||!['EPERM','EBUSY','EACCES'].includes(error.code))throw error;await new Promise(resolve=>setTimeout(resolve,20*(attempt+1)));}}}
/** Only the four fixed appearance paths can participate in this transaction. */
export async function writeAppearanceFile(directory:string,relative:AppearancePath,bytes:Buffer|null){
 const key=keyOf(directory);if(active.getStore()?.key!==key)throw Error('Appearance writes require the owned skin commit.');if(!appearancePaths.includes(relative)||bytes!==null&&(!Buffer.isBuffer(bytes)||bytes.length>(relative.endsWith('.png')?2_000_000:1_048_576)))throw Error('Invalid local appearance update.');
 const file=path.join(path.resolve(directory),relative),folder=await safeDirectory(path.dirname(file));await readAppearanceFile(directory,relative);
 if(bytes===null){await fs.rm(file,{force:true});return;}
 const temporary=path.join(folder,`.raichi-appearance-${randomUUID()}.pending`);try{const handle=await fs.open(temporary,'wx',0o600);try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}await readAppearanceFile(directory,relative);if(!await plainAncestors(folder))throw Error('The local appearance folder changed.');await rename(temporary,file);}finally{await fs.rm(temporary,{force:true});}
}
export function afterLocalSkinCommit(directory:string,listener:()=>void){const commit=active.getStore();if(commit?.key===keyOf(directory))commit.listeners.add(listener);else listener();}
/** Shared across Skin Studio, saved looks and history restoration, including
 * nested skin+cape changes. Native readers retain their last good skin while
 * this marker exists; failed writes restore all four exact previous byte sets. */
export function withLocalSkinCommit<T>(directory:string,operation:()=>Promise<T>):Promise<T>{
 const key=keyOf(directory);if(active.getStore()?.key===key)return operation();
 return queued(directory,async()=>{
  await safeDirectory(path.join(path.resolve(directory),'config','raichi-client'));await noPending(directory);
  const before=new Map<AppearancePath,Buffer|null>();for(const relative of appearancePaths)before.set(relative,await readAppearanceFile(directory,relative));
  const marker=path.join(path.resolve(directory),markerPath),markerBytes=Buffer.from(JSON.stringify({schema:1,id:randomUUID(),pid:process.pid,created:new Date().toISOString()}));await fs.writeFile(marker,markerBytes,{flag:'wx',mode:0o600});
  const commit:Commit={key,listeners:new Set()};let rolledBack=true;
  try{return await active.run(commit,async()=>{try{return await operation();}catch(error){try{for(const relative of appearancePaths)await writeAppearanceFile(directory,relative,before.get(relative)!);}catch{rolledBack=false;throw Error('The appearance update could not be rolled back completely. Its pending marker and exact prior look history/backups were preserved; restore them before applying another skin.');}throw error;}});}
  finally{if(rolledBack){const current=await readPlain(marker,4096);if(!current?.equals(markerBytes))throw Error('The local appearance commit marker changed; its files were preserved.');await fs.rm(marker);for(const listener of commit.listeners)try{listener();}catch{/* A renderer notification cannot undo a committed appearance. */}}}
 });
}
/** Recheck exact bytes, not just timestamps: legacy schema2 has no image hash. */
export function readCommittedSkinFiles(directory:string){return withLocalSkinRead(directory,async()=>{const metadata=await readAppearanceFile(directory,'config/raichi-client/local-skin.json');if(metadata&&metadata.length>64_000)throw Error('The local skin metadata is too large.');const png=await readAppearanceFile(directory,'config/raichi-client/local-skin.png');const again=await readAppearanceFile(directory,'config/raichi-client/local-skin.json'),imageAgain=await readAppearanceFile(directory,'config/raichi-client/local-skin.png');if((metadata===null)!==(again===null)||metadata&&!metadata.equals(again!)||(png===null)!==(imageAgain===null)||png&&!png.equals(imageAgain!))throw Error('Local appearance changed while resolving its preview. Try again.');if(active.getStore()?.key!==keyOf(directory))await noPending(directory);return{metadata,png};});}
