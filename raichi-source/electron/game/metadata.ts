import { VERSION } from '../version';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import type {LaunchSettings} from '../../src/shared/contracts';
import {officialURL,relativePath} from './files';
import {quickPlayExpansion,assertQuickPlayArguments} from './quick-play';
export interface GameMetadata {id:string;type:string;mainClass:string;javaVersion?:{majorVersion:number;component?:string};assetIndex:{id:string;url:string;sha1:string;size:number};downloads:{client:Artifact;client_mappings?:Artifact;server_mappings?:Artifact};libraries:Library[];arguments?:{jvm?:Argument[];game?:Argument[]};minecraftArguments?:string;logging?:{client:{argument:string;file:Artifact&idFile}};inheritsFrom?:string}
interface idFile {id:string}
export interface Artifact {url:string;sha1:string;size?:number;path?:string}
export interface Library {name:string;url?:string;checksums?:string[];downloads?:{artifact?:Artifact;classifiers?:Record<string,Artifact>};natives?:Record<string,string>;extract?:{exclude?:string[]};rules?:Rule[]}
export interface Rule {action:string;os?:{name?:string;arch?:string;version?:string};features?:Record<string,boolean>}
export type Argument=string|{rules?:Rule[];value:string|string[]};
export interface Environment {os:string;arch:string;version:string;features:Record<string,boolean>}
export const environment:Environment={os:process.platform==='win32'?'windows':process.platform==='darwin'?'osx':'linux',arch:process.arch==='x64'?'x86_64':process.arch==='ia32'?'x86':process.arch,version:os.release(),features:{}};
function match(pattern:string,value:string){if(typeof pattern!=='string'||pattern.length>120||/\([^)]*[+*][^)]*\)[+*]/.test(pattern))throw new Error('Unsupported Minecraft rule pattern.');return new RegExp(pattern).test(value);}
export function allowed(rules:Rule[]|undefined,env:Environment=environment){
  if(rules===undefined||rules.length===0)return true;if(!Array.isArray(rules)||rules.length>100)throw new Error('Invalid Minecraft rules.');let result=false;
  for(const rule of rules){if(!rule||!['allow','disallow'].includes(rule.action))throw new Error('Invalid Minecraft rule.');if(rule.os?.name&&rule.os.name!==env.os)continue;if(rule.os?.arch&&!match(rule.os.arch,env.arch))continue;if(rule.os?.version&&!match(rule.os.version,env.version))continue;if(rule.features&&Object.entries(rule.features).some(([k,v])=>v!==(env.features[k]??false)))continue;result=rule.action==='allow';}return result;
}
export function validateMetadata(data:any,id:string,loader=false):GameMetadata{
  if(!data||data.id!==id||typeof data.mainClass!=='string'||!/^[\w.$]+$/.test(data.mainClass)||!Array.isArray(data.libraries)||data.libraries.length>1000)throw new Error('Minecraft metadata identity or format mismatch.');
  for(const lib of data.libraries){mavenPath(lib.name);if(lib.url)officialURL(lib.url);if(lib.checksums!==undefined&&(!Array.isArray(lib.checksums)||!lib.checksums.length||lib.checksums.length>32||lib.checksums.some((hash:unknown)=>typeof hash!=='string'||!/^[a-f\d]{40}$/i.test(hash))))throw new Error('Invalid legacy library checksum.');for(const artifact of [lib.downloads?.artifact,...Object.values(lib.downloads?.classifiers??{})] as Artifact[]){if(!artifact)continue;if(artifact.url)officialURL(artifact.url);else if(!loader)throw new Error('A Minecraft library is missing its download URL.');if(artifact.path)relativePath(artifact.path);if(!/^[a-f\d]{40}$/i.test(artifact.sha1))throw new Error('Missing Minecraft library checksum.');}allowed(lib.rules);}
  if(!loader){for(const a of [data.assetIndex,data.downloads?.client])if(!a||!/^[a-f\d]{40}$/i.test(a.sha1)||!Number.isSafeInteger(a.size)||a.size<1)throw new Error('Missing Minecraft download identity.');officialURL(data.assetIndex.url);officialURL(data.downloads.client.url);for(const a of [data.downloads.client_mappings,data.downloads.server_mappings])if(a){if(!/^[a-f\d]{40}$/i.test(a.sha1)||!Number.isSafeInteger(a.size)||a.size<1)throw new Error('Invalid Minecraft mappings download identity.');officialURL(a.url);}relativePath(data.assetIndex.id);if(data.javaVersion&&!Number.isInteger(data.javaVersion.majorVersion))throw new Error('Invalid Java requirement.');}
  return data;
}
export function mavenPath(coordinate:string){
  if(typeof coordinate!=='string'||coordinate.length>240)throw new Error('Invalid library coordinate.');const [name,extension='jar']=coordinate.split('@');const parts=name.split(':');
  if(parts.length<3||parts.length>4||[...parts,extension].some(p=>!p||!/^[\w.+-]+$/.test(p)))throw new Error('Invalid library coordinate.');
  const [group,artifact,version,classifier]=parts;return relativePath(`${group.replaceAll('.','/')}/${artifact}/${version}/${artifact}-${version}${classifier?'-'+classifier:''}.${extension}`);
}
export function inheritLibraryDownloads(vanilla:Library[],loader:Library[]){const known=new Map(vanilla.map(lib=>[lib.name,lib]));return loader.map(lib=>!lib.downloads&&known.get(lib.name)?.downloads?{...known.get(lib.name),...lib,downloads:known.get(lib.name)!.downloads}:lib);}
export function mergeLibraries(vanilla:Library[],loader:Library[]=[]){const all=new Map<string,Library>();for(const item of [...vanilla,...loader]){if(!allowed(item.rules))continue;const p=item.name.split(':');const key=p.slice(0,2).join(':')+':'+(p[3]??'');all.set(key,item);}return [...all.values()];}
export function javaMajor(version:GameMetadata){if(version.javaVersion)return version.javaVersion.majorVersion;const n=version.id.match(/^1\.(\d+)(?:\.(\d+))?/);if(n){const minor=Number(n[1]);return minor>20||minor===20&&Number(n[2])>=5?21:minor>=18?17:minor===17?16:8;}return /^26\./.test(version.id)?25:8;}
/** Legacy Forge's LaunchWrapper loads original Minecraft classes from the client JAR. */
export function usesOriginalClient(loader:string,metadata?:Pick<GameMetadata,'mainClass'>){return !['forge','neoforge'].includes(loader)||metadata?.mainClass==='net.minecraft.launchwrapper.Launch';}
export function offlineUUID(name:string){const b=createHash('md5').update('OfflinePlayer:'+name,'utf8').digest();b[6]=(b[6]&15)|0x30;b[8]=(b[8]&63)|0x80;return b.toString('hex');}
export function launchArguments(vanilla:GameMetadata,loader:GameMetadata|undefined,settings:LaunchSettings,files:{classpath:string[];assets:string;natives:string;libraries:string;game:string;logging?:{argument:string;path:string}},playerName:string,preferIPv6Addresses=false,extraJvmArguments:string[]=[],worldId?:string){
  const version=loader?.id??vanilla.id;const baseFeatures={...environment.features,has_custom_resolution:settings.width>0&&settings.height>0,is_demo_user:false};
  const quickPlay=quickPlayExpansion(vanilla,worldId,(rules,features)=>allowed(rules,{...environment,features:{...baseFeatures,...features}}));
  const env={...environment,features:{...baseFeatures,...quickPlay.features}};
  const values:Record<string,string>={natives_directory:files.natives,launcher_name:'Raichi',launcher_version:VERSION,classpath:files.classpath.join(path.delimiter),classpath_separator:path.delimiter,library_directory:files.libraries,auth_player_name:playerName,version_name:version,game_directory:files.game,assets_root:files.assets,game_assets:path.join(files.assets,'virtual',vanilla.assetIndex.id),assets_index_name:vanilla.assetIndex.id,auth_uuid:offlineUUID(playerName),auth_access_token:'0',auth_session:'0',user_type:'legacy',version_type:vanilla.type,user_properties:'{}',clientid:'',auth_xuid:'',resolution_width:String(settings.width),resolution_height:String(settings.height)};
  Object.assign(values,quickPlay.values);
  const substitute=(v:string)=>{if(typeof v!=='string'||v.length>64000)throw new Error('Invalid launch argument.');return v.replace(/\$\{([^}]+)\}/g,(_all,key)=>{if(!(key in values))throw new Error(`Unsupported launch placeholder: ${key}.`);return values[key];});};
  const expand=(list:Argument[]=[]):string[]=>{if(!Array.isArray(list)||list.length>1000)throw new Error('Invalid launch arguments.');return list.flatMap(arg=>typeof arg==='string'?[substitute(arg)]:allowed(arg.rules,env)?(Array.isArray(arg.value)?arg.value:[arg.value]).map(substitute):[]);};
  const jvm=expand(vanilla.arguments?.jvm);if(!jvm.length)jvm.push('-Djava.library.path='+files.natives,'-cp',files.classpath.join(path.delimiter));
  jvm.push(...expand(loader?.arguments?.jvm));if(!jvm.some(a=>a==='-cp'||a==='-classpath'))throw new Error('Minecraft classpath is missing.');
  let userJvm=[...settings.jvmArguments];const coremodPrefix='-Dfml.coreMods.load=';
  if(jvm.includes(coremodPrefix+'net.minecraftforge.legacyjavafixer.LoadingPlugin')&&userJvm.some(arg=>arg.startsWith(coremodPrefix))){
    const classes=[...new Set([...jvm,...userJvm].filter(arg=>arg.startsWith(coremodPrefix)).flatMap(arg=>arg.slice(coremodPrefix.length).split(',')).map(name=>name.trim()).filter(Boolean))];
    for(let i=jvm.length-1;i>=0;i--)if(jvm[i].startsWith(coremodPrefix))jvm.splice(i,1);
    jvm.push(coremodPrefix+classes.join(','));userJvm=userJvm.filter(arg=>!arg.startsWith(coremodPrefix));
  }
  const args=[`-Xms${settings.minMemoryMb}M`,`-Xmx${settings.memoryMb}M`,...jvm,...userJvm,...extraJvmArguments];if(preferIPv6Addresses)args.push('-Djava.net.preferIPv4Stack=false','-Djava.net.preferIPv6Addresses=true');if(files.logging)args.push(files.logging.argument.replace('${path}',files.logging.path));
  // Historical Forge profiles provide a complete replacement legacy argument
  // string, including their tweaker. Appending only modern argument arrays
  // silently drops it; concatenating both complete strings duplicates options.
  const game=loader?.minecraftArguments?splitArguments(loader.minecraftArguments).map(substitute):expand(vanilla.arguments?.game);
  if(!game.length&&vanilla.minecraftArguments)game.push(...splitArguments(vanilla.minecraftArguments).map(substitute));
  args.push(loader?.mainClass??vanilla.mainClass,...game,...expand(loader?.arguments?.game));if(settings.fullscreen&&!args.includes('--fullscreen'))args.push('--fullscreen');if(args.some(a=>a.includes('${')))throw new Error('Unresolved Minecraft launch arguments.');if(worldId!==undefined)assertQuickPlayArguments(args,worldId);return args;
}
export function splitArguments(value:string){const output:string[]=[];let current='',quoted=false;for(const ch of value){if(ch==='"'){quoted=!quoted;continue;}if(/\s/.test(ch)&&!quoted){if(current){output.push(current);current='';}}else current+=ch;}if(quoted)throw new Error('An argument has an unmatched quote.');if(current)output.push(current);return output;}
