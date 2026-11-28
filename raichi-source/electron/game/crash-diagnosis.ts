import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {LaunchFailureKind} from '../../src/shared/contracts';

export type CrashDiagnosis={kind:LaunchFailureKind;stage:string;message:string};
export type MinecraftStartupStage={rank:number;stage:string};

/** Startup messages are evidence of progress, not a readiness timeout or a process kill switch. */
export function minecraftStartupStage(text:string):MinecraftStartupStage|undefined{
  const value=text.slice(-30000);
  if(/RAICHI_GAME_READY:|Connecting to [^\r\n]+, \d+|Starting integrated minecraft server|logged in with entity id/i.test(value))return {rank:5,stage:'Minecraft is ready'};
  if(/Created: [^\r\n]+(?:atlas|textures\/atlas)|OpenAL initialized|Sound engine started/i.test(value))return {rank:4,stage:'Building game textures and audio'};
  if(/Reloading ResourceManager|Found unifont_[^\r\n]+loading|Found \d+ font families/i.test(value))return {rank:3,stage:'Loading game resources and fonts'};
  if(/Initializing [^\r\n]+|Constructing components for [^\r\n]+/i.test(value))return {rank:2,stage:'Initializing installed mods'};
  const mods=/Loading (\d{1,5}) mods/i.exec(value);
  if(mods)return {rank:1,stage:`Loading ${Number(mods[1])} installed mod components`};
  if(/Loading Minecraft [^\r\n]+(?:with Fabric|with Quilt)|Setting user:/i.test(value))return {rank:0,stage:'Initializing Minecraft'};
  return undefined;
}

/** Classify concrete failure evidence; an authentication warning does not establish a crash. */
export function diagnoseMinecraftExit(code:number|null,text:string,startupRank?:number):CrashDiagnosis|undefined{
  const evidence=text.slice(-2_000_000);
  const graphicsContextFailed=[
    /\bPixel format not accelerated\b/i,
    /\bWGL:\s*(?:The driver does not (?:appear to )?support (?:the requested )?OpenGL|OpenGL profile requested|Failed to create (?:an? )?OpenGL context)\b/i,
    /\bGLFW error (?:65542|65543)\s*:\s*[^\r\n]{0,200}\bOpenGL\b/i,
  ].some(pattern=>pattern.test(evidence));
  const progress=startupRank??minecraftStartupStage(evidence)?.rank;
  const graphicsFailure:CrashDiagnosis|undefined=graphicsContextFailed&&progress!==5?{
    kind:'graphics-api',stage:'Minecraft could not start OpenGL',
    message:'Minecraft could not create the OpenGL graphics context this version needs. Install the graphics driver from your PC maker or GPU vendor, then retry directly from the computer’s desktop. If you have a supported dedicated GPU, select it for Java in Windows Graphics settings.'
  }:undefined;
  // Minecraft catches WindowInitFailed after displaying its dialog and can exit with code 0.
  if(code===0)return /\b(?:Failed to create window:|WindowInitFailed\b)/i.test(evidence)?graphicsFailure:undefined;
  if(/OutOfMemoryError:\s*(?:Java heap space|GC overhead limit exceeded)|java\.lang\.OutOfMemoryError:\s*Requested array size exceeds VM limit/i.test(evidence))return {
    kind:'heap-memory',stage:'Minecraft ran out of Java memory',
    message:'Minecraft reported Java heap exhaustion. Review this profile’s maximum RAM and the active mod/resource-pack workload. Increase RAM only if Windows has enough memory left; changing the setting requires saving it and restarting Minecraft.'
  };
  if(/Native memory allocation.*failed|insufficient memory for the Java Runtime|os::commit_memory.*failed|The paging file is too small|OutOfMemoryError[\s\S]{0,1600}(?:nmem(?:Alloc|Calloc|Realloc)Checked|MemoryUtil\.mem(?:Alloc|Realloc)|ChunkMeshBufferBuilder)|EMERGENCY: Tried to allocate \d+ bytes but the allocator reports failure/i.test(evidence))return {
    kind:'native-memory',stage:'Minecraft could not allocate system memory',
    message:'Minecraft reported a failed native/system memory allocation. Java RAM is only part of the game’s memory use. Close unused memory-heavy apps, keep free space for Windows virtual memory, and consider a lower render distance or smaller mod/resource-pack workload. Increasing Java RAM can make this failure worse.'
  };
  if(/GL_OUT_OF_MEMORY|out of video memory|(?:failed|unable) to allocate (?:video|GPU|graphics) memory/i.test(evidence))return {
    kind:'graphics-memory',stage:'Minecraft reported a graphics memory failure',
    message:'Minecraft reported a graphics memory allocation failure. Reduce render distance, shader quality or texture resolution and review graphics-driver updates. The log identifies a memory failure; it does not identify one particular mod as its cause.'
  };
  if(graphicsFailure)return graphicsFailure;
  if(code!==null&&(code>>>0)===0xCFFFFFFF){
    const ready=progress===5;
    const resource=progress===3||progress===4;
    const mods=progress===1||progress===2;
    const phase=ready?' after Minecraft reported it was ready':resource?' while initializing game resources':mods?' while initializing mods':'';
    return {kind:'windows-hang',stage:resource?'Minecraft stopped during resource initialization':mods?'Minecraft stopped during mod initialization':'Minecraft stopped responding',
      message:`Windows reported STATUS_APPLICATION_HANG (0xCFFFFFFF)${phase}. This exit code does not identify the cause. Open this session’s log for the last recorded activity. No memory failure was established by this session’s available log.`};
  }
  if(code!==null&&(code>>>0)===0xC0000005){
    const phase=progress===5?' after Minecraft was ready':progress===3||progress===4?' while initializing game resources':progress===1||progress===2?' while initializing mods':' during startup';
    return {kind:'windows-native-crash',stage:'Minecraft encountered a Windows native crash',
      message:`Windows reported STATUS_ACCESS_VIOLATION (0xC0000005)${phase}. This code alone does not identify the failing driver, runtime or mod. Check this session’s log; retry with other game sessions and heavy applications closed. If it repeats, use the correct Java runtime and official GPU driver, and test a separate clean profile without altering your existing worlds or mods.`};
  }
  return undefined;
}

