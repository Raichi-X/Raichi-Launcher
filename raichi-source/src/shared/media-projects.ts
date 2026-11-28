import type{MediaEdit,MediaSource}from'./media';
export interface VideoEdit{start:number;end:number;mute:boolean}
export interface VideoSource{ticket:string;name:string;url:string;bytes:number;width:number;height:number;duration:number;hasAudio:boolean;expires:string}
export interface VideoToolsStatus{available:boolean;version?:string;location?:string;reason?:string}
export interface VideoExportStatus{state:'idle'|'exporting'|'done'|'canceled'|'error';progress:number;message?:string;fileName?:string;bytes?:number;sha256?:string;duration?:number}
export interface MediaProjectSummary{id:string;name:string;kind:'image'|'video';sourceName:string;created:string;modified:string;width:number;height:number;duration?:number}
export interface MediaProjectLibrary{revision:string;items:MediaProjectSummary[]}
export interface ImageProjectInput{revision:string;id?:string;name:string;ticket:string;edit:MediaEdit;format:'png'|'jpeg';quality:number}
export interface VideoProjectInput{revision:string;id?:string;name:string;ticket:string;edit:VideoEdit}
export type OpenMediaProject={kind:'image';project:MediaProjectSummary;revision:string;source:MediaSource;edit:MediaEdit;format:'png'|'jpeg';quality:number}|{kind:'video';project:MediaProjectSummary;revision:string;source:VideoSource;edit:VideoEdit};
