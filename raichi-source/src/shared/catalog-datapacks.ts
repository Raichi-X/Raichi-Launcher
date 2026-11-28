export interface CatalogDataPackPlan {id:string;profileId:string;profileName:string;worldId:string;title:string;expires:string;files:{projectId:string;versionId:string;title:string;name:string;bytes:number;present:boolean}[];totalBytes:number;warnings:string[];blockers:string[]}
export interface CatalogDataPackResult {imported:number;present:number;warnings:string[]}