/** Read only newly written reports in this selected game folder; never reuse an old crash as evidence. */
export async function recentMinecraftCrashReports(gameDirectory:string,started:number,pid?:number):Promise<{name:string;text:string}[]>{
  if(!Number.isFinite(started))return [];
  const root=path.resolve(gameDirectory),directory=path.join(root,'crash-reports');
  const rootStat=await fs.lstat(root).catch(()=>undefined);
  if(!rootStat?.isDirectory()||rootStat.isSymbolicLink())return [];

  const files:string[]=[];
  if(pid!==undefined&&Number.isSafeInteger(pid)&&pid>0)files.push(path.join(root,`hs_err_pid${pid}.log`));
  const directoryStat=await fs.lstat(directory).catch(()=>undefined);
  if(directoryStat?.isDirectory()&&!directoryStat.isSymbolicLink()){
    const names=await fs.readdir(directory).catch(()=>[]);
    files.push(...names.filter(name=>/^crash-\d{4}-\d{2}-\d{2}_[\d.]+-client\.txt$/i.test(name)).sort().reverse().slice(0,16).map(name=>path.join(directory,name)));
  }

  const result=[];
  for(const file of files){
    if(result.length===3)break;
    try{
      const candidate=await fs.lstat(file);
      if(candidate.isSymbolicLink()||!candidate.isFile()||candidate.size===0||candidate.mtimeMs<started-2000||candidate.mtimeMs>Date.now()+120000)continue;
      const handle=await fs.open(file,'r');
      try{
        const stat=await handle.stat();
        if(!stat.isFile()||stat.ino!==candidate.ino||stat.dev!==candidate.dev||stat.size!==candidate.size||stat.mtimeMs!==candidate.mtimeMs)continue;
        const buffer=Buffer.alloc(Math.min(stat.size,512*1024));
        const {bytesRead}=await handle.read(buffer,0,buffer.length,0);
        result.push({name:path.basename(file),text:buffer.subarray(0,bytesRead).toString('utf8')});
      }finally{await handle.close();}
    }catch{/* A report may disappear or be locked while it is being collected. */}
  }
  return result;
}
