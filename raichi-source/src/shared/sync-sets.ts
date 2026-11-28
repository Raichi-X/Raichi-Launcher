export interface SyncSetDraft{name:string;sourceProfileId:string;targetProfileIds:string[];worlds:boolean;controls:boolean;prelaunch:boolean}
export interface SyncSet extends SyncSetDraft{id:string;lastRun?:{at:string;message:string}}
export interface SyncSetCatalog{revision:string;sets:SyncSet[]}
export interface SyncSetReview{ticket:string;name:string;sourceName:string;actions:{id:string;targetName:string;label:string;kind:'world'|'controls';state:'new'|'conflict'|'same';files:number;bytes:number}[];warnings:string[];expires:string}
export interface SyncSetResult{copied:number;skipped:number;backups:string[];message:string}
