import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {zipEntries,zipRead,type ZipEntry} from './game/zip';

interface PackInfo {name:string;version:string;minimumEngine?:string;modules:string[]}
export interface BedrockImportReview {filename:string;kind:'world'|'pack'|'addon';packs:PackInfo[]}
const blocked=/\.(?:dll|exe|com|msi|sys|scr|bat|cmd|ps1|vbs|lnk|so|dylib)$/i;
const version=(value:unknown)=>Array.isArray(value)&&value.length===3&&value.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=99999)?value.join('.'):
  typeof value==='string'&&value.length<=80&&/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value)?value:undefined;
function checkedEntries(entries:ZipEntry[]){
  const seen=new Set<string>();let expanded=0;
  for(const entry of entries){
    const name=entry.name.replace(/\/$/,'');const parts=name.split('/');const key=name.toLowerCase();
    if(!name||parts.some(part=>!part||part==='.'||part==='..'||/[\\:\x00-\x1f]/.test(part)||/[. ]$/.test(part))||seen.has(key))throw Error('This archive contains an unsafe or duplicate file path.');
    if((entry.attributes>>>16&0xf000)===0xa000||entry.flags&1||blocked.test(name))throw Error('Bedrock packs cannot contain native executables, links or encrypted entries.');
    expanded+=entry.size;if(expanded>1_500_000_000)throw Error('The expanded Bedrock archive is too large to review.');seen.add(key);
  }
  return entries;
}
async function manifest(file:string,entry:ZipEntry):Promise<PackInfo>{
  const data=JSON.parse((await zipRead(file,entry,1_000_000)).toString('utf8').replace(/^\uFEFF/,''));
  const header=data?.header;
  if(!header||typeof header.name!=='string'||!header.name.trim()||typeof header.uuid!=='string'||!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(header.uuid)||!version(header.version)||!Array.isArray(data.modules)||!data.modules.length)throw Error('This pack does not have valid Bedrock manifest metadata.');
  const modules=[...new Set<string>(data.modules.map((row:any)=>row?.type))];
  if(modules.some(type=>typeof type!=='string'||!/^[-\w]{1,50}$/.test(type)))throw Error('This pack has an unreadable module type.');
  return {name:header.name.replace(/[\x00-\x1f]/g,' ').slice(0,100),version:version(header.version)!,minimumEngine:version(header.min_engine_version),modules};
}
async function readPack(file:string):Promise<PackInfo[]> {
  const entries=checkedEntries(await zipEntries(file));
  const manifests=entries.filter(entry=>entry.name.endsWith('manifest.json')&&/(^|\/)manifest\.json$/.test(entry.name));
  if(!manifests.length||manifests.length>40)throw Error('No valid Bedrock manifest was found in this pack.');
  return Promise.all(manifests.map(entry=>manifest(file,entry)));
}
/** Inspect only pack metadata. Official Minecraft performs the actual import. */
export async function reviewBedrockImport(file:string):Promise<BedrockImportReview>{
  const stat=await fs.lstat(file);
  if(!stat.isFile()||stat.isSymbolicLink()||!path.isAbsolute(file))throw Error('Choose an ordinary local Bedrock archive.');
  const ext=path.extname(file).toLowerCase();if(!['.mcpack','.mcaddon','.mcworld'].includes(ext))throw Error('Choose a Bedrock world or add-on file.');
  if(ext==='.mcpack')return {filename:path.basename(file),kind:'pack',packs:await readPack(file)};
  const entries=checkedEntries(await zipEntries(file));
  if(ext==='.mcworld'){
    if(!entries.some(entry=>/(^|\/)level\.dat$/i.test(entry.name)))throw Error('No Minecraft Bedrock world metadata was found.');
    return {filename:path.basename(file),kind:'world',packs:[]};
  }
  const manifests=entries.filter(entry=>/(^|\/)manifest\.json$/.test(entry.name));
  const nested=entries.filter(entry=>/\.mcpack$/i.test(entry.name));
  if(nested.length>20||nested.reduce((sum,entry)=>sum+entry.size,0)>256_000_000||manifests.length>40)throw Error('This add-on contains too many or overly large embedded packs.');
  const packs=await Promise.all(manifests.map(entry=>manifest(file,entry)));
  if(nested.length){
    const folder=await fs.mkdtemp(path.join(os.tmpdir(),'raichi-pack-review-'));
    try{
      for(let i=0;i<nested.length;i++){
        const child=path.join(folder,`${i}.mcpack`);
        try{await fs.writeFile(child,await zipRead(file,nested[i],128_000_000),{flag:'wx'});packs.push(...await readPack(child));}
        finally{await fs.unlink(child).catch(error=>{if(error.code!=='ENOENT')throw error;});}
      }
    }finally{await fs.rmdir(folder);}
  }
  if(!packs.length||packs.length>40)throw Error('No supported Bedrock packs were found in this add-on.');
  return {filename:path.basename(file),kind:'addon',packs};
}
