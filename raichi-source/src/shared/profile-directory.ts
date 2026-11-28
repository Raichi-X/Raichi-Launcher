export type ProfileDirectoryMode='separate'|'copy'|'existing'|'shared';
export interface ProfileDirectoryReview{ticket:string;mode:ProfileDirectoryMode;profileName:string;source:string;destination:string;files:number;bytes:number;worlds:number;excluded:string[]}
export interface ProfileDirectoryResult{profileId:string;directory:string;message:string}
