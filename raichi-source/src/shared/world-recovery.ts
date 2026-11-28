export interface RecoveryReview {ticket:string;kind:'world'|'datapack';name:string;worldName:string;files:number;bytes:number;wasEnabled?:boolean}
export interface RecoveryEntry {id:string;name:string;removedAt:string;files:number;bytes:number;state:'ready'|'attention';canRestore:boolean;message?:string}
export interface RecoveryList {revision:string;entries:RecoveryEntry[];warnings:string[]}
export interface RecoveryResult {id:string;name:string;restoredName?:string;message:string;attention?:boolean}
