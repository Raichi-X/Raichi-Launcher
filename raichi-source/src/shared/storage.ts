export interface StorageCategory {id:string;label:string;bytes:number;files:number;cleanup:false;note:string}
export interface StorageCandidate {id:string;label:string;category:string;bytes:number;modified:string;reason:string}
export interface StorageReview {
  ticket:string;created:string;expires:string;totalBytes:number;reclaimableBytes:number;
  categories:StorageCategory[];candidates:StorageCandidate[];warnings:string[];
  cleanupAllowed:boolean;blockedReason?:string;
}
export interface StorageCleanupInput {ticket:string;ids:string[]}
export interface StorageCleanupResult {removed:number;bytes:number;skipped:{id:string;reason:string}[];warnings:string[]}
