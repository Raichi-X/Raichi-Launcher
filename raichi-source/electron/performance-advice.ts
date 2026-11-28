import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import type {Repository} from './repository';
import {recommendedGameRam,type PerformanceAdvice,type MemoryBudget,type PerformanceCommit} from '../src/shared/performance-advice';
export class PerformanceAdvisor {
  private recent=new Map<string,PerformanceAdvice>();
  private undo=new Map<string,PerformanceCommit&{profileId:string;expires:number}>();
  private pending=new Set<string>();
  constructor(private repository:Repository,private hardware=()=>({totalMb:Math.floor(os.totalmem()/1048576),freeMb:Math.floor(os.freemem()/1048576),cores:os.availableParallelism()})){}
  cached(profileId:string){const row=this.recent.get(profileId);return row&&Date.now()-Date.parse(row.checkedAt)<300_000?structuredClone(row):undefined;}
  summary(profileId?:string){const row=profileId?this.cached(profileId):undefined;if(!row)return undefined;const{totalRamMb,freeRamMb,savedRamMb,recommendedRamMb,activeModFiles,diskFreeBytes}=row;return{totalRamMb,freeRamMb,savedRamMb,recommendedRamMb,activeModFiles,diskFreeBytes,tips:row.notes.slice(0,4).map(note=>note.title)};}
  private budget(profileId:string):MemoryBudget{const launch=this.repository.profile(profileId).launch;return {memoryMb:launch?.memoryMb??4096,minMemoryMb:launch?.minMemoryMb??512};}
  async applyRam(profileId:string,checkedAt:string,write:(budget:MemoryBudget)=>Promise<unknown>):Promise<PerformanceCommit>{
    if(this.pending.has(profileId))throw Error('A memory change is already in progress.');
    this.pending.add(profileId);
    try{
      const advice=this.cached(profileId),before=this.budget(profileId);
      if(!advice||advice.checkedAt!==checkedAt||advice.savedRamMb!==before.memoryMb)throw Error('The performance review has changed. Check this setup again.');
      const after={memoryMb:advice.recommendedRamMb,minMemoryMb:Math.min(before.minMemoryMb,advice.recommendedRamMb)};
      if(before.memoryMb===after.memoryMb&&before.minMemoryMb===after.minMemoryMb)throw Error('This setup already uses the recommended budget.');
      await write(after);
      const receipt=randomUUID();
      for(const [key,row] of this.undo)if(row.profileId===profileId||row.expires<Date.now())this.undo.delete(key);
      while(this.undo.size>=50)this.undo.delete(this.undo.keys().next().value!);
      const result={receipt,before,after};this.undo.set(receipt,{...result,profileId,expires:Date.now()+900_000});this.recent.delete(profileId);
      return result;
    }finally{this.pending.delete(profileId);}
  }
  async undoRam(profileId:string,receipt:string,write:(budget:MemoryBudget)=>Promise<unknown>):Promise<MemoryBudget>{
    if(this.pending.has(profileId))throw Error('A memory change is already in progress.');
    const row=this.undo.get(receipt),current=this.budget(profileId);
    if(!row||row.profileId!==profileId||row.expires<Date.now()||current.memoryMb!==row.after.memoryMb||current.minMemoryMb!==row.after.minMemoryMb)throw Error('The saved budget has changed, or this undo has expired.');
    this.pending.add(profileId);
    try{await write(row.before);this.undo.delete(receipt);this.recent.delete(profileId);return row.before;}
    finally{this.pending.delete(profileId);}
  }
  async analyze(profileId:string):Promise<PerformanceAdvice>{
    const profile=this.repository.profile(profileId),device=this.hardware();
    let diskFreeBytes:number|null=null,folder=profile.gameDirectory;
    for(;;){try{const stat=await fs.statfs(folder);diskFreeBytes=stat.bavail*stat.bsize;break;}catch(error:any){if(error?.code!=='ENOENT')break;const parent=path.dirname(folder);if(parent===folder)break;folder=parent;}}
    const entries=await fs.readdir(path.join(profile.gameDirectory,'mods'),{withFileTypes:true}).catch((error:any)=>{if(error?.code==='ENOENT')return [];throw error;});
    const activeModFiles=entries.filter(row=>row.isFile()&&/\.jar$/i.test(row.name)).length;
    const savedRamMb=profile.launch?.memoryMb??4096,recommendedRamMb=recommendedGameRam(device.totalMb,profile.version);
    const notes:PerformanceAdvice['notes']=[];
    if(diskFreeBytes!==null&&diskFreeBytes<2*1024**3)notes.push({id:'disk',level:'attention',title:'Leave room for Windows and game files',description:'This game drive has less than 2 GB free. Free space supports downloads, saves and Windows virtual memory. Use Storage tools to review generated caches before removing anything.'});
    if(savedRamMb>recommendedRamMb)notes.push({id:'ram',level:'suggestion',title:'Try a smaller Java memory budget',description:`A ${recommendedRamMb.toLocaleString()} MB maximum is a conservative starting point for this computer. Windows, graphics drivers and mods also use memory outside the Java heap. Save a change, restart, and compare the result; a larger heap does not guarantee higher FPS.`});
    else notes.push({id:'ram',level:'info',title:'Your Java memory budget is within the starting range',description:'Keep some RAM available for Windows and graphics. A modpack may need a different budget; compare actual play and watch for Java heap errors before changing it.'});
    if(device.freeMb<1536)notes.push({id:'memory-pressure',level:'attention',title:'Memory is busy right now',description:'Less than 1.5 GB of physical RAM is currently free. Close unused heavy applications before playing. This snapshot is not a measurement of Windows virtual-memory commitment.'});
    if(profile.loader==='vanilla')notes.push({id:'vanilla',level:'info',title:'Vanilla keeps its own renderer',description:'Performance mods need a compatible mod loader. Create a separate Fabric profile if you want to try them while keeping this Vanilla setup available.'});
    else notes.push({id:'optimization',level:'suggestion',title:'Browse performance mods for this profile',description:'Discover filters Performance projects by the selected Minecraft version and loader. Review dependencies and change one thing at a time; incompatible or redundant rendering mods can reduce stability.'});
    notes.push({id:'companion',level:'info',title:'Local AI pauses while you play',description:'Raichi unloads the optional local AI engine while Minecraft prepares or runs, leaving its working memory available for the game.'});
    notes.push({id:'measure',level:'info',title:'Compare the same scene',description:'Use the same world, render distance and camera position when comparing FPS and frame times. This check recommends settings; it does not claim an FPS boost or silently change mods.'});
    const result:PerformanceAdvice={profileId:profile.id,profileName:profile.name,version:profile.version,loader:profile.loader,checkedAt:new Date().toISOString(),totalRamMb:device.totalMb,freeRamMb:device.freeMb,logicalCores:device.cores,diskFreeBytes,savedRamMb,recommendedRamMb,activeModFiles,notes};
    this.recent.set(profile.id,result);return structuredClone(result);
  }
}
