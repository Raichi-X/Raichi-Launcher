import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {CurseForgeStatus} from '../../src/shared/curseforge-contracts';
import {safeDirectory} from '../game/files';

export interface CurseForgeEncryption {available():boolean;encrypt(value:string):Buffer;decrypt(value:Buffer):string}
export class CurseForgeKeyStore {
 private serial:Promise<unknown>=Promise.resolve();
 constructor(private directory:string,private encryption:CurseForgeEncryption){}
 private file(){return path.join(this.directory,'curseforge-access-v1.json');}
 async key():Promise<string|undefined>{
  if(!this.encryption.available())return;
  let bytes:Buffer;try{const stat=await fs.lstat(this.file());if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>16384)throw Error('Stored CurseForge access needs repair. Remove and re-enter the key.');bytes=await fs.readFile(this.file());}catch(error:any){if(error?.code==='ENOENT')return;throw error;}
  try{const row=JSON.parse(bytes.toString('utf8'));if(row.schema!==1||typeof row.encrypted!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(row.encrypted))throw Error();const key=this.encryption.decrypt(Buffer.from(row.encrypted,'base64'));this.validate(key);return key;}catch{throw Error('Stored CurseForge access could not be unlocked. Remove and re-enter the key on this Windows account.');}
 }
 private validate(value:unknown):asserts value is string {if(typeof value!=='string'||value.length<16||value.length>1024||/[^\x21-\x7e]/.test(value))throw Error('Enter your own complete CurseForge API key.');}
 async status():Promise<CurseForgeStatus>{const secureStorage=this.encryption.available();let configured=false,message='Add a registered CurseForge API key to enable search and verified installation.';try{configured=Boolean(await this.key());if(configured)message='CurseForge API access is configured on this Windows account. Live access is checked when searching.';}catch(error){message=error instanceof Error?error.message:'Stored access needs repair.';}if(!secureStorage)message='Windows secure storage is unavailable. A plaintext API key will not be saved.';return{configured,secureStorage,setupRequired:!configured,message};}
 async set(value:unknown){this.validate(value);if(!this.encryption.available())throw Error('Windows secure storage is unavailable. The API key was not saved.');const encrypted=this.encryption.encrypt(value).toString('base64');const operation=this.serial.then(async()=>{await safeDirectory(this.directory);const target=this.file();try{const stat=await fs.lstat(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('Stored CurseForge access is not a normal owned file.');}catch(error:any){if(error?.code!=='ENOENT')throw error;}const temp=path.join(this.directory,'curseforge-key-'+randomUUID()+'.tmp');try{await fs.writeFile(temp,JSON.stringify({schema:1,encrypted}),{flag:'wx',mode:0o600});await fs.rename(temp,target);}finally{await fs.unlink(temp).catch(()=>{});}});this.serial=operation.catch(()=>{});await operation;return this.status();}
 async clear(){const operation=this.serial.then(async()=>{try{const stat=await fs.lstat(this.file());if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('Stored CurseForge access is not a normal owned file.');await fs.unlink(this.file());}catch(error:any){if(error?.code!=='ENOENT')throw error;}});this.serial=operation.catch(()=>{});await operation;return this.status();}
}
