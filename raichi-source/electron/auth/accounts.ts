import {promises as fs} from 'node:fs';
import type {Stats} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {safeDirectory} from '../game/files';
import type {AccountCatalog,AccountChallenge,AccountPoll,MinecraftAccount} from '../../src/shared/accounts';
import {AccountError,MicrosoftIdentity,publicClientId,type AuthFetcher,type DeviceGrant,type MinecraftSession} from './microsoft';

export interface AccountCipher {isEncryptionAvailable():boolean;encryptString(value:string):Buffer;decryptString(value:Buffer):string}
type StoredAccount={account:MinecraftAccount;refreshToken:string;clientId:string};
type Stored={schema:1;selectedId?:string;accounts:StoredAccount[]};
type Pending={grant:DeviceGrant;clientId:string;controller:AbortController;nextPollAt:number;polling:boolean};
const PREFIX=Buffer.from('RAICHIAC1\n');
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
const secret=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=65536&&!/[\x00-\x20\x7f]/.test(value);
const date=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value:any,required:string[],optional:string[]=[])=>value&&typeof value==='object'&&!Array.isArray(value)&&required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>required.includes(key)||optional.includes(key));
function decode(value:unknown):Stored {
  const row=value as any;if(!exact(row,['schema','accounts'],['selectedId'])||row.schema!==1||!Array.isArray(row.accounts)||row.accounts.length>20)throw new Error('Invalid account vault');
  const seen=new Set<string>();for(const entry of row.accounts){const a=entry?.account;if(!exact(entry,['account','refreshToken','clientId'])||!secret(entry.refreshToken)||!exact(a,['id','uuid','username','model','lastVerified','expiresAt','state'],['skinUrl'])||!uuid(a.id)||a.id!==a.uuid||seen.has(a.id)||!/^\w{3,16}$/.test(a.username)||!['classic','slim'].includes(a.model)||!['ready','reauth-required'].includes(a.state)||!date(a.lastVerified)||!date(a.expiresAt))throw new Error('Invalid account record');publicClientId(entry.clientId);if(a.skinUrl!==undefined){const u=new URL(a.skinUrl);if(u.protocol!=='https:'||u.hostname!=='textures.minecraft.net'||u.username||u.password||u.port||u.search||u.hash||!/^\/texture\/[a-f0-9]{32,128}$/i.test(u.pathname))throw new Error('Invalid skin URL');}seen.add(a.id);}
  if(row.selectedId!==undefined&&!seen.has(row.selectedId))throw new Error('Invalid selected account');return row as Stored;
}
const identity=(stat:Stats)=>[stat.dev,stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs].join(':');

