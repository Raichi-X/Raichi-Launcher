import {promises as fs} from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import type {BedrockStatus,BedrockRoot,BedrockKind,BedrockEntry,BedrockSkin,BedrockServer,BedrockServerList,BedrockServerMutation} from '../src/shared/contracts';

export const bedrockHelpLinks={
  trial:'https://help.minecraft.net/hc/en-us/articles/12094603233677',
  offline:'https://support.xbox.com/en-us/help/games-apps/game-setup-and-play/play-games-offline-on-windows-10-using-offline-mode'
} as const;

const folders:Record<BedrockKind,string[]>={worlds:['minecraftWorlds'],resourcepacks:['resource_packs','development_resource_packs'],behaviorpacks:['behavior_packs','development_behavior_packs'],skinpacks:['skin_packs','development_skin_packs']};
const safeName=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<240&&path.basename(value)===value&&!/[\\/:\x00-\x1f]/.test(value)&&value!=='.'&&value!=='..';
const get=(o:any,key:string)=>o?.[key]??o?.[key[0].toLowerCase()+key.slice(1)];
const within=(base:string,target:string)=>{const relative=path.relative(base,target);return relative!==''&&!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative);};
/** All metadata/texture reads reject junctions and symbolic links, including ancestors. */
async function localFile(base:string,relative:string,limit=262144){
  if(typeof relative!=='string'||relative.length>512||path.isAbsolute(relative))throw new Error('Invalid local content file.');
  const parts=relative.replace(/\\/g,'/').split('/');if(parts.some(part=>!safeName(part)))throw new Error('Invalid local content file.');
  let target=base;for(let i=0;i<parts.length;i++){target=path.join(target,parts[i]);const stat=await fs.lstat(target);if(stat.isSymbolicLink()||(i<parts.length-1?!stat.isDirectory():!stat.isFile()))throw new Error('Linked content files are not read.');if(i===parts.length-1&&stat.size>limit)throw new Error('Content metadata is too large.');}
  const real=await fs.realpath(target);if(!within(base,real))throw new Error('Content file points outside its folder.');return fs.readFile(real);
}
async function jsonFile(base:string,name:string){return JSON.parse((await localFile(base,name)).toString('utf8').replace(/^\uFEFF/,''));}
async function imageFile(base:string,name:string):Promise<string|undefined>{
  try{const bytes=await localFile(base,name,1048576);const png=bytes.length>24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const jpeg=bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;if(!png&&!jpeg)return;if(png&&(bytes.readUInt32BE(16)>4096||bytes.readUInt32BE(20)>4096))return;return `data:image/${png?'png':'jpeg'};base64,${bytes.toString('base64')}`;}catch{return;}
}
async function language(base:string){
  const result:Record<string,string>=Object.create(null);try{for(const line of (await localFile(base,'texts/en_US.lang')).toString('utf8').split(/\r?\n/)){const at=line.indexOf('=');if(at>0&&!line.trimStart().startsWith('#'))result[line.slice(0,at).trim()]=line.slice(at+1).split('##')[0].trim();}}catch{}return result;
}
// Constant read-only query. Renderer input is never interpolated into a shell.
const officialWindowsBedrockPackage=`$p=Get-AppxPackage -ErrorAction Stop | Where-Object { ($_.Name -eq 'Microsoft.MinecraftUWP' -or $_.Name -eq 'Microsoft.MinecraftWindows') -and $_.PublisherId -eq '8wekyb3d8bbwe' } | Select-Object -First 1`;
const queryScript=`${officialWindowsBedrockPackage}; [Console]::Out.Write((@{installed=($null -ne $p);version=$(if($p){$p.Version.ToString()}else{$null})} | ConvertTo-Json -Compress))`;
export function queryWindowsBedrock():Promise<{installed:boolean;version?:string}>{
  if(process.platform!=='win32')return Promise.resolve({installed:false});
  return new Promise((resolve,reject)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',queryScript],{windowsHide:true,timeout:12000,maxBuffer:65536},(error,stdout)=>{
    if(error){reject(new Error('Windows could not check the Bedrock installation. Refresh to try again.'));return;}
    try{const value=JSON.parse(stdout.replace(/^\uFEFF/,''));if(typeof value.installed!=='boolean')throw new Error();resolve({installed:value.installed,version:typeof value.version==='string'?value.version:undefined});}catch{reject(new Error('Windows returned an unreadable Bedrock status.'));}
  }));
}
// Activate the verified installed app by its manifest identity. A protocol URI
// alone can be accepted by Windows without opening the intended application.
// No paths, command arguments or app identities come from the renderer.
export const windowsBedrockActivationScript=String.raw`
$ErrorActionPreference='Stop'
${officialWindowsBedrockPackage}
if(-not $p){throw 'The official Minecraft for Windows installation was not found.'}
$manifest=Get-AppxPackageManifest -Package $p.PackageFullName -ErrorAction Stop
$application=@($manifest.Package.Applications.Application | Where-Object { $_.Id -eq 'Game' }) | Select-Object -First 1
if(-not $application){$application=@($manifest.Package.Applications.Application) | Select-Object -First 1}
if(-not $application -or [string]::IsNullOrWhiteSpace($application.Id)){throw 'Minecraft has no registered Windows application entry.'}
$aumid=$p.PackageFamilyName+'!'+$application.Id
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace RaichiBedrock {
 [ComImport,Guid("2e941141-7f97-4756-ba1d-9decde894a3d"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
 interface IApplicationActivationManager {
  [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string appId,[MarshalAs(UnmanagedType.LPWStr)] string arguments,uint options,out uint processId);
  [PreserveSig] int ActivateForFile([MarshalAs(UnmanagedType.LPWStr)] string appId,IntPtr items,[MarshalAs(UnmanagedType.LPWStr)] string verb,out uint processId);
  [PreserveSig] int ActivateForProtocol([MarshalAs(UnmanagedType.LPWStr)] string appId,IntPtr items,out uint processId);
 }
 [ComImport,Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] class ApplicationActivationManager {}
 public static class Activation {
  public static uint Open(string appId) {
   var manager=(IApplicationActivationManager)new ApplicationActivationManager();
   try { uint pid; int result=manager.ActivateApplication(appId,null,0,out pid);Marshal.ThrowExceptionForHR(result);return pid; }
   finally { Marshal.FinalReleaseComObject(manager); }
  }
 }
}
'@
$activatedProcessId=[RaichiBedrock.Activation]::Open($aumid)
if($activatedProcessId -lt 1){throw 'Windows returned no Minecraft activation process.'}
[Console]::Out.Write((@{method='appx';processId=$activatedProcessId;appId=$aumid;packageVersion=$p.Version.ToString()} | ConvertTo-Json -Compress))
`;
export function activateWindowsBedrock():Promise<{method:'appx';processId:number;appId:string;packageVersion:string}>{
  if(process.platform!=='win32')return Promise.reject(new Error('Minecraft for Windows is available on Windows only.'));
  return new Promise((resolve,reject)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',windowsBedrockActivationScript],{windowsHide:true,timeout:30000,maxBuffer:65536},(error,stdout)=>{
    if(error){reject(new Error('Windows could not open the installed Minecraft app. Open Minecraft from Start once, then try again.'));return;}
    try{const value=JSON.parse(stdout.replace(/^\uFEFF/,''));if(value.method!=='appx'||!Number.isSafeInteger(value.processId)||value.processId<1||typeof value.appId!=='string'||!/^Microsoft\.Minecraft(?:UWP|Windows)_8wekyb3d8bbwe!\S+$/.test(value.appId)||typeof value.packageVersion!=='string')throw new Error();resolve(value);}
    catch{reject(new Error('Windows returned an unreadable Minecraft launch result.'));}
  }));
}
/** Bedrock owns its own data roots; Java .minecraft is never used for this edition. */
export class BedrockService {
  private servers:BedrockServerList={revision:0,rows:[]};
  private serial:Promise<unknown>=Promise.resolve();
  private roots=new Map<string,BedrockRoot>();
  private legacy:any={};
  private legacyPresent=false;
  private statusPending?:Promise<BedrockStatus>;
  private lastInstallation?:{installed:boolean;version?:string;checked:string};
  private linkedFolders:string[]=[];
  private discoveryWarnings:string[]=[];
  constructor(private readonly directory:string,private readonly local:string,private readonly roaming:string,private readonly query=queryWindowsBedrock,private readonly activate=activateWindowsBedrock){}
  private async read(file:string,fallback:any){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(error:any){if(error.code==='ENOENT')return fallback;throw new Error(`Cannot read ${path.basename(file)}. The original file is preserved.`);}}
  async initialize(){
    const links=await this.read(path.join(this.directory,'bedrock-folders-v1.json'),{folders:[]});
    if(Array.isArray(links?.folders))this.linkedFolders=links.folders.filter((value:unknown):value is string=>typeof value==='string'&&path.isAbsolute(value)&&value.length<4096).slice(0,20);
    const old=path.join(this.local,'RaichiLauncher','data');
    this.legacy=await this.read(path.join(old,'bedrock-settings.json'),null);this.legacyPresent=this.legacy!==null;
    this.legacy??={};
    const saved=await this.read(path.join(this.directory,'bedrock-servers-v1.json'),null);
    if(saved){if(!Number.isSafeInteger(saved.revision)||!Array.isArray(saved.rows))throw new Error('Unsupported Bedrock server list.');this.servers={revision:saved.revision,rows:saved.rows.map((r:any)=>this.normalize(r))};}
    else{const legacy=await this.read(path.join(old,'bedrock-servers.json'),[]);if(!Array.isArray(legacy))throw new Error('The previous Bedrock server list is unreadable.');this.servers.rows=legacy.map((r:any)=>this.normalize({id:get(r,'Id'),name:get(r,'Name'),address:get(r,'Address'),port:get(r,'Port')}));await this.persist(this.servers);}
  }
  private normalize(row:any):BedrockServer {
    const id=typeof row.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(row.id)?row.id:randomUUID();
    const name=typeof row.name==='string'&&row.name.trim()?row.name.trim():'Bedrock Server';
    const address=typeof row.address==='string'?row.address.trim():'';
    const port=Number(row.port??19132);
    if(name.length>80||/[\x00-\x1f]/.test(name)||!address||address.length>255||/[\s\x00-\x1f/?#|\\]/.test(address)||!Number.isSafeInteger(port)||port<1||port>65535)throw new Error('Enter a server name, host and port from 1 to 65535.');
    return {id,name,address,port};
  }
  private async persist(state:BedrockServerList){
    await fs.mkdir(this.directory,{recursive:true});const temporary=path.join(this.directory,`bedrock-${randomUUID()}.tmp`);
    try{await fs.writeFile(temporary,JSON.stringify(state,null,2)+'\n',{flag:'wx'});await fs.rename(temporary,path.join(this.directory,'bedrock-servers-v1.json'));}finally{await fs.rm(temporary,{force:true});}
  }
  async discoverRoots():Promise<BedrockRoot[]>{
    const found:BedrockRoot[]=[];this.discoveryWarnings=[];
    const add=async(folder:string,label:string,generation:BedrockRoot['generation'],source:BedrockRoot['source']='detected')=>{try{const stat=await fs.lstat(folder);if(!stat.isDirectory()||stat.isSymbolicLink())return;const resolved=await fs.realpath(folder);const id=createHash('sha256').update(resolved.toLowerCase()).digest('hex').slice(0,24);if(!found.some(r=>r.id===id))found.push({id,label,path:resolved,generation,source});}catch(error:any){if(!['ENOENT','ENOTDIR'].includes(error.code))this.discoveryWarnings.push(`Cannot read ${label}. Check folder access or link another folder.`);}};
    const scanUsers=async(users:string,preview=false,source:BedrockRoot['source']='detected')=>{
      try{const stat=await fs.lstat(users);if(!stat.isDirectory()||stat.isSymbolicLink())return;for(const user of await fs.readdir(users,{withFileTypes:true})){if(user.isDirectory()&&!user.isSymbolicLink())await add(path.join(users,user.name,'games','com.mojang'),(preview?'Preview · ':'')+(user.name.toLowerCase()==='shared'?'Shared packs':`Windows account ${user.name}`),'GDK',source);}}
      catch(error:any){if(!['ENOENT','ENOTDIR'].includes(error.code))this.discoveryWarnings.push('A Bedrock account folder could not be read.');}
    };
    // Microsoft documents the shared GDK root; each signed-in Xbox account has
    // its own sibling data root. Preview keeps its separate product directory.
    await scanUsers(path.join(this.roaming,'Minecraft Bedrock','users'));
    await scanUsers(path.join(this.roaming,'Minecraft Bedrock Preview','users'),true);
    const packages=path.join(this.local,'Packages');
    try{
      for(const pkg of await fs.readdir(packages,{withFileTypes:true})){
        // Microsoft has shipped the Windows edition under more than one Store
        // package family. Discover each known Bedrock family, then only expose
        // an existing com.mojang directory as a content root.
        if(pkg.isDirectory()&&!pkg.isSymbolicLink()&&/^Microsoft\.Minecraft(?:UWP|Windows|WindowsBeta|Preview)_/i.test(pkg.name)){
          const family=/Preview|WindowsBeta/i.test(pkg.name)?'Windows Preview data':'Windows legacy data';
          await add(path.join(packages,pkg.name,'LocalState','games','com.mojang'),family,'UWP');
        }
      }
    }catch(error:any){if(error.code!=='ENOENT')this.discoveryWarnings.push('Legacy Windows package data could not be inspected.');}
    for(const linked of this.linkedFolders){
      try{for(const folder of await this.linkCandidates(linked))await add(folder,'Linked · '+path.basename(path.dirname(path.dirname(folder))), 'CUSTOM','linked');}
      catch{this.discoveryWarnings.push(`Linked folder unavailable: ${linked}`);}
    }
    this.roots=new Map(found.map(r=>[r.id,r]));return found.sort((a,b)=>a.label.localeCompare(b.label));
  }
  /** Accept a com.mojang root or its standard Bedrock/Users/account parents. */
  private async linkCandidates(selected:string):Promise<string[]>{
    if(!path.isAbsolute(selected))throw new Error('Choose an absolute Bedrock data folder.');
    const stat=await fs.lstat(selected);if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('Choose a regular Bedrock folder.');
    const real=await fs.realpath(selected),found:string[]=[];
    const add=async(candidate:string)=>{try{const s=await fs.lstat(candidate);if(!s.isDirectory()||s.isSymbolicLink())return;const resolved=await fs.realpath(candidate);if(resolved!==real&&!within(real,resolved))return;const names=await fs.readdir(resolved);if(path.basename(resolved).toLowerCase()==='com.mojang'||Object.values(folders).flat().some(name=>names.includes(name)))found.push(resolved);}catch{}};
    await add(real);await add(path.join(real,'com.mojang'));await add(path.join(real,'games','com.mojang'));await add(path.join(real,'LocalState','games','com.mojang'));
    for(const users of [real,path.join(real,'users')]){
      try{for(const user of await fs.readdir(users,{withFileTypes:true})){if(user.isDirectory()&&!user.isSymbolicLink())await add(path.join(users,user.name,'games','com.mojang'));}}catch{}
    }
    if(!found.length)throw new Error('No Bedrock data root was found here. Choose Minecraft Bedrock, a Users/account folder, or com.mojang.');return [...new Set(found)];
  }
  async linkFolder(selected:string){
    await this.linkCandidates(selected);const resolved=await fs.realpath(selected);
    if(!this.linkedFolders.some(folder=>folder.toLowerCase()===resolved.toLowerCase())){
      if(this.linkedFolders.length>=20)throw new Error('20 Bedrock folders are already linked.');
      const next=[...this.linkedFolders,resolved];await fs.mkdir(this.directory,{recursive:true});const temporary=path.join(this.directory,`bedrock-folders-${randomUUID()}.tmp`);
      try{await fs.writeFile(temporary,JSON.stringify({folders:next},null,2)+'\n',{flag:'wx'});await fs.rename(temporary,path.join(this.directory,'bedrock-folders-v1.json'));}finally{await fs.rm(temporary,{force:true});}
      this.linkedFolders=next;
    }
    this.statusPending=undefined;
  }
  async rootPath(rootId:string){await this.discoverRoots();const root=this.roots.get(rootId);if(!root)throw new Error('This Bedrock data folder is unavailable. Refresh or link its current location.');return root.path;}
  status(){
    if(this.statusPending)return this.statusPending;
    const run=(async()=>{
      const [roots,result]=await Promise.all([this.discoverRoots(),this.query().then(value=>({value,error:false}),()=>({value:undefined,error:true}))]);
      const checked=new Date().toISOString();
      if(result.value)this.lastInstallation={...result.value,checked};
      // Installation detection is local. A failed check is not an ownership
      // rejection, and must not erase an app detected earlier in this session.
      const installation=result.value??this.lastInstallation;
      const installed=installation?.installed===true;
      const prior=get(this.legacy,'PreferredLaunchTarget');
      return {
        installed,version:installation?.version,roots,checked,queryFailed:result.error,
        installationState:installed?'installed':result.error?'unknown':'not-detected',
        installationChecked:result.error?this.lastInstallation?.checked:checked,
        licenseState:'unverified',
        message:result.error
          ?installed?'Windows could not refresh the installation check. The previously detected game can still be opened; Minecraft checks its own license.':'Windows could not check the installation. This does not mean you do not own Minecraft. Your content folders remain available.'
          :installed?'Minecraft for Windows is installed. Minecraft and Microsoft Store manage sign-in and the game license.':'Minecraft for Windows was not detected. Install or open it through Microsoft Store.',
        previousTarget:prior==='Android'||prior==='Local'?prior:'Windows',savedServers:this.servers.rows.length,legacySettingsPresent:this.legacyPresent,warnings:[...new Set(this.discoveryWarnings)]
      } as BedrockStatus;
    })();
    this.statusPending=run;void run.finally(()=>{this.statusPending=undefined;}).catch(()=>{});return run;
  }
  async requireInstalled(){const state=await this.status();if(!state.installed)throw new Error(state.message);}
  async launch(){await this.requireInstalled();return this.activate();}
  async contentPath(rootId:string,kind:BedrockKind,id?:string){
    if(!Object.hasOwn(folders,kind))throw new Error('Choose a Bedrock content category.');
    return this.containedContentPath(await this.rootPath(rootId),kind,id);
  }
  private async containedContentPath(root:string,kind:BedrockKind,id?:string){
    let container=folders[kind][0],name=id;
    if(id?.includes('/')){const parts=id.split('/');if(parts.length!==2||!folders[kind].includes(parts[0]))throw new Error('Invalid content folder.');[container,name]=parts;}
    if(name!==undefined&&!safeName(name))throw new Error('Invalid content folder.');
    let target=root;for(const part of [container,...(name===undefined?[]:[name])]){target=path.join(target,part);const stat=await fs.lstat(target);if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('Choose a regular content folder.');}
    const real=await fs.realpath(target);if(!within(root,real))throw new Error('This content folder points outside its Bedrock data root.');return real;
  }
  async entries(rootId:string,kind:BedrockKind):Promise<BedrockEntry[]>{
    if(!Object.hasOwn(folders,kind))throw new Error('Choose a Bedrock content category.');
    const root=await this.rootPath(rootId);
    const list:BedrockEntry[]=[];
    for(const container of folders[kind]){
      const folder=path.join(root,container);let contents;
      try{const stat=await fs.lstat(folder);if(!stat.isDirectory()||stat.isSymbolicLink())continue;contents=await fs.readdir(folder,{withFileTypes:true});}catch(error:any){if(error.code==='ENOENT')continue;throw new Error(`Cannot read ${container}. Check this folder's Windows permissions.`);}
      for(const entry of contents.slice(0,2000)){
        if(!entry.isDirectory()||entry.isSymbolicLink()||!safeName(entry.name))continue;
        const target=path.join(folder,entry.name);let stat;try{stat=await fs.lstat(target);if(stat.isSymbolicLink()||!stat.isDirectory())continue;}catch{continue;}
        let name=entry.name,description:string|undefined,version:string|undefined,readable=true;
        try{if(kind==='worlds')name=(await localFile(target,'levelname.txt',4096)).toString('utf8').trim()||name;
          else{const value=await jsonFile(target,'manifest.json');const lang=await language(target);if(typeof value.header?.name==='string')name=lang[value.header.name]||value.header.name;if(typeof value.header?.description==='string')description=(lang[value.header.description]||value.header.description).slice(0,400);if(Array.isArray(value.header?.version))version=value.header.version.slice(0,4).join('.');}}
        catch{readable=false;/* Keep the original folder visible even when metadata is missing. */}
        const id=container===folders[kind][0]?entry.name:`${container}/${entry.name}`;
        list.push({id,name:name.slice(0,160),folder:entry.name,modified:stat.mtime.toISOString(),sourceFolder:container,description,version,readable});
      }
    }
    return list.sort((a,b)=>a.name.localeCompare(b.name));
  }
  async icons(rootId:string,kind:BedrockKind,ids?:string[]):Promise<Record<string,string>>{
    if(!Object.hasOwn(folders,kind))throw new Error('Choose a Bedrock content category.');
    const selected=ids??(await this.entries(rootId,kind)).slice(0,100).map(entry=>entry.id);
    if(!Array.isArray(selected)||selected.length>100||selected.some(id=>typeof id!=='string'))throw new Error('Request up to 100 content thumbnails at a time.');
    const result:Record<string,string>=Object.create(null);let total=0;const root=await this.rootPath(rootId);
    for(const id of selected){const target=await this.containedContentPath(root,kind,id);for(const name of kind==='worlds'?['world_icon.jpeg','world_icon.jpg','world_icon.png','pack_icon.png']:['pack_icon.png']){const image=await imageFile(target,name);if(image){total+=image.length;if(total>16777216)return result;result[id]=image;break;}}}return result;
  }
  async skins(rootId:string):Promise<BedrockSkin[]>{
    const result:BedrockSkin[]=[];let total=0;const root=await this.rootPath(rootId);
    for(const pack of await this.entries(rootId,'skinpacks')){
      const target=await this.containedContentPath(root,'skinpacks',pack.id);let value:any;
      try{value=await jsonFile(target,'skins.json');}catch{continue;}
      if(!Array.isArray(value.skins))continue;const lang=await language(target),prefix=typeof value.localization_name==='string'?value.localization_name:value.serialize_name;
      for(const [index,skin] of value.skins.slice(0,1000).entries()){
        if(result.length>=2000)return result;
        if(!skin||typeof skin.texture!=='string')continue;
        const geometry=typeof skin.geometry==='string'?skin.geometry:'',key=typeof skin.localization_name==='string'?skin.localization_name:path.basename(skin.texture);
        const name=lang[`skin.${prefix}.${key}`]||lang[`skin.${value.serialize_name}.${key}`]||key;
        let preview=await imageFile(target,skin.texture);if(preview){total+=preview.length;if(total>33554432)preview=undefined;}
        result.push({id:`${pack.id}:${index}`,name:name.slice(0,160),packId:pack.id,packName:pack.name,texture:skin.texture.slice(0,512),geometry,model:geometry==='geometry.humanoid.customSlim'?'slim':geometry==='geometry.humanoid.custom'?'classic':'custom',preview,issue:preview?undefined:'Texture unavailable, unreadable, oversized or outside this skin pack.'});
      }
    }
    // Locally imported classic skins can be loose textures instead of skin packs.
    const custom=path.join(root,'custom_skins');
    try{const stat=await fs.lstat(custom);if(stat.isDirectory()&&!stat.isSymbolicLink())for(const file of (await fs.readdir(custom,{withFileTypes:true})).slice(0,1000)){if(!file.isFile()||file.isSymbolicLink()||!safeName(file.name)||!file.name.toLowerCase().endsWith('.png'))continue;const preview=await imageFile(custom,file.name);if(preview&&total+preview.length<=33554432){total+=preview.length;result.push({id:`custom:${file.name}`,name:file.name.replace(/\.png$/i,''),packId:'',packName:'Imported classic skins',texture:file.name,geometry:'',model:'custom',preview});}}}catch{}
    return result;
  }
  listServers(){return structuredClone(this.servers);}
  changeServer(input:BedrockServerMutation):Promise<BedrockServerList>{
    const operation=this.serial.then(async()=>{
      if(input?.revision!==this.servers.revision)throw new Error('The server list changed. Refresh before saving.');
      const next=structuredClone(this.servers);
      if(input.action==='add')next.rows.unshift(this.normalize({...input,id:randomUUID()}));
      else if(input.action==='edit'){const index=next.rows.findIndex(r=>r.id===input.id);if(index<0)throw new Error('Server not found.');next.rows[index]=this.normalize(input);}
      else if(input.action==='remove'){const index=next.rows.findIndex(r=>r.id===input.id);if(index<0)throw new Error('Server not found.');next.rows.splice(index,1);}
      else throw new Error('Choose a server action.');
      next.revision++;await this.persist(next);this.servers=next;return this.listServers();
    });this.serial=operation.catch(()=>{});return operation;
  }
  serverLink(id:string,revision:number,action:'join'|'add'){
    if(revision!==this.servers.revision)throw new Error('The server list changed. Refresh before opening a server.');
    const row=this.servers.rows.find(r=>r.id===id);if(!row)throw new Error('Server not found.');
    if(action==='join')return `minecraft://connect?serverUrl=${encodeURIComponent(row.address)}&serverPort=${row.port}`;
    if(action==='add')return `minecraft://?addExternalServer=${encodeURIComponent(row.name)}|${encodeURIComponent(`${row.address}:${row.port}`)}`;
    throw new Error('Choose Join or Add to game.');
  }
}
