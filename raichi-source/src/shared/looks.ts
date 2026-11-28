export type LookCape='NONE'|'AURORA'|'EMBER'|'GLACIER'|'ECLIPSE';
export interface SavedLook {id:string;name:string;model:'classic'|'slim';cape:LookCape;favorite:boolean;created:string;preview:string}
export interface LookLibrary {revision:string;looks:SavedLook[]}
export interface LookHistory {profileId:string;entries:{id:string;name:string;created:string}[]}
export interface LookApplyResult {historyId:string;profileId:string;message:string}
