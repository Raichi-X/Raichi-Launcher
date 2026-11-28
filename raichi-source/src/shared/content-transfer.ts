import type {DownloadJob,InstallPlan} from './contracts';
export type TransferKind='mods'|'resourcepacks'|'shaderpacks';
export type ContentTransferInput = {targetProfileId:string;kinds:TransferKind[]} & (
  {sourceProfileId:string;source?:never} | {source:'previous';sourceProfileId?:never}
);
export interface ContentTransferReview {
  ticket:string;sourceName:string;targetName:string;targetVersion:string;targetLoader:string;expires:string;
  plan?:InstallPlan;
  selected:{file:string;title:string;kind:TransferKind;version:string;changedRelease:boolean}[];
  omitted:{file:string;reason:string}[];
  warnings:string[];
}
export interface ContentTransferRequests {
 'contentTransfer:review':{input:ContentTransferInput;output:ContentTransferReview};
 'contentTransfer:apply':{input:{ticket:string};output:DownloadJob};
 'contentTransfer:close':{input:{ticket:string};output:void};
}
