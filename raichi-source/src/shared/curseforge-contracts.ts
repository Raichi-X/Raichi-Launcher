import type {DiscoverSearchIndex} from './contracts';
export type CurseForgeKind='mod'|'resourcepack'|'shader';
export interface CurseForgeStatus {configured:boolean;secureStorage:boolean;setupRequired:boolean;message:string;warnings?:string[]}
export interface CurseForgeProject {id:number;name:string;summary:string;authors:string[];icon?:string;website:string;kind:CurseForgeKind|'unsupported';downloads:number;distribution:'allowed'|'disabled'|'unspecified';available:boolean}
export interface CurseForgeFile {id:number;projectId:number;name:string;displayName:string;size:number;gameVersions:string[];release:'release'|'beta'|'alpha';published:string;available:boolean;downloadable:boolean;blockedReason?:string;hashAlgorithms:string[];dependencies:{projectId:number;relationType:number}[]}
export interface CurseForgeSearchInput {query:string;kind:string;offset:number;version?:string;loader?:string;category?:'optimization'|'utility';index?:DiscoverSearchIndex}
export interface CurseForgeSearchResult {projects:CurseForgeProject[];total:number;offset:number;limit:number}
export interface CurseForgePlan {id:string;profileId:string;profileName:string;minecraft:string;loader:string;expires:string;files:{projectId:number;fileId:number;title:string;name:string;folder:'mods'|'resourcepacks'|'shaderpacks';size:number;present:boolean;hashAlgorithms:string[]}[];blockers:string[];warnings:string[];totalBytes:number}
export interface CurseForgeJob {profileId:string;state:'downloading'|'verifying'|'installing'|'successful'|'failed'|'canceled';completedBytes:number;totalBytes:number;currentFile:string;error?:string}
export interface CurseForgeRequests {
 'curseforge:help':{input:void;output:void};
 'curseforge:status':{input:void;output:CurseForgeStatus};
 'curseforge:setKey':{input:{key:string};output:CurseForgeStatus};
 'curseforge:clearKey':{input:void;output:CurseForgeStatus};
 'curseforge:search':{input:CurseForgeSearchInput;output:CurseForgeSearchResult};
 'curseforge:project':{input:{projectId:number};output:CurseForgeProject};
 'curseforge:files':{input:{projectId:number;gameVersion?:string;loader?:string};output:CurseForgeFile[]};
 'curseforge:plan':{input:{profileId:string;projectId:number;fileId:number};output:CurseForgePlan};
 'curseforge:install':{input:{profileId:string;planId:string};output:{installed:number;present:number}};
 'curseforge:cancel':{input:{profileId:string};output:void};
 'curseforge:job':{input:{profileId:string};output:CurseForgeJob|undefined};
}
