export interface WindowResolution {width:number;height:number}
export interface WindowRatio {width:number;height:number}
export const WINDOW_BOUNDS={minWidth:640,maxWidth:7680,minHeight:480,maxHeight:4320} as const;
export function windowRatio(width:number,height:number):WindowRatio|undefined{
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<WINDOW_BOUNDS.minWidth||width>WINDOW_BOUNDS.maxWidth||height<WINDOW_BOUNDS.minHeight||height>WINDOW_BOUNDS.maxHeight)return;
  let a=width,b=height;while(b){const rest=a%b;a=b;b=rest;}
  return {width:width/a,height:height/a};
}
/** Retains the captured ratio; rounded output never becomes the next ratio. */
export function lockedWindowSize(ratio:WindowRatio,axis:'width'|'height',requested:number):WindowResolution{
  if(!ratio||!Number.isInteger(ratio.width)||!Number.isInteger(ratio.height)||ratio.width<1||ratio.height<1||ratio.width>7680||ratio.height>4320||!['width','height'].includes(axis)||!Number.isFinite(requested))throw Error('Choose a valid window ratio and size.');
  const {minWidth,maxWidth,minHeight,maxHeight}=WINDOW_BOUNDS;
  if(axis==='width'){
    const minimum=Math.max(minWidth,Math.ceil(minHeight*ratio.width/ratio.height)),maximum=Math.min(maxWidth,Math.floor(maxHeight*ratio.width/ratio.height));if(minimum>maximum)throw Error('This ratio cannot fit a supported Minecraft window.');
    const width=Math.min(maximum,Math.max(minimum,Math.round(requested)));return {width,height:Math.round(width*ratio.height/ratio.width)};
  }
  const minimum=Math.max(minHeight,Math.ceil(minWidth*ratio.height/ratio.width)),maximum=Math.min(maxHeight,Math.floor(maxWidth*ratio.height/ratio.width));if(minimum>maximum)throw Error('This ratio cannot fit a supported Minecraft window.');
  const height=Math.min(maximum,Math.max(minimum,Math.round(requested)));return {width:Math.round(height*ratio.width/ratio.height),height};
}
