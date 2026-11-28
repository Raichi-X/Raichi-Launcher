import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {CatalogService} from '../catalog';
import type {Profile,LaunchSettings} from '../../src/shared/contracts';
import {GameFiles,below,officialURL,relativePath,safeDirectory,validFile} from './files';
import {validateMetadata,mergeLibraries,inheritLibraryDownloads,mavenPath,environment,usesOriginalClient,type Artifact,type GameMetadata} from './metadata';
import {zipEntries,zipRead,zipReplaceEntries} from './zip';
import {publishedLoaderArtifact,publishedLoaderPrefix,publishedLoaderMatches,installedNeoForgeVersion,neoForgeMetadata} from './loader-versions';
import {withCustomComponents} from '../custom-components';
export interface Resolved {vanilla:GameMetadata;loader?:GameMetadata;loaderVersion:string;compatibilityNotes?:string[]}
export interface Prepared {classpath:string[];assets:string;natives:string;libraries:string;game:string;client?:string;logging?:{argument:string;path:string}}
export function compareBuildVersions(left:string,right:string){
  const parts=(value:string)=>(value.toLowerCase().match(/\d+|[a-z]+/g)??[]);
  const a=parts(left),b=parts(right);
  for(let i=0;i<Math.max(a.length,b.length);i++){
    if(a[i]===undefined)return b[i]!==undefined&&/^\D/.test(b[i])?1:-1;
    if(b[i]===undefined)return /^\D/.test(a[i])?-1:1;
    const an=/^\d+$/.test(a[i]),bn=/^\d+$/.test(b[i]);
    if(an&&bn){const x=a[i].replace(/^0+(?=\d)/,''),y=b[i].replace(/^0+(?=\d)/,'');if(x.length!==y.length)return x.length-y.length;if(x!==y)return x<y?-1:1;}
    else if(an!==bn)return an?1:-1;
    else if(a[i]!==b[i])return a[i]<b[i]?-1:1;
  }
  return 0;
}
export function selectBootstrapLoader(rows:any[]){
  const candidates=rows.filter(row=>typeof row?.loader?.version==='string'&&/^[\w.+-]{1,80}$/.test(row.loader.version));
  const declared=candidates.filter(row=>row.loader.stable===true),stable=declared.length?declared:candidates.filter(row=>row.loader.stable!==false&&!/(?:^|[-.])(?:alpha|beta|rc|snapshot)(?:[-.]|$)/i.test(row.loader.version));
  return [...(stable.length?stable:candidates)].sort((a,b)=>compareBuildVersions(a.loader.version,b.loader.version)).at(-1)?.loader.version;
}
export function legacyForgeJava8Compatibility(profile:Pick<Profile,'version'|'loader'>,resolved:Resolved):Resolved{
  if(profile.loader!=='forge'||profile.version!=='1.6.4'||resolved.loader?.mainClass!=='net.minecraft.launchwrapper.Launch')return resolved;
  const outdated=resolved.loader.libraries.some(row=>row.name.startsWith('net.minecraft:launchwrapper:')&&compareBuildVersions(row.name.split(':')[2],'1.12')<0);if(!outdated)return resolved;
  // Java8u20 changed Collections.sort, invalidating the iterator held by old
  // FML's sorting tweaker. Forge's MIT-licensed compatibility plugin replaces
  // that sorter while retaining the original LaunchWrapper and JUL logging API.
  // Use the documented coremod property rather than changing the user's mods.
  const fix={name:'net.minecraftforge:legacyjavafixer:2.0.1',downloads:{artifact:{path:'net/minecraftforge/legacyjavafixer/2.0.1/legacyjavafixer-2.0.1.jar',url:'https://maven.minecraftforge.net/net/minecraftforge/legacyjavafixer/2.0.1/legacyjavafixer-2.0.1.jar',sha1:'f4950fef67462a42e02e5a94d0750050be08b424',size:6630}}};
  return {...resolved,loader:{...resolved.loader,libraries:[...resolved.loader.libraries,fix],arguments:{...resolved.loader.arguments,jvm:[...(resolved.loader.arguments?.jvm??[]),'-Dfml.coreMods.load=net.minecraftforge.legacyjavafixer.LoadingPlugin']}},compatibilityNotes:[...(resolved.compatibilityNotes??[]),'Forge 1.6.4 loads checksum-verified Forge LegacyJavaFixer 2.0.1 for Java 8 compatibility; its original LaunchWrapper, installer, profile and mods folder are preserved.']};
}
function replaceClassUtf8(input:Buffer,from:string,to:string){
  if(input.length<10||input.readUInt32BE(0)!==0xcafebabe)throw new Error('The official loader tool contains an invalid class file.');
  const count=input.readUInt16BE(8),parts:Buffer[]=[input.subarray(0,10)];let at=10,changed=false;
  for(let index=1;index<count;index++){
    if(at>=input.length)throw new Error('The official loader tool class file is truncated.');
    const start=at,tag=input[at++];let length=0;
    if(tag===1){if(at+2>input.length)throw new Error('The official loader tool class file is truncated.');length=input.readUInt16BE(at);at+=2;if(at+length>input.length)throw new Error('The official loader tool class file is truncated.');const value=input.subarray(at,at+length).toString('utf8');at+=length;if(value===from){const replacement=Buffer.from(to,'utf8');if(replacement.length>65535)throw new Error('The local metadata path is too long.');const header=Buffer.alloc(3);header[0]=1;header.writeUInt16BE(replacement.length,1);parts.push(header,replacement);changed=true;}else parts.push(input.subarray(start,at));continue;}
    if([3,4,9,10,11,12,17,18].includes(tag))length=4;
    else if([5,6].includes(tag))length=8;
    else if([7,8,16,19,20].includes(tag))length=2;
    else if(tag===15)length=3;
    else throw new Error('The official loader tool uses an unsupported class file entry.');
    if(at+length>input.length)throw new Error('The official loader tool class file is truncated.');at+=length;parts.push(input.subarray(start,at));if(tag===5||tag===6)index++;
  }
  parts.push(input.subarray(at));if(!changed)throw new Error('The official Forge mapping tool does not contain its expected Mojang manifest URL.');return Buffer.concat(parts);
}
export class GameInstaller {
  private publishedCache=new Map<string,{at:number;versions:string[]}>();
  constructor(readonly files:GameFiles,readonly catalog:CatalogService){}
  private async publishedVersions(loader:'forge'|'neoforge',minecraftVersion:string,signal:AbortSignal){
    const artifact=publishedLoaderArtifact(loader,minecraftVersion),key=`${loader}:${artifact}`;
    const cached=this.publishedCache.get(key);let versions=cached&&Date.now()-cached.at<15*60_000?cached.versions:undefined;
    if(!versions){
      const url=loader==='forge'
        ?'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml'
        :`https://maven.neoforged.net/releases/net/neoforged/${artifact}/maven-metadata.xml`;
      const xml=await this.files.text(url,12_000_000,signal);
      if(!xml.includes('<metadata')||!xml.includes('</metadata>'))throw new Error(`Unexpected ${loader} release catalog.`);
      versions=[...xml.matchAll(/<version>\s*([^<\s]{1,120})\s*<\/version>/g)].map(row=>row[1]);
      if(!versions.length)throw new Error(`The official ${loader} release catalog contained no version entries.`);
      this.publishedCache.set(key,{at:Date.now(),versions});
    }
    return versions;
  }
  private loaderPrefix(loader:'forge'|'neoforge',minecraftVersion:string){
    return publishedLoaderPrefix(loader,minecraftVersion)??'';
  }
  private async selectPublishedVersion(loader:'forge'|'neoforge',minecraftVersion:string,preferred:string,signal:AbortSignal){
    const prefix=this.loaderPrefix(loader,minecraftVersion),all=await this.publishedVersions(loader,minecraftVersion,signal);
    const matching=all.filter(version=>publishedLoaderMatches(loader,minecraftVersion,version));
    if(preferred){
      const exact=loader==='forge'||loader==='neoforge'&&minecraftVersion==='1.20.1'&&!preferred.startsWith(prefix)?`${minecraftVersion}-${preferred}`:preferred;
      const found=matching.find(version=>version===exact);
      if(found)return found;
      throw new Error(`The selected ${loader} version ${preferred} is not published for Minecraft ${minecraftVersion}.`);
    }
    const stable=matching.filter(version=>!/(?:^|[-.])(?:alpha|beta|rc|snapshot)(?:[-.]|$)/i.test(version));
    return [...(stable.length?stable:matching)].sort(compareBuildVersions).at(-1);
  }
  async publishedBuild(loader:'forge'|'neoforge',minecraftVersion:string,signal:AbortSignal):Promise<boolean>{
    return (await this.publishedVersions(loader,minecraftVersion,signal)).some(version=>publishedLoaderMatches(loader,minecraftVersion,version));
  }
  async resolveVanilla(version:string,signal:AbortSignal){
    const entry=await this.catalog.entry(version);if(!entry.sha1||!/^[a-f\d]{40}$/i.test(entry.sha1))throw new Error('Official Minecraft metadata is missing its verification hash.');
    const data=await this.files.checkedJSON(`versions/${version}/${version}.json`,entry.url,entry.sha1,undefined,signal);
    return validateMetadata(data,version);
  }
  async installPublishedLoader(profile:Profile,settings:LaunchSettings,javaPath:string,vanilla:GameMetadata,signal:AbortSignal,onStage:(stage:string)=>void,bytes:(n:number)=>void){
    if(profile.loader!=='forge'&&profile.loader!=='neoforge')throw new Error('Only official Forge and NeoForge installer packages use this installation path.');
    const loader=profile.loader,preferred=settings.loaderVersion;
    const selected=await this.selectPublishedVersion(loader,profile.version,preferred,signal);
    if(!selected)throw new Error(`No official ${loader} release is published for Minecraft ${profile.version}.`);
    // Resolve the original game only from its verified official version metadata.
    const clientRelative=`versions/${profile.version}/${profile.version}.jar`,client=vanilla.downloads.client;
    onStage(`Preparing Minecraft ${profile.version}`);
    await this.files.ensure(clientRelative,client.url,client.sha1,client.size,signal,bytes);
    await this.ensureLauncherProfile(profile);
    const coordinate=selected,artifact=publishedLoaderArtifact(loader,profile.version),artifactName=`${artifact}-${coordinate}-installer.jar`;
    const url=loader==='forge'
      ?`https://maven.minecraftforge.net/net/minecraftforge/forge/${encodeURIComponent(coordinate)}/${artifactName}`
      :`https://maven.neoforged.net/releases/net/neoforged/${artifact}/${encodeURIComponent(coordinate)}/${artifactName}`;
    const checksum=(await this.files.text(`${url}.sha1`,1024,signal)).trim().split(/\s+/)[0].toLowerCase();
    if(!/^[a-f\d]{40}$/.test(checksum))throw new Error(`The official ${loader} installer did not provide a valid SHA-1 checksum.`);
    const installer=await this.files.ensure(`installers/${loader}/${coordinate}/${artifactName}`,url,checksum,undefined,signal,bytes);
    const loaderVersion=loader==='forge'?selected.slice(this.loaderPrefix(loader,profile.version).length):selected;
    if(loader==='forge'&&await this.installLaunchWrapperProfile(installer,profile,vanilla,loaderVersion,signal,onStage))return loaderVersion;
    await this.stageInstallerLibraries(installer,signal,onStage,bytes);
    onStage(`Installing official ${loader} ${loaderVersion} for Minecraft ${profile.version}`);
    const preparedInstaller=await this.prepareMojmapsInstaller(installer,profile.version,vanilla,signal,bytes);
    let result:{code:number;tail:string};
    try{result=await this.runLoaderInstaller(javaPath,preparedInstaller.path,this.files.root,signal,onStage);}
    finally{await preparedInstaller.cleanup();}
    if(result.code!==0)throw new Error(`${loader} installer failed for Minecraft ${profile.version} (exit ${result.code}). ${result.tail}`.trim());
    const resolved=await this.resolve(profile,{...settings,loaderVersion},signal,vanilla);
    return resolved.loaderVersion;
  }
  private async installLaunchWrapperProfile(installer:string,profile:Profile,vanilla:GameMetadata,loaderVersion:string,signal:AbortSignal,onStage:(stage:string)=>void){
    const entries=await zipEntries(installer),installEntry=entries.find(row=>row.name==='install_profile.json');if(!installEntry)return false;
    const install=JSON.parse((await zipRead(installer,installEntry,16_000_000)).toString('utf8'));
    const versionEntry=entries.find(row=>row.name==='version.json');
    const version=versionEntry?JSON.parse((await zipRead(installer,versionEntry,16_000_000)).toString('utf8')):install.versionInfo;
    if(version?.mainClass!=='net.minecraft.launchwrapper.Launch')return false;
    if(!Array.isArray(install.processors)&&install.processors!==undefined)throw new Error('The official Forge processor list is invalid.');
    if((install.processors??[]).some((processor:any)=>!Array.isArray(processor.sides)||!processor.sides.length||processor.sides.includes('client')))return false;
    const declared=install.minecraft??install.install?.minecraft;
    if(declared!==profile.version||version.inheritsFrom&&version.inheritsFrom!==profile.version)throw new Error('The official legacy Forge installer targets a different Minecraft version.');
    const coordinate=install.path??install.install?.path;if(typeof coordinate!=='string')throw new Error('The official legacy Forge installer has no runtime coordinate.');
    const relative=mavenPath(coordinate),filename=install.install?.filePath??`maven/${relative}`;
    if(typeof filename!=='string')throw new Error('The official legacy Forge installer has no embedded runtime file.');relativePath(filename);
    const embedded=entries.find(row=>row.name===filename);if(!embedded||((embedded.attributes>>>16)&0xf000)===0xa000)throw new Error('The official legacy Forge runtime is missing or is a symbolic link.');
    const data=await zipRead(installer,embedded,64_000_000),sha1=createHash('sha1').update(data).digest('hex');
    const id=`${profile.version}-forge-${loaderVersion}`,normalized={...version,id,inheritsFrom:profile.version,raichiOriginalProfileId:version.id};
    if(!Array.isArray(version.libraries))throw new Error('The official legacy Forge profile has no library list.');
    let found=false;
    normalized.libraries=inheritLibraryDownloads(vanilla.libraries,version.libraries).map((lib:any)=>{
      if(lib.name!==coordinate)return lib;found=true;
      const artifact=lib.downloads?.artifact;
      if(artifact&&(artifact.path!==relative||artifact.sha1?.toLowerCase()!==sha1||artifact.size!==undefined&&artifact.size!==data.length))throw new Error('The embedded Forge runtime does not match its official profile identity.');
      return {...lib,downloads:{...lib.downloads,artifact:{path:relative,url:'',sha1,size:data.length}}};
    });
    if(!found)throw new Error('The official legacy Forge profile does not reference its embedded runtime.');
    validateMetadata(normalized,id,true);signal.throwIfAborted();
    // The checksum-verified installer is the trust anchor for its original nested
    // runtime. Processor-free LaunchWrapper installers only copy this runtime and
    // write the profile; no old GUI/HTTP downloader or patched game JAR is needed.
    const library=below(this.files.root,`libraries/${relative}`),metadata=below(this.files.root,`versions/${id}/${id}.json`);
    await safeDirectory(path.dirname(library));await safeDirectory(path.dirname(metadata));
    if(!await validFile(library,sha1,data.length,signal)){
      const temporary=library+'.'+randomUUID()+'.part';
      try{await fs.writeFile(temporary,data,{flag:'wx'});signal.throwIfAborted();await fs.rename(temporary,library);}finally{await fs.rm(temporary,{force:true});}
    }
    const temporary=metadata+'.'+randomUUID()+'.tmp';
    try{await fs.writeFile(temporary,JSON.stringify(normalized),{flag:'wx'});signal.throwIfAborted();await fs.rename(temporary,metadata);}finally{await fs.rm(temporary,{force:true});}
    onStage(`Installed official Forge ${loaderVersion} LaunchWrapper profile`);return true;
  }
  private async stageInstallerLibraries(installer:string,signal:AbortSignal,onStage:(stage:string)=>void,bytes:(n:number)=>void){
    const entries=await zipEntries(installer),profiles:any[]=[];
    for(const name of ['install_profile.json','version.json']){
      const entry=entries.find(row=>row.name===name);if(!entry)continue;
      try{profiles.push(JSON.parse((await zipRead(installer,entry,16_000_000)).toString('utf8')));}
      catch(error){throw new Error(`The official loader ${name} could not be read: ${error instanceof Error?error.message:String(error)}`);}
    }
    if(!profiles.length)throw new Error('The official loader installer is missing its install profile.');
    const files=new Map<string,{url:string;sha1:string;size?:number}>();
    for(const profile of profiles){
      if(!Array.isArray(profile?.libraries)||profile.libraries.length>5000)continue;
      for(const library of profile.libraries){
        const artifact=library?.downloads?.artifact as Artifact|undefined;
        // Forge/NeoForge put generated patched client artifacts in version.json
        // with an empty URL. The installer itself creates those files locally.
        if(!artifact||artifact.url==='')continue;
        if(typeof artifact.path!=='string'||typeof artifact.url!=='string'||typeof artifact.sha1!=='string'||!/^[a-f\d]{40}$/i.test(artifact.sha1))throw new Error('The official loader installer contains a dependency without a verifiable file identity.');
        const relative=`libraries/${relativePath(artifact.path)}`,url=officialURL(artifact.url),sha1=artifact.sha1.toLowerCase();
        if(artifact.size!==undefined&&(!Number.isSafeInteger(artifact.size)||artifact.size<0||artifact.size>512_000_000))throw new Error('The official loader installer contains an invalid dependency size.');
        const previous=files.get(relative);if(previous&&(previous.sha1!==sha1||previous.url!==url))throw new Error('The official loader installer contains conflicting dependency records.');
        files.set(relative,{url,sha1,size:artifact.size});
      }
    }
    const tasks=[...files.entries()];if(!tasks.length)throw new Error('The official loader installer did not list any verified dependencies.');
    let complete=0;onStage(`Preparing ${tasks.length} verified loader dependencies`);
    await parallel(tasks,6,signal,async([relative,artifact])=>{
      await this.files.ensure(relative,artifact.url,artifact.sha1,artifact.size,signal,bytes);
      onStage(`Verified loader dependencies ${++complete}/${tasks.length}`);
    });
  }
  private async prepareMojmapsInstaller(installer:string,minecraftVersion:string,vanilla:GameMetadata,signal:AbortSignal,bytes:(n:number)=>void){
    const entries=await zipEntries(installer),entry=entries.find(row=>row.name==='install_profile.json');if(!entry)throw new Error('The official loader installer is missing its install profile.');
    const profile=JSON.parse((await zipRead(installer,entry,16_000_000)).toString('utf8'));
    if(!Array.isArray(profile.processors)||profile.processors.length>1000)return {path:installer,cleanup:async()=>{}};
    const processorIndexes:number[]=[];
    for(let i=0;i<profile.processors.length;i++){
      const processor=profile.processors[i],args=processor?.args;
      if(!Array.isArray(args)||args.length>200)continue;
      for(let j=0;j<args.length-1;j++)if(args[j]==='--task'&&args[j+1]==='DOWNLOAD_MOJMAPS'){
        const sides=Array.isArray(processor.sides)?processor.sides:[];if(!sides.length||sides.includes('client'))processorIndexes.push(i);break;
      }
    }
    if(!processorIndexes.length)return {path:installer,cleanup:async()=>{}};
    if(processorIndexes.length!==1)throw new Error('The official loader installer has an unexpected number of client mapping download steps.');
    const mapping=vanilla.downloads.client_mappings,coordinate=profile.data?.MOJMAPS?.client;
    if(!mapping||typeof coordinate!=='string'||coordinate.length>300)throw new Error(`The official ${minecraftVersion} metadata does not provide the verified client mappings this loader requires.`);
    const match=/^\[([^\]]+)\]$/.exec(coordinate);if(!match)throw new Error('The official loader installer has an invalid client mappings coordinate.');
    const relative=mavenPath(match[1]),parts=match[1].split(':');
    const mappedVersion=parts[2],suffix=mappedVersion.startsWith(minecraftVersion+'-')?mappedVersion.slice(minecraftVersion.length+1):'';
    // Older installers include the exact MCP timestamp in the Maven version;
    // newer ones use only the game version. Both still consume the same verified
    // Mojang client mappings for this selected game, never a different release.
    if(parts.length!==4||parts[0]!=='net.minecraft'||parts[1]!=='client'||!/^mappings@(?:txt|tsrg)$/.test(parts[3])||mappedVersion!==minecraftVersion&&!/^\d{8}\.\d{6}$/.test(suffix))throw new Error('The loader mapping coordinate does not match the selected Minecraft version.');
    const textRelative=mavenPath(`net.minecraft:client:${mappedVersion}:mappings@txt`);
    const mappingFile=await this.files.ensure(`libraries/${textRelative}`,mapping.url,mapping.sha1,mapping.size,signal,bytes),processor=profile.processors[processorIndexes[0]],args=processor.args as string[];
    const forgeConversion=args.includes('--sanitize')||relative.endsWith('.tsrg'),scratch=path.join(path.dirname(installer),`.raichi-mojmaps-${randomUUID()}`),created:string[]=[];
    try{
      if(forgeConversion){
        const oldCoordinate=processor.jar;if(typeof oldCoordinate!=='string')throw new Error('The Forge installer mapping tool is missing its Maven coordinate.');
        const toolRelative=mavenPath(oldCoordinate),toolFile=below(this.files.root,`libraries/${toolRelative}`),toolEntries=await zipEntries(toolFile),className='net/minecraftforge/installertools/DownloadMojmaps.class',toolClass=toolEntries.find(row=>row.name===className);
        if(!toolClass)throw new Error('The Forge installer does not contain the expected mappings converter.');
        await fs.mkdir(scratch,{recursive:true});created.push(scratch);
        const manifestPath=path.join(scratch,'version_manifest.json'),versionPath=path.join(scratch,'version.json'),manifestUrl=pathToFileURL(manifestPath).href,versionUrl=pathToFileURL(versionPath).href,mappingUrl=pathToFileURL(mappingFile).href;
        await fs.writeFile(manifestPath,JSON.stringify({versions:[{id:minecraftVersion,url:versionUrl}]}),{flag:'wx'});
        await fs.writeFile(versionPath,JSON.stringify({downloads:{client_mappings:{url:mappingUrl}}}),{flag:'wx'});
        const patchedClass=replaceClassUtf8(await zipRead(toolFile,toolClass,2_000_000),'https://launchermeta.mojang.com/mc/game/version_manifest.json',manifestUrl);
        const patchedTool=await zipReplaceEntries(toolFile,new Map([[className,patchedClass]]),true);created.push(patchedTool);
        const classifier=`raichi-${randomUUID()}`,newCoordinate=`${oldCoordinate}:${classifier}`,newRelative=mavenPath(newCoordinate),newTool=below(this.files.root,`libraries/${newRelative}`);await safeDirectory(path.dirname(newTool));await fs.rename(patchedTool,newTool);created[created.length-1]=newTool;
        processor.jar=newCoordinate;if(Array.isArray(processor.classpath))processor.classpath=processor.classpath.map((item:string)=>item===oldCoordinate?newCoordinate:item);
      }else{
        // NeoForge's step copies Mojang's verified text mapping directly. Skip only
        // that network fetch; its local input is already checksum-verified above.
        profile.processors=profile.processors.filter((_row:any,index:number)=>index!==processorIndexes[0]);
      }
      const patchedInstaller=await zipReplaceEntries(installer,new Map([['install_profile.json',Buffer.from(JSON.stringify(profile))]]),true);created.push(patchedInstaller);
      return {path:patchedInstaller,cleanup:async()=>{for(const item of created.reverse())await fs.rm(item,{recursive:true,force:true});}};
    }catch(error){for(const item of created.reverse())await fs.rm(item,{recursive:true,force:true});throw error;}
  }
  private async ensureLauncherProfile(profile:Profile){
    const file=below(this.files.root,'launcher_profiles.json');let data:any;
    try{
      const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('The launcher profile cache is not a regular file.');
      data=JSON.parse(await fs.readFile(file,'utf8'));
    }catch(error:any){if(error?.code!=='ENOENT')throw error;data={profiles:{},settings:{},version:3};}
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('The cached launcher profiles file is invalid.');
    if(!data.profiles||typeof data.profiles!=='object'||Array.isArray(data.profiles))data.profiles={};
    const now=new Date().toISOString();
    data.profiles[`raichi-${profile.version}`]={name:`Raichi ${profile.version}`,type:'custom',lastVersionId:profile.version,gameDir:profile.gameDirectory,created:now,lastUsed:now};
    if(!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings))data.settings={};
    data.version=3;await safeDirectory(path.dirname(file));
    const temporary=file+'.'+randomUUID()+'.tmp';try{await fs.writeFile(temporary,JSON.stringify(data),{flag:'wx'});await fs.rename(temporary,file);}finally{await fs.rm(temporary,{force:true});}
  }
  private async runLoaderInstaller(javaPath:string,installer:string,target:string,signal:AbortSignal,onStage:(stage:string)=>void){
    signal.throwIfAborted();const tail:string[]=[];
    return await new Promise<{code:number;tail:string}>((resolve,reject)=>{
      const child=spawn(javaPath,['-Djava.net.preferIPv4Stack=true','-Djava.net.useSystemProxies=true','-jar',installer,'--installClient',target],{cwd:path.dirname(installer),shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']});
      let buffered='';const capture=(chunk:Buffer)=>{buffered+=chunk.toString('utf8');const lines=buffered.split(/\r?\n/);buffered=lines.pop()??'';for(const line of lines){if(!line.trim())continue;tail.push(line.slice(0,1000));while(tail.length>16)tail.shift();onStage(line.slice(0,180));}};
      const abort=()=>{if(!child.killed)child.kill();};signal.addEventListener('abort',abort,{once:true});
      child.stdout?.on('data',capture);child.stderr?.on('data',capture);
      child.once('error',error=>{signal.removeEventListener('abort',abort);reject(error);});
      child.once('close',code=>{signal.removeEventListener('abort',abort);if(signal.aborted)reject(signal.reason??new Error('Loader installation canceled.'));else resolve({code:code??-1,tail:tail.join('\n')});});
    });
  }
  async resolve(profile:Profile,settings:LaunchSettings,signal:AbortSignal,vanillaOverride?:GameMetadata):Promise<Resolved>{
    return withCustomComponents(profile,legacyForgeJava8Compatibility(profile,await this.resolveBase(profile,settings,signal,vanillaOverride)),this.files,signal);
  }
  private async resolveBase(profile:Profile,settings:LaunchSettings,signal:AbortSignal,vanillaOverride?:GameMetadata):Promise<Resolved>{
    if(!['vanilla','fabric','quilt','forge','neoforge'].includes(profile.loader))throw new Error(`${profile.loader} installation is not connected in this preview. Keep using the existing Raichi build for that loader.`);
    const vanilla=vanillaOverride??await this.resolveVanilla(profile.version,signal);if(profile.loader==='vanilla')return {vanilla,loaderVersion:''};
    if(profile.loader==='forge'||profile.loader==='neoforge'){
      let loaderVersion=settings.loaderVersion;
      if(loaderVersion&&!/^[\w.+-]{1,80}$/.test(loaderVersion))throw new Error(`Choose a valid ${profile.loader} version for Minecraft ${profile.version}.`);
      let loader:GameMetadata|undefined;
      const roots=[this.files.root,...this.files.reuseRoots];
      if(profile.loader==='forge'&&loaderVersion){
        const id=`${profile.version}-forge-${loaderVersion}`,relative=`versions/${id}/${id}.json`,target=below(this.files.root,relative);
        for(const root of roots){const source=below(root,relative);let candidate:any;try{const stat=await fs.lstat(source);if(!stat.isFile()||stat.isSymbolicLink())continue;candidate=JSON.parse(await fs.readFile(source,'utf8'));}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
          const checked=validateMetadata(candidate,id,true);if(checked.inheritsFrom!==profile.version)throw new Error('The installed Forge profile targets a different Minecraft version.');if(neoForgeMetadata(checked))throw Error('This installed profile belongs to NeoForge. Select NeoForge for this profile.');loader=checked;
          if(path.resolve(source)!==path.resolve(target)){await safeDirectory(path.dirname(target));const temporary=target+'.'+randomUUID()+'.tmp';try{await fs.writeFile(temporary,JSON.stringify(checked),{flag:'wx'});await fs.rename(temporary,target);}finally{await fs.rm(temporary,{force:true});}}break;
        }
      }else if(profile.loader==='forge'){
        for(const root of roots){const versionsDirectory=path.join(root,'versions');let rows:import('node:fs').Dirent[];try{const stat=await fs.lstat(versionsDirectory);if(!stat.isDirectory()||stat.isSymbolicLink())continue;rows=await fs.readdir(versionsDirectory,{withFileTypes:true});}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
          const prefix=`${profile.version}-forge-`;
          for(const row of rows.filter(item=>item.isDirectory()&&item.name.startsWith(prefix)).sort((a,b)=>compareBuildVersions(b.name.slice(prefix.length),a.name.slice(prefix.length)))){const id=row.name,source=below(root,`versions/${id}/${id}.json`);let candidate:any;
            try{const stat=await fs.lstat(source);if(!stat.isFile()||stat.isSymbolicLink())continue;candidate=JSON.parse(await fs.readFile(source,'utf8'));}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
            if(candidate?.inheritsFrom!==profile.version||candidate?.id!==id||neoForgeMetadata(candidate))continue;loader=validateMetadata(candidate,id,true);loaderVersion=id.slice(prefix.length);break;
          }
          if(loader)break;
        }
      }else if(profile.loader==='neoforge'){
        for(const root of roots){const versionsDirectory=path.join(root,'versions');let rows:import('node:fs').Dirent[];try{const stat=await fs.lstat(versionsDirectory);if(!stat.isDirectory()||stat.isSymbolicLink())continue;rows=await fs.readdir(versionsDirectory,{withFileTypes:true});}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
          const candidates=rows.filter(row=>row.isDirectory()&&(installedNeoForgeVersion(row.name,profile.version)||profile.version==='1.20.1'&&/^1\.20\.1-forge-[\w.+-]+$/i.test(row.name))).sort((a,b)=>compareBuildVersions(b.name.replace(/^(?:neoforge[-_]|1\.20\.1-forge-)/i,''),a.name.replace(/^(?:neoforge[-_]|1\.20\.1-forge-)/i,'')));
          for(const row of candidates){const id=row.name,relative=`versions/${id}/${id}.json`,source=below(root,relative);let candidate:any;
            try{const stat=await fs.lstat(source);if(!stat.isFile()||stat.isSymbolicLink())continue;candidate=JSON.parse(await fs.readFile(source,'utf8'));}catch(error:any){if(error?.code==='ENOENT')continue;throw error;}
            if(candidate?.inheritsFrom!==profile.version||candidate?.id!==id)continue;
            const installedVersion=installedNeoForgeVersion(id,profile.version,candidate);if(!installedVersion)continue;
            if(loaderVersion&&loaderVersion!==id&&loaderVersion!==installedVersion&&installedVersion!==`${profile.version}-${loaderVersion}`)continue;
            loader=validateMetadata(candidate,id,true);loaderVersion=installedVersion;break;
          }
          if(loader)break;
        }
      }
      if(!loader)throw new Error(`${profile.loader==='forge'?'Forge':'NeoForge'} ${loaderVersion||''} for Minecraft ${profile.version} is not installed in the selected Minecraft folder. Install that loader for this version, then retry.`);
      return {vanilla,loader,loaderVersion};
    }
    const base=profile.loader==='fabric'?'https://meta.fabricmc.net/v2':'https://meta.quiltmc.org/v3';let loaderVersion=settings.loaderVersion;
    const cache=below(this.files.root,`loader-cache/${profile.loader}-${profile.version}.json`);let saved:any;
    try{saved=JSON.parse(await fs.readFile(cache,'utf8'));}catch{}
    let catalogCheckedAt=saved?.catalogCheckedAt??0;
    if(!loaderVersion&&saved?.loaderVersion&&Date.now()-catalogCheckedAt<15*60_000)loaderVersion=saved.loaderVersion;
    if(!loaderVersion){
      try{const versions=await this.files.json(`${base}/versions/loader/${encodeURIComponent(profile.version)}`,signal);if(!Array.isArray(versions)||versions.length>1000)throw new Error('Unexpected loader catalog.');loaderVersion=selectBootstrapLoader(versions);catalogCheckedAt=Date.now();}
      catch(error){if(signal.aborted||!saved?.loaderVersion)throw error;loaderVersion=saved.loaderVersion;}
    }
    if(typeof loaderVersion!=='string'||!/^[\w.+-]{1,80}$/.test(loaderVersion))throw new Error('No compatible loader version was found.');
    const id=`${profile.loader}-loader-${loaderVersion}-${profile.version}`;
    const loader=saved?.loaderVersion===loaderVersion?validateMetadata(saved.metadata,id,true):validateMetadata(await this.files.json(`${base}/versions/loader/${encodeURIComponent(profile.version)}/${encodeURIComponent(loaderVersion)}/profile/json`,signal),id,true);if(loader.inheritsFrom!==profile.version)throw new Error('Loader metadata targets a different Minecraft version.');
    await safeDirectory(path.dirname(cache));const temporary=cache+'.'+randomUUID()+'.tmp';try{await fs.writeFile(temporary,JSON.stringify({loaderVersion,metadata:loader,catalogCheckedAt}),{flag:'wx'});await fs.rename(temporary,cache);}finally{await fs.rm(temporary,{force:true});}return {vanilla,loader,loaderVersion};
  }
  async importClient(profile:Profile,source:string,signal:AbortSignal){const entry=await this.catalog.entry(profile.version);const data=validateMetadata(await this.files.checkedJSON(`versions/${profile.version}/${profile.version}.json`,entry.url,entry.sha1!,undefined,signal),profile.version);const artifact=data.downloads.client;if(!await validFile(source,artifact.sha1,artifact.size,signal))throw new Error(`This is not the verified Minecraft ${profile.version} client JAR. Select that version’s original client file.`);const target=below(this.files.root,`versions/${profile.version}/${profile.version}.jar`);await safeDirectory(path.dirname(target));const temporary=target+'.'+randomUUID()+'.part';try{await fs.copyFile(source,temporary,1);if(!await validFile(temporary,artifact.sha1,artifact.size,signal))throw new Error('The selected client changed while importing.');await fs.rename(temporary,target);}finally{await fs.rm(temporary,{force:true});}return target;}
  async prepare(profile:Profile,resolved:Resolved,signal:AbortSignal,progress:(stage:string,completed:number,total:number)=>void,bytes:(n:number)=>void):Promise<Prepared>{
    const {vanilla,loader}=resolved;const clientRelative=`versions/${profile.version}/${profile.version}.jar`,artifact=vanilla.downloads.client;
    progress(`Preparing Minecraft ${profile.version}`,0,1);
    const client=await this.files.ensure(clientRelative,artifact.url,artifact.sha1,artifact.size,signal,bytes);
    progress(`Preparing Minecraft ${profile.version}`,1,1);
    const libraries=mergeLibraries(vanilla.libraries,inheritLibraryDownloads(vanilla.libraries,loader?.libraries??[]));const classpath:string[]=[],natives:{file:string;exclude:string[]}[]=[];const tasks:{relative:string;artifact:Artifact;native:boolean;exclude:string[]}[]=[];
    for(const lib of libraries){const a=lib.downloads?.artifact;if(a||!lib.downloads){const relative=a?.path??mavenPath(lib.name);const url=a?.url||(lib.url??'https://libraries.minecraft.net/').replace(/\/$/,'')+'/'+relative;const item={...a,url,sha1:a?.sha1??lib.checksums?.[0]?.toLowerCase()??''};
      if(a&&!a.url&&(profile.loader==='forge'||profile.loader==='neoforge')){const generatedPath=`libraries/${relative}`;const present=await Promise.all([this.files.root,...this.files.reuseRoots].map(root=>validFile(below(root,generatedPath),item.sha1,item.size,signal)));if(!present.some(Boolean))throw new Error(`The generated ${profile.loader} game library ${lib.name} is missing. Reinstall this loader profile before launching.`);}
      if(!item.sha1){const r=await this.files.fetcher(officialURL(url+'.sha1'),{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});if(!r.ok)throw new Error(`Missing verification checksum for ${lib.name}.`);const text=await r.text();if(text.length>1000||!/^[a-f\d]{40}(?:\s|$)/i.test(text.trim()))throw new Error('Invalid loader library checksum.');item.sha1=text.trim().slice(0,40).toLowerCase();}
      tasks.push({relative:'libraries/'+relative,artifact:item,native:false,exclude:[]});
      }
      const classifier=lib.natives?.[environment.os]?.replace('${arch}','64');if(classifier){const native=lib.downloads?.classifiers?.[classifier];if(!native?.path)throw new Error('A native library is missing its download information.');tasks.push({relative:'libraries/'+relativePath(native.path),artifact:native,native:true,exclude:lib.extract?.exclude??['META-INF/']});}
    }
    let completed=0;progress('Preparing libraries',0,tasks.length);
    await parallel(tasks,6,signal,async task=>{const a=task.artifact;const file=await this.files.ensure(task.relative,a.url,a.sha1,a.size,signal,bytes);if(task.native)natives.push({file,exclude:task.exclude});else classpath.push(file);progress('Preparing libraries',++completed,tasks.length);});
    // Preserve metadata order; concurrent completions must not reorder duplicate classes.
    const ordered=tasks.filter(t=>!t.native).map(t=>below(this.files.root,t.relative));
    // Forge's MinecraftLocator supplies its patched `srg`, `extra`, and Forge client jars as the
    // game module. Putting Mojang's original version jar on the same classpath creates a second
    // automatic module exporting net.minecraft.* (for example `_1._20._1`) and aborts module
    // resolution before Minecraft reaches its title screen. Keep the verified original jar in the
    // cache for installation/provenance, but only append it for loaders that use it directly.
    if(usesOriginalClient(profile.loader,loader))ordered.push(client);
    const nativeRoot=await safeDirectory(path.join(this.files.root,'natives',randomUUID()));let nativeBytes=0;
    for(const native of natives){const entries=await zipEntries(native.file);for(const entry of entries){signal.throwIfAborted();if(!entry.name.endsWith('.dll')||native.exclude.some(prefix=>entry.name.startsWith(prefix)))continue;relativePath(entry.name);if(((entry.attributes>>>16)&0xf000)===0xa000)throw new Error('A native archive contains a symbolic link.');const data=await zipRead(native.file,entry,32_000_000);nativeBytes+=data.length;if(nativeBytes>256_000_000)throw new Error('Native files exceeded the extraction limit.');const target=below(nativeRoot,entry.name);await safeDirectory(path.dirname(target));try{await fs.writeFile(target,data,{flag:'wx'});}catch(e:any){if(e.code!=='EEXIST'||!data.equals(await fs.readFile(target)))throw e;}}}
    const indexId=relativePath(vanilla.assetIndex.id);const index=await this.files.checkedJSON(`assets/indexes/${indexId}.json`,vanilla.assetIndex.url,vanilla.assetIndex.sha1,vanilla.assetIndex.size,signal);
    if(!index||!index.objects||Array.isArray(index.objects))throw new Error('Invalid Minecraft asset index.');const objects=Object.entries(index.objects) as [string,{hash:string;size:number}][];if(objects.length>100000)throw new Error('Minecraft has too many assets.');
    const unique=new Map<string,{hash:string;size:number}>();let totalBytes=0;for(const [name,obj] of objects){relativePath(name);if(!obj||!/^[a-f\d]{40}$/.test(obj.hash)||!Number.isSafeInteger(obj.size)||obj.size<1||obj.size>512_000_000)throw new Error('Invalid Minecraft asset identity.');const prior=unique.get(obj.hash);if(prior&&prior.size!==obj.size)throw new Error('Contradictory Minecraft asset size.');unique.set(obj.hash,obj);totalBytes+=obj.size;}if(totalBytes>20_000_000_000)throw new Error('Minecraft assets exceed this preview’s storage limit.');
    completed=0;progress('Preparing Minecraft assets',0,unique.size);await parallel([...unique.values()],8,signal,async obj=>{const relative=`assets/objects/${obj.hash.slice(0,2)}/${obj.hash}`;await this.files.ensure(relative,`https://resources.download.minecraft.net/${obj.hash.slice(0,2)}/${obj.hash}`,obj.hash,obj.size,signal,bytes);progress('Preparing Minecraft assets',++completed,unique.size);});
    if(index.virtual||index.map_to_resources){for(const [name,obj] of objects){signal.throwIfAborted();const source=below(this.files.root,`assets/objects/${obj.hash.slice(0,2)}/${obj.hash}`);for(const base of [...(index.virtual?[below(this.files.root,`assets/virtual/${indexId}`)]:[]),...(index.map_to_resources?[path.join(profile.gameDirectory,'resources')]:[])]){const target=below(base,name);if(await validFile(target,obj.hash,obj.size,signal))continue;await safeDirectory(path.dirname(target));await fs.copyFile(source,target);}}}
    let logging:Prepared['logging'];const log=vanilla.logging?.client;if(log){relativePath(log.file.id);if(typeof log.argument!=='string'||log.argument.length>2000||!log.argument.includes('${path}'))throw new Error('Invalid logging arguments.');const file=await this.files.ensure(`assets/log_configs/${log.file.id}`,log.file.url,log.file.sha1,log.file.size,signal,bytes);logging={argument:log.argument,path:file};}
    return {classpath:ordered,assets:path.join(this.files.root,'assets'),natives:nativeRoot,libraries:path.join(this.files.root,'libraries'),game:profile.gameDirectory,client,logging};
  }
}
export async function parallel<T>(items:T[],limit:number,signal:AbortSignal,action:(item:T)=>Promise<void>){let next=0;let failure:unknown;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(next<items.length&&!failure){signal.throwIfAborted();const item=items[next++];try{await action(item);}catch(error){failure=error;}}}));if(failure)throw failure;signal.throwIfAborted();}
