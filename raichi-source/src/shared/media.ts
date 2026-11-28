export interface MediaEdit {
  /** Crop in original image pixels, before rotation and mirrors. */
  crop:{x:number;y:number;width:number;height:number};
  rotation:0|90|180|270;
  flipX:boolean;
  flipY:boolean;
  /** Marks in current output pixels. Frame changes remap them without changing source files. */
  annotations?:MediaAnnotation[];
}
export interface MediaPoint {x:number;y:number}
interface MediaMark {id:string;color:string}
export type MediaAnnotation =
  | (MediaMark & {type:'draw';width:number;points:MediaPoint[]})
  | (MediaMark & {type:'arrow'|'rectangle';width:number;from:MediaPoint;to:MediaPoint})
  | (MediaMark & {type:'text';at:MediaPoint;text:string;fontSize:number});
export interface MediaPreview {preview:string;width:number;height:number}
export interface MediaSource extends MediaPreview {ticket:string;name:string;bytes:number;expires:string}
export interface MediaExportInput {ticket:string;edit:MediaEdit;format:'png'|'jpeg';quality:number}
export interface MediaExportResult {saved:boolean;fileName?:string;width?:number;height?:number}
export const originalMediaEdit=(width:number,height:number):MediaEdit=>({crop:{x:0,y:0,width,height},rotation:0,flipX:false,flipY:false});
