export interface PerformanceAdvice {
  profileId:string;profileName:string;version:string;loader:string;checkedAt:string;
  totalRamMb:number;freeRamMb:number;logicalCores:number;diskFreeBytes:number|null;
  savedRamMb:number;recommendedRamMb:number;activeModFiles:number;
  notes:{id:string;level:'info'|'suggestion'|'attention';title:string;description:string}[];
}
export type PerformanceSummary=Pick<PerformanceAdvice,'totalRamMb'|'freeRamMb'|'savedRamMb'|'recommendedRamMb'|'activeModFiles'|'diskFreeBytes'>&{tips:string[]};
export interface MemoryBudget {memoryMb:number;minMemoryMb:number}
export interface PerformanceCommit {receipt:string;before:MemoryBudget;after:MemoryBudget}
/** A conservative starting point, not a promise of frame-rate improvement. */
export function recommendedGameRam(totalMb:number,version:string){
  if(!Number.isFinite(totalMb)||totalMb<1024)throw Error('Computer memory could not be measured.');
  const legacy=/^(?:1\.(?:[0-9]|1[0-2]))(?:\.|$)/.test(version);
  const preferred=legacy?2048:totalMb<6144?1536:totalMb<12288?3072:4096;
  return Math.max(512,Math.floor(Math.min(preferred,totalMb-2048)/256)*256);
}
