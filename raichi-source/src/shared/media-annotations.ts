import type {MediaAnnotation,MediaEdit,MediaPoint} from './media';

export const MEDIA_MARK_LIMIT=64,MEDIA_PATH_LIMIT=512,MEDIA_POINT_LIMIT=8192,MEDIA_HISTORY_LIMIT=50;
export function validateMediaAnnotations(value:unknown):MediaAnnotation[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>MEDIA_MARK_LIMIT)throw Error('Use at most 64 annotations per screenshot.');
  const ids=new Set<string>();let points=0;
  const point=(v:unknown):MediaPoint=>{const p=v as MediaPoint;if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>65536||Math.abs(p.y)>65536)throw Error('An annotation is outside the supported image area.');return{x:p.x,y:p.y};};
  return value.map(v=>{
    const a=v as MediaAnnotation;
    if(!a||typeof a.id!=='string'||!/^[\w-]{1,64}$/.test(a.id)||ids.has(a.id)||typeof a.color!=='string'||!/^#[\da-f]{6}$/i.test(a.color))throw Error('Choose a valid annotation and color.');
    ids.add(a.id);const base={id:a.id,color:a.color};
    if(a.type==='text'){
      if(typeof a.text!=='string'||!a.text.trim()||a.text.length>280||a.text.split('\n').length>4||/[\x00-\x08\x0b-\x1f\x7f]/.test(a.text)||!Number.isFinite(a.fontSize)||a.fontSize<8||a.fontSize>160)throw Error('Use up to 280 text characters, four lines and a size from 8 to 160.');
      return{...base,type:'text',at:point(a.at),text:a.text,fontSize:a.fontSize};
    }
    if(!Number.isFinite(a.width)||a.width<1||a.width>64)throw Error('Choose an annotation width from 1 to 64.');
    if(a.type==='draw'){
      if(!Array.isArray(a.points)||a.points.length<1||a.points.length>MEDIA_PATH_LIMIT||(points+=a.points.length)>MEDIA_POINT_LIMIT)throw Error('Use shorter drawing strokes or undo a previous stroke.');
      return{...base,type:'draw',width:a.width,points:a.points.map(point)};
    }
    if(a.type==='arrow'||a.type==='rectangle')return{...base,type:a.type,width:a.width,from:point(a.from),to:point(a.to)};
    throw Error('Choose Draw, Arrow, Rectangle or Text.');
  });
}
export const mediaOutputSize=(e:MediaEdit)=>({width:e.rotation%180?e.crop.height:e.crop.width,height:e.rotation%180?e.crop.width:e.crop.height});
function sourcePoint(p:MediaPoint,e:MediaEdit):MediaPoint{
  const {width:w,height:h}=mediaOutputSize(e);let x=e.flipX?w-p.x:p.x,y=e.flipY?h-p.y:p.y;
  if(e.rotation===90)[x,y]=[y,e.crop.height-x];else if(e.rotation===180)[x,y]=[e.crop.width-x,e.crop.height-y];else if(e.rotation===270)[x,y]=[e.crop.width-y,x];
  return{x:x+e.crop.x,y:y+e.crop.y};
}
function outputPoint(p:MediaPoint,e:MediaEdit):MediaPoint{
  let x=p.x-e.crop.x,y=p.y-e.crop.y;
  if(e.rotation===90)[x,y]=[e.crop.height-y,x];else if(e.rotation===180)[x,y]=[e.crop.width-x,e.crop.height-y];else if(e.rotation===270)[x,y]=[y,e.crop.width-x];
  const {width,height}=mediaOutputSize(e);return{x:e.flipX?width-x:x,y:e.flipY?height-y:y};
}
/** Text stays upright; its anchor, like every other mark, follows the selected image frame. */
export function remapMediaAnnotations(old:MediaEdit,next:MediaEdit):MediaAnnotation[]{
  const map=(p:MediaPoint)=>outputPoint(sourcePoint(p,old),next);
  return(old.annotations??[]).map(a=>a.type==='draw'?{...a,points:a.points.map(map)}:a.type==='text'?{...a,at:map(a.at)}:{...a,from:map(a.from),to:map(a.to)});
}
export interface MediaHistory {past:MediaEdit[];present:MediaEdit;future:MediaEdit[]}
export const mediaHistory=(edit:MediaEdit):MediaHistory=>({past:[],present:edit,future:[]});
export function commitMediaEdit(h:MediaHistory,next:MediaEdit):MediaHistory{
  if(JSON.stringify(h.present)===JSON.stringify(next))return h;
  return{past:[...h.past,h.present].slice(-MEDIA_HISTORY_LIMIT),present:next,future:[]};
}
export function undoMediaEdit(h:MediaHistory):MediaHistory{return h.past.length?{past:h.past.slice(0,-1),present:h.past[h.past.length-1],future:[h.present,...h.future].slice(0,MEDIA_HISTORY_LIMIT)}:h;}
export function redoMediaEdit(h:MediaHistory):MediaHistory{return h.future.length?{past:[...h.past,h.present].slice(-MEDIA_HISTORY_LIMIT),present:h.future[0],future:h.future.slice(1)}:h;}

/** Self contained so the isolated export renderer can use exactly the preview's painter. Text is data, never markup. */
export function paintMediaAnnotations(ctx:CanvasRenderingContext2D,items:MediaAnnotation[]){
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.lineCap='round';ctx.lineJoin='round';
  for(const a of items){
    ctx.strokeStyle=a.color;ctx.fillStyle=a.color;
    if(a.type==='text'){
      ctx.font=`600 ${a.fontSize}px Arial, sans-serif`;ctx.textAlign='left';ctx.textBaseline='top';
      a.text.split('\n').forEach((line,i)=>ctx.fillText(line.replaceAll('\t','    '),a.at.x,a.at.y+i*a.fontSize*1.25));continue;
    }
    ctx.lineWidth=a.width;ctx.beginPath();
    if(a.type==='draw'){
      if(a.points.length===1){ctx.arc(a.points[0].x,a.points[0].y,a.width/2,0,Math.PI*2);ctx.fill();continue;}
      ctx.moveTo(a.points[0].x,a.points[0].y);for(const p of a.points.slice(1))ctx.lineTo(p.x,p.y);ctx.stroke();continue;
    }
    if(a.type==='rectangle'){ctx.strokeRect(a.from.x,a.from.y,a.to.x-a.from.x,a.to.y-a.from.y);continue;}
    ctx.moveTo(a.from.x,a.from.y);ctx.lineTo(a.to.x,a.to.y);ctx.stroke();
    const angle=Math.atan2(a.to.y-a.from.y,a.to.x-a.from.x),length=Math.min(Math.hypot(a.to.x-a.from.x,a.to.y-a.from.y)*0.4,Math.max(12,a.width*4));
    ctx.beginPath();ctx.moveTo(a.to.x,a.to.y);ctx.lineTo(a.to.x-length*Math.cos(angle-Math.PI/6),a.to.y-length*Math.sin(angle-Math.PI/6));ctx.lineTo(a.to.x-length*Math.cos(angle+Math.PI/6),a.to.y-length*Math.sin(angle+Math.PI/6));ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
