import {nativeImage,type NativeImage} from 'electron';
import {promises as fs,type Stats} from 'node:fs';
import type {FileHandle} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Repository} from './repository';
import type {MediaEdit,MediaExportInput,MediaExportResult,MediaPreview,MediaSource} from '../src/shared/media';
import {validateMediaAnnotations} from '../src/shared/media-annotations';
import {MediaAnnotationRenderer} from './media-annotation-renderer';

const MAX_BYTES=40_000_000,MAX_PIXELS=24_000_000,MAX_EDGE=16384,TTL=20*60*1000;
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const same=(a:Stats,b:Stats)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
async function readBounded(handle:FileHandle,stat:Stats){
  if(!stat.isFile()||stat.size<24||stat.size>MAX_BYTES)throw Error('Choose a regular PNG or JPEG screenshot up to 40 MB.');
  // An actively replaced or growing file must not turn readFile into an unbounded allocation.
  const output=Buffer.allocUnsafe(stat.size+1);let offset=0;
  while(offset<output.length){const {bytesRead}=await handle.read(output,offset,output.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset!==stat.size||!same(await handle.stat(),stat))throw Error('This screenshot changed. Reopen it before editing.');return output.subarray(0,offset);
}
function dimensions(width:number,height:number){if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>MAX_EDGE||height>MAX_EDGE||width*height>MAX_PIXELS)throw Error('This image is too large to edit. Use an image up to 24 million pixels and 16,384 pixels per side.');return {width,height};}
/** Check encoded dimensions before native decoding can allocate a bitmap. */
export function mediaDimensions(bytes:Buffer){
  if(bytes.length<24||bytes.length>MAX_BYTES)throw Error('Choose a PNG or JPEG screenshot up to 40 MB.');
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){if(bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR')throw Error('This PNG header cannot be read.');return dimensions(bytes.readUInt32BE(16),bytes.readUInt32BE(20));}
  if(bytes[0]===0xff&&bytes[1]===0xd8){
    let offset=2;
    while(offset+3<bytes.length){
      if(bytes[offset++]!==0xff)throw Error('This JPEG header cannot be read.');
      while(bytes[offset]===0xff)offset++;
      const marker=bytes[offset++];if(marker===0xd9||marker===0xda)break;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(offset+2>bytes.length)break;const length=bytes.readUInt16BE(offset);if(length<2||offset+length>bytes.length)break;
      if([0xc0,0xc1,0xc2].includes(marker)){if(length<8)break;return dimensions(bytes.readUInt16BE(offset+5),bytes.readUInt16BE(offset+3));}
      offset+=length;
    }
    throw Error('This JPEG header cannot be read.');
  }
  throw Error('Editing supports PNG and JPEG screenshots. This image can still be viewed in the library.');
}
export function validateMediaEdit(value:unknown,width:number,height:number):MediaEdit{
  const edit=value as MediaEdit,crop=edit?.crop;
  if(!crop||![crop.x,crop.y,crop.width,crop.height].every(Number.isSafeInteger)||crop.x<0||crop.y<0||crop.width<1||crop.height<1||crop.x+crop.width>width||crop.y+crop.height>height||![0,90,180,270].includes(edit.rotation)||typeof edit.flipX!=='boolean'||typeof edit.flipY!=='boolean')throw Error('Choose a crop inside the original image.');
  const annotations=validateMediaAnnotations(edit.annotations);
  return {crop:{x:crop.x,y:crop.y,width:crop.width,height:crop.height},rotation:edit.rotation,flipX:edit.flipX,flipY:edit.flipY,...(annotations.length?{annotations}:{})};
}
/** Reorders whole platform-native pixels; channel order and alpha stay untouched. */
export function transformMediaPixels(bytes:Buffer,width:number,height:number,edit:MediaEdit){
  dimensions(width,height);validateMediaEdit(edit,width,height);if(bytes.length!==width*height*4)throw Error('The screenshot bitmap could not be read.');
  const c=edit.crop,w=edit.rotation%180?c.height:c.width,h=edit.rotation%180?c.width:c.height,out=Buffer.alloc(w*h*4);
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    let dx=x,dy=y;
    if(edit.rotation===90){dx=c.height-1-y;dy=x;}else if(edit.rotation===180){dx=c.width-1-x;dy=c.height-1-y;}else if(edit.rotation===270){dx=y;dy=c.width-1-x;}
    if(edit.flipX)dx=w-1-dx;if(edit.flipY)dy=h-1-dy;
    const src=((y+c.y)*width+x+c.x)*4;bytes.copy(out,(dy*w+dx)*4,src,src+4);
  }
  return {bytes:out,width:w,height:h};
}
interface Ticket {id:string;profileId:string;name:string;file:string;root:string;identity:Stats;hash:string;width:number;height:number;expires:number;owned?:boolean}
export interface MediaDialogs {saveImage(name:string,format:'png'|'jpeg'):Promise<string|undefined>}
export class MediaService {
  private annotations=new MediaAnnotationRenderer();
  private tickets=new Map<string,Ticket>();private exporting=new Set<string>();private closed=false;private opening=0;
  constructor(private repository:Pick<Repository,'contentFolder'>,private dialogs:MediaDialogs,private now=()=>Date.now()){}
  private prune(){for(const [id,row]of this.tickets)if(row.expires<=this.now()&&!this.exporting.has(id))this.tickets.delete(id);}
  private ticket(id:unknown){this.prune();if(this.closed||typeof id!=='string'||!this.tickets.has(id))throw Error('This image editing session expired. Reopen the screenshot.');return this.tickets.get(id)!;}
  private async root(folder:string){const resolved=path.resolve(folder),info=await fs.lstat(resolved);if(!info.isDirectory())throw Error('The screenshots folder is unavailable.');const real=await fs.realpath(resolved);return {resolved,real};}
  private async read(row:Ticket){
    const current=await this.root(row.owned?path.dirname(row.file):this.repository.contentFolder(row.profileId,'screenshots'));if(current.real.toLowerCase()!==row.root.toLowerCase()||!row.owned&&path.join(current.resolved,row.name).toLowerCase()!==row.file.toLowerCase())throw Error('This screenshot folder changed. Reopen the image.');
    const stat=await fs.lstat(row.file);if(!stat.isFile()||stat.isSymbolicLink()||!same(stat,row.identity))throw Error('This screenshot changed. Reopen it before editing.');
    const handle=await fs.open(row.file,'r');try{if(!same(await handle.stat(),stat))throw Error('This screenshot changed. Reopen it before editing.');const bytes=await readBounded(handle,stat);if(digest(bytes)!==row.hash)throw Error('This screenshot changed. Reopen it before editing.');return bytes;}finally{await handle.close();}
  }
  private decode(bytes:Buffer){const expected=mediaDimensions(bytes),image=nativeImage.createFromBuffer(bytes,{scaleFactor:1}),actual=image.getSize();if(image.isEmpty()||actual.width!==expected.width||actual.height!==expected.height)throw Error('This screenshot could not be decoded.');return image;}
  private view(image:NativeImage):MediaPreview{const {width,height}=image.getSize(),factor=Math.min(1,1600/width,1000/height);const preview=factor<1?image.resize({width:Math.max(1,Math.round(width*factor)),height:Math.max(1,Math.round(height*factor)),quality:'good'}):image;return {preview:preview.toDataURL(),width,height};}
  private async edited(bytes:Buffer,value:unknown){const image=this.decode(bytes),{width,height}=image.getSize(),edit=validateMediaEdit(value,width,height),out=transformMediaPixels(image.toBitmap(),width,height,edit),base=nativeImage.createFromBitmap(out.bytes,{width:out.width,height:out.height,scaleFactor:1});return edit.annotations?.length?this.annotations.flatten(base,edit.annotations):base;}
  async open(input:{profileId:string;id:string}):Promise<MediaSource>{
    this.prune();if(this.closed)throw Error('The image editor is closing.');if(typeof input?.profileId!=='string'||typeof input?.id!=='string'||input.id.length>240||input.id!==path.basename(input.id)||/[\\/:\x00-\x1f]/.test(input.id)||! /\.(png|jpe?g)$/i.test(input.id))throw Error('Choose a PNG or JPEG screenshot from this profile.');
    if(this.tickets.size+this.opening>=8)throw Error('Close another screenshot editor before opening a new one.');
    this.opening++;try{
    const root=await this.root(this.repository.contentFolder(input.profileId,'screenshots')),file=path.join(root.resolved,input.id),stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX_BYTES||stat.size<24)throw Error('Choose a regular PNG or JPEG screenshot up to 40 MB.');
    const handle=await fs.open(file,'r');let bytes:Buffer;try{if(!same(await handle.stat(),stat))throw Error('This screenshot changed. Open it again.');bytes=await readBounded(handle,stat);}finally{await handle.close();}
    const image=this.decode(bytes),size=image.getSize(),id=randomUUID(),expires=this.now()+TTL;
    if(this.closed)throw Error('The image editor is closing.');this.tickets.set(id,{id,profileId:input.profileId,name:input.id,file,root:root.real,identity:stat,hash:digest(bytes),...size,expires});
    return {ticket:id,name:input.id,bytes:bytes.length,expires:new Date(expires).toISOString(),...this.view(image)};
    }finally{this.opening--;}
  }
  async preview(input:{ticket:string;edit:MediaEdit}):Promise<MediaPreview>{const row=this.ticket(input?.ticket);return this.view(await this.edited(await this.read(row),input?.edit));}
  async projectSnapshot(ticket:string){const row=this.ticket(ticket);return{bytes:await this.read(row),name:row.name,width:row.width,height:row.height,sha256:row.hash};}
  async openSnapshot(file:string,name:string):Promise<MediaSource>{this.prune();if(this.closed||this.tickets.size+this.opening>=8)throw Error('Close another screenshot editor first.');this.opening++;try{const root=await this.root(path.dirname(file)),stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('The saved image source changed.');const handle=await fs.open(file,'r');let bytes:Buffer;try{if(!same(await handle.stat(),stat))throw Error('The saved image source changed.');bytes=await readBounded(handle,stat);}finally{await handle.close();}const image=this.decode(bytes),size=image.getSize(),id=randomUUID(),expires=this.now()+TTL;this.tickets.set(id,{id,profileId:'',name,file,root:root.real,identity:stat,hash:digest(bytes),...size,expires,owned:true});return{ticket:id,name,bytes:bytes.length,expires:new Date(expires).toISOString(),...this.view(image)};}finally{this.opening--;}}
  async export(input:MediaExportInput):Promise<MediaExportResult>{
    const row=this.ticket(input?.ticket);if(this.exporting.has(row.id))throw Error('An export for this image is already open.');if(!['png','jpeg'].includes(input?.format)||!Number.isInteger(input?.quality)||input.quality<1||input.quality>100)throw Error('Choose PNG or JPEG and a quality from 1 to 100.');
    const edit=validateMediaEdit(input.edit,row.width,row.height);this.exporting.add(row.id);
    try{
      // Choose the path first. Cancellation performs no decode or file writes.
      const destination=await this.dialogs.saveImage(`${path.parse(row.name).name}-edited.${input.format==='png'?'png':'jpg'}`,input.format);if(!destination)return {saved:false};
      if(typeof destination!=='string'||!path.isAbsolute(destination)||/[<>:"|?*\x00-\x1f]/.test(path.basename(destination))||! (input.format==='png'?/\.png$/i:/\.jpe?g$/i).test(destination))throw Error('Choose a new image filename with the selected format.');
      const parent=path.dirname(destination),parentInfo=await fs.lstat(parent);if(!parentInfo.isDirectory()||parentInfo.isSymbolicLink())throw Error('Choose a regular folder for this export.');const realParent=await fs.realpath(parent);
      if(path.join(realParent,path.basename(destination)).toLowerCase()===path.join(row.root,row.name).toLowerCase())throw Error('Choose a new filename. Your original screenshot is always preserved.');
      const image=await this.edited(await this.read(row),edit),output=input.format==='png'?image.toPNG():image.toJPEG(input.quality);if(this.closed)throw Error('The image editor is closing.');
      const currentParent=await fs.lstat(parent);if(!same(currentParent,parentInfo)||(await fs.realpath(parent)).toLowerCase()!==realParent.toLowerCase())throw Error('The export folder changed. Choose it again.');
      let handle;try{handle=await fs.open(destination,'wx',0o600);}catch(error:any){if(error?.code==='EEXIST')throw Error('That filename already exists. Choose another name to preserve it.');throw error;}
      const created=await handle.stat();let success=false;try{await handle.writeFile(output);await handle.sync();success=true;}finally{await handle.close();if(!success){const current=await fs.lstat(destination).catch(()=>undefined);if(current&&current.dev===created.dev&&current.ino===created.ino)await fs.unlink(destination);}}
      return {saved:true,fileName:path.basename(destination),...image.getSize()};
    }finally{this.exporting.delete(row.id);}
  }
  release(id:string){if(typeof id!=='string')throw Error('Invalid image session.');if(!this.exporting.has(id))this.tickets.delete(id);}
  close(){this.closed=true;this.tickets.clear();this.annotations.close();}
}