/** Only this launcher's explicitly authorized accounts. No other launcher's tokens are read. */
export class AccountsService {
  private state:Stored={schema:1,accounts:[]};private initialized?:Promise<void>;private tail:Promise<unknown>=Promise.resolve();private sessions=new Map<string,MinecraftSession>();private refreshing=new Map<string,Promise<MinecraftSession>>();private pending=new Map<string,Pending>();private readonly identity:MicrosoftIdentity;private readonly file:string;
  constructor(private readonly directory:string,private readonly configuredId:()=>string,private readonly cipher:AccountCipher,fetcher:AuthFetcher,private readonly changed:()=>void=()=>{},private readonly now:()=>number=Date.now){this.file=path.join(directory,'accounts-v1.bin');this.identity=new MicrosoftIdentity(fetcher,now);}
  private serial<T>(operation:()=>Promise<T>){const result=this.tail.catch(()=>{}).then(operation);this.tail=result;return result;}
  private configured(){try{return publicClientId(this.configuredId());}catch{return undefined;}}
  private secure(){if(!this.cipher.isEncryptionAvailable())throw new AccountError('SECURE_STORAGE','Windows account encryption is unavailable. Existing credentials were preserved; sign-in cannot be saved safely.');}
  initialize():Promise<void>{return this.initialized??=this.load();}
  private async load(){
    let stat;try{stat=await fs.lstat(this.file);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw new AccountError('ACCOUNT_STORAGE','Saved accounts could not be read. Their original file was preserved.');}
    this.secure();if(!stat.isFile()||stat.isSymbolicLink()||stat.size<PREFIX.length||stat.size>2_000_000)throw new AccountError('ACCOUNT_STORAGE','The account vault is not a supported regular file. It was preserved.');
    try{const handle=await fs.open(this.file,'r');let bytes:Buffer;try{const before=await handle.stat();if(identity(before)!==identity(stat))throw new Error('Changed vault');bytes=await handle.readFile();if(identity(await handle.stat())!==identity(before)||bytes.length!==stat.size)throw new Error('Changed vault');}finally{await handle.close();}if(!bytes.subarray(0,PREFIX.length).equals(PREFIX))throw new Error('Wrong vault header');this.state=decode(JSON.parse(this.cipher.decryptString(bytes.subarray(PREFIX.length))));}
    catch{throw new AccountError('ACCOUNT_STORAGE','Saved accounts could not be decrypted or validated on this Windows account. The original vault was preserved.');}
  }
  private async save(next:Stored){
    this.secure();decode(next);await safeDirectory(this.directory);const old=await fs.lstat(this.file).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(old&&(!old.isFile()||old.isSymbolicLink()))throw new AccountError('ACCOUNT_STORAGE','The saved account path is not a regular file.');
    const bytes=Buffer.concat([PREFIX,this.cipher.encryptString(JSON.stringify(next))]),temporary=path.join(this.directory,'.accounts-'+randomUUID()+'.tmp');if(bytes.length>2_000_000)throw new AccountError('ACCOUNT_STORAGE','The account vault exceeds its size limit.');
    try{const handle=await fs.open(temporary,'wx',0o600);try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}const current=await fs.lstat(this.file).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return undefined;throw error;});if(Boolean(old)!==Boolean(current)||old&&current&&identity(old)!==identity(current))throw new AccountError('ACCOUNT_STORAGE','Saved accounts changed in another launcher. Restart Raichi before changing accounts.');await fs.rename(temporary,this.file);this.state=next;this.changed();}finally{await fs.unlink(temporary).catch((error:NodeJS.ErrnoException)=>{if(error.code!=='ENOENT')throw error;});}
  }
  async list():Promise<AccountCatalog>{await this.initialize();const client=this.configured();return {accounts:this.state.accounts.map(row=>({...row.account,state:row.clientId===client?row.account.state:'reauth-required'})),selectedId:this.state.selectedId,configured:Boolean(client),secureStorage:this.cipher.isEncryptionAvailable()};}
  async selected():Promise<MinecraftAccount|undefined>{const value=await this.list();return value.accounts.find(row=>row.id===value.selectedId);}
  async begin():Promise<AccountChallenge>{await this.initialize();this.secure();const client=publicClientId(this.configuredId());for(const pending of this.pending.values())pending.controller.abort();this.pending.clear();const controller=new AbortController(),grant=await this.identity.begin(client,controller.signal),id=randomUUID();this.pending.set(id,{grant,clientId:client,controller,nextPollAt:this.now()+grant.intervalSeconds*1000,polling:false});return {id,userCode:grant.userCode,verificationUri:grant.verificationUri,expiresAt:new Date(grant.expiresAt).toISOString(),intervalSeconds:grant.intervalSeconds};}
  async poll(id:string):Promise<AccountPoll>{
    const pending=this.pending.get(id);if(!pending)throw new AccountError('EXPIRED','This sign-in request is no longer active. Start again.');
    if(pending.grant.expiresAt<=this.now()){this.cancel(id);throw new AccountError('EXPIRED','The Microsoft sign-in code expired. Start again.');}
    if(this.configured()!==pending.clientId){this.cancel(id);throw new AccountError('APPLICATION_SETUP','The Microsoft application ID changed. Start sign-in again.');}
    if(pending.polling||this.now()<pending.nextPollAt)return {state:'pending',nextPollAt:new Date(pending.nextPollAt).toISOString()};pending.polling=true;
    try{const result=await this.identity.poll(pending.clientId,pending.grant.deviceCode,pending.controller.signal);
      if(result.state!=='complete'){if(result.state==='slow-down')pending.grant.intervalSeconds=Math.min(60,pending.grant.intervalSeconds+5);pending.nextPollAt=this.now()+pending.grant.intervalSeconds*1000;return {state:'pending',nextPollAt:new Date(pending.nextPollAt).toISOString()};}
      const session=await this.identity.minecraft(result.tokens,pending.clientId,pending.controller.signal);if(this.pending.get(id)!==pending||pending.controller.signal.aborted)throw new AccountError('CANCELED','Sign-in was canceled.');
      await this.serial(async()=>{const state=structuredClone(this.state),existing=state.accounts.findIndex(row=>row.account.id===session.account.id);if(existing<0&&state.accounts.length>=20)throw new AccountError('ACCOUNT_LIMIT','Remove an unused account before saving another.');const row={account:session.account,refreshToken:result.tokens.refreshToken,clientId:pending.clientId};if(existing<0)state.accounts.push(row);else state.accounts[existing]=row;state.selectedId=session.account.id;await this.save(state);this.sessions.set(session.account.id,session);});
      this.pending.delete(id);return {state:'complete',account:structuredClone(session.account)};
    }catch(error){if(!(error instanceof AccountError)||!['NETWORK'].includes(error.code))this.pending.delete(id);else pending.nextPollAt=this.now()+pending.grant.intervalSeconds*1000;throw error;}
    finally{pending.polling=false;}
  }
  cancel(id:string){const pending=this.pending.get(id);pending?.controller.abort();this.pending.delete(id);}
  async select(id:string):Promise<AccountCatalog>{await this.initialize();await this.serial(async()=>{if(!this.state.accounts.some(row=>row.account.id===id))throw new AccountError('ACCOUNT_MISSING','Choose an account saved in this launcher.');await this.save({...structuredClone(this.state),selectedId:id});});return this.list();}
  async remove(id:string):Promise<AccountCatalog>{await this.initialize();await this.serial(async()=>{if(!this.state.accounts.some(row=>row.account.id===id))throw new AccountError('ACCOUNT_MISSING','This account is no longer saved.');const state=structuredClone(this.state);state.accounts=state.accounts.filter(row=>row.account.id!==id);if(state.selectedId===id)state.selectedId=state.accounts[0]?.account.id;await this.save(state);this.sessions.delete(id);});return this.list();}
  async session(id?:string,signal?:AbortSignal):Promise<MinecraftSession>{
    await this.initialize();const selected=id??this.state.selectedId,row=this.state.accounts.find(value=>value.account.id===selected);if(!row)throw new AccountError('ACCOUNT_MISSING','Sign in to a Minecraft-owning Microsoft account first.');if(row.clientId!==this.configured())throw new AccountError('REAUTH_REQUIRED','Sign in again with the current Raichi Microsoft application.');
    const cached=this.sessions.get(row.account.id);if(cached&&Date.parse(cached.account.expiresAt)>this.now()+120000)return structuredClone(cached);
    const existing=this.refreshing.get(row.account.id);if(existing)return structuredClone(await existing);
    const refresh=this.refreshSession(row,signal);this.refreshing.set(row.account.id,refresh);try{return structuredClone(await refresh);}finally{this.refreshing.delete(row.account.id);}
  }
  private async refreshSession(row:StoredAccount,signal?:AbortSignal){
    try{const ms=await this.identity.refresh(row.clientId,row.refreshToken,signal);
      await this.serial(async()=>{const state=structuredClone(this.state),current=state.accounts.find(value=>value.account.id===row.account.id);if(!current)throw new AccountError('ACCOUNT_MISSING','This account was signed out during refresh.');current.refreshToken=ms.refreshToken;await this.save(state);});
      const session=await this.identity.minecraft(ms,row.clientId,signal);if(session.account.id!==row.account.id)throw new AccountError('ACCOUNT_IDENTITY','Microsoft returned a different Minecraft account. Sign in again.');
      await this.serial(async()=>{const state=structuredClone(this.state),current=state.accounts.find(value=>value.account.id===row.account.id);if(!current)throw new AccountError('ACCOUNT_MISSING','This account was signed out during refresh.');current.account=session.account;await this.save(state);this.sessions.set(row.account.id,session);});return session;
    }catch(error){if(error instanceof AccountError&&error.code==='REAUTH_REQUIRED')await this.serial(async()=>{const state=structuredClone(this.state),current=state.accounts.find(value=>value.account.id===row.account.id);if(current){current.account.state='reauth-required';await this.save(state);this.sessions.delete(row.account.id);}});throw error;}
  }
  close(){for(const pending of this.pending.values())pending.controller.abort();this.pending.clear();this.sessions.clear();}
}
