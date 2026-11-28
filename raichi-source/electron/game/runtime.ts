import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {GameFiles,below,relativePath,safeDirectory} from './files';
import {parallel} from './installer';
import {probeJava} from './java';
import type {GameMetadata} from './metadata';
import type {JavaRuntime} from '../../src/shared/contracts';

const RUNTIME_CATALOG='https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const COMPONENTS:Record<number,string>={8:'jre-legacy',16:'java-runtime-alpha',17:'java-runtime-gamma',21:'java-runtime-delta',25:'java-runtime-epsilon'};
interface Artifact {url:string;sha1:string;size:number}
interface RuntimeTarget {manifest:Artifact;version:{name:string;released:string}}
interface RuntimeFile {type:string;downloads?:{raw?:Artifact};target?:string}

/** Official runtimes live in Raichi's own cache. Never alters system Java or Minecraft options. */
export class RuntimeService {
  constructor(readonly files:GameFiles){}
  async prepare(metadata:GameMetadata,major:number,signal:AbortSignal,progress:(stage:string,done:number,total:number)=>void,bytes:(n:number)=>void):Promise<JavaRuntime>{
    if(process.platform!=='win32'||process.arch!=='x64')throw new Error(`Choose a 64-bit Java ${major} runtime in Profile settings.`);
    const component=metadata.javaVersion?.component??COMPONENTS[major];
    if(!component||!/^[-a-z0-9]{1,80}$/.test(component))throw new Error(`Java ${major} requires a runtime selected in Profile settings.`);
    const pointer=below(this.files.root,`runtime-cache/${component}.json`);let selected:RuntimeTarget|undefined;
    try {const cached=JSON.parse(await fs.readFile(pointer,'utf8'));if(cached.component===component&&cached.major===major)selected=cached.target;}catch{}
    if(!selected){
      progress(`Finding official Java ${major}`,0,0);
      const catalog=await this.files.json(RUNTIME_CATALOG,signal);
      const candidates=catalog?.['windows-x64']?.[component];
      if(!Array.isArray(candidates)||candidates.length>100)throw new Error(`Official Java ${major} is unavailable. Choose a matching runtime in Profile settings.`);
      selected=candidates.find((candidate:RuntimeTarget)=>candidate?.manifest?.sha1&&candidate?.version?.name);
    }
    if(!selected||!/^[a-f\d]{40}$/i.test(selected.manifest?.sha1)||!Number.isSafeInteger(selected.manifest.size)||selected.manifest.size<1||selected.manifest.size>8_000_000)throw new Error('Official runtime identity is invalid.');
    const identity=selected.manifest.sha1.toLowerCase();
    const prefix=`runtimes/${component}/${identity}`;
    const manifest=await this.files.checkedJSON(`runtime-manifests/${identity}.json`,selected.manifest.url,identity,selected.manifest.size,signal);
    if(!manifest?.files||typeof manifest.files!=='object'||Array.isArray(manifest.files))throw new Error('Official runtime file manifest is invalid.');
    const entries=Object.entries(manifest.files) as [string,RuntimeFile][];
    if(entries.length>5000)throw new Error('Official runtime contains too many files.');
    let totalBytes=0;const downloads:{name:string;file:Artifact}[]=[];
    for(const [name,row] of entries){
      relativePath(name);
      if(row.type==='directory')continue;
      // Windows official manifests use ordinary files. Do not follow links from a remote manifest.
      if(row.type!=='file'||!row.downloads?.raw)throw new Error('This Java runtime needs manual installation because its manifest includes unsupported file types.');
      const file=row.downloads.raw;if(!Number.isSafeInteger(file.size)||file.size<0||file.size>512_000_000||!/^[a-f\d]{40}$/i.test(file.sha1))throw new Error('Official runtime file identity is invalid.');
      totalBytes+=file.size;if(totalBytes>1_000_000_000)throw new Error('Official runtime exceeds the download limit.');downloads.push({name,file});
    }
    if(!downloads.some(row=>row.name==='bin/java.exe'))throw new Error('Official runtime is missing java.exe.');
    let done=0;progress(`Preparing official Java ${major}`,0,downloads.length);
    await parallel(downloads,6,signal,async({name,file})=>{await this.files.ensure(`${prefix}/${name}`,file.url,file.sha1,file.size,signal,bytes);progress(`Preparing official Java ${major}`,++done,downloads.length);});
    signal.throwIfAborted();const runtime=await probeJava(below(this.files.root,`${prefix}/bin/java.exe`));
    if(runtime.major!==major)throw new Error('The official runtime does not match this Minecraft version.');
    await safeDirectory(path.dirname(pointer));const temporary=pointer+'.'+randomUUID()+'.tmp';
    try{await fs.writeFile(temporary,JSON.stringify({component,major,target:selected}),{flag:'wx'});signal.throwIfAborted();await fs.rename(temporary,pointer);}finally{await fs.rm(temporary,{force:true});}
    return runtime;
  }
}
