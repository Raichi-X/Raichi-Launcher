import type {Profile} from './contracts';

export type ModpackFormat='modrinth'|'curseforge'|'prism';
export type ModpackContentKind='mods'|'resourcepacks'|'shaderpacks'|'config'|'saves';
export interface ModpackReviewFile {path:string;bytes:number;mode:'required'|'optional'|'unsupported'|'override';kind:string}
export interface ModpackReview {
  ticket:string;format:ModpackFormat;name:string;version:string;loader:string;loaderVersion:string;
  summary:string;files:ModpackReviewFile[];bytes:number;warnings:string[];blockedReason?:string;
}
export interface ModpackImportInput {ticket:string;name:string;optionalPaths:string[];contentKinds?:ModpackContentKind[]}
export interface ModpackJob {id:string;state:'running'|'complete'|'canceled'|'error';stage:string;completed:number;total:number;downloadedBytes:number;totalBytes:number;error?:string;profile?:Profile}
export interface ImportedModpack {name:string;version:string;loader:string;loaderVersion:string;gameDirectory:string;folderName:string}
