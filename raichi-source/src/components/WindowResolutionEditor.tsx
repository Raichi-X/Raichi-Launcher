import {useEffect,useRef,useState} from 'react';
import {Toggle} from './ui';
import {lockedWindowSize,windowRatio,WINDOW_BOUNDS,type WindowRatio,type WindowResolution} from '../shared/window-resolution';

/** The lock is an editing aid. Only actual pixel dimensions are saved to Minecraft. */
export function WindowResolutionEditor({value,onChange}:{value:WindowResolution;onChange:(value:WindowResolution)=>void}){
  const [locked,setLocked]=useState<WindowRatio>(),[draft,setDraft]=useState({width:String(value.width),height:String(value.height)});
  const submitted=useRef<WindowResolution|null>(null);
  useEffect(()=>{
    const own=submitted.current?.width===value.width&&submitted.current?.height===value.height;submitted.current=null;
    setDraft({width:String(value.width),height:String(value.height)});
    // Preset/profile changes establish their own proportions instead of being forced
    // into the previously edited ratio. A default-size preset also releases the lock.
    if(!own&&locked)setLocked(windowRatio(value.width,value.height));
  },[value.width,value.height]);
  const commit=(next:WindowResolution)=>{submitted.current=next;onChange(next);};
  function edit(axis:'width'|'height',raw:string){
    setDraft(current=>({...current,[axis]:raw}));const number=Number(raw);
    if(!locked){commit({...value,[axis]:number});return;}
    // Keep incomplete numeric typing visible. Snap only when focus leaves the field,
    // so typing 1920 does not jump to a minimum size after the first digit.
    if(!/^\d+$/.test(raw)||!Number.isSafeInteger(number)||number<1)return;
    const next=lockedWindowSize(locked,axis,number);if(next[axis]===number)commit(next);
  }
  function finish(axis:'width'|'height'){
    if(!locked)return;const raw=draft[axis],number=Number(raw);
    if(!/^\d+$/.test(raw)||!Number.isSafeInteger(number)){setDraft({width:String(value.width),height:String(value.height)});return;}
    if(number===0){setLocked(undefined);commit({width:0,height:0});return;}
    const next=lockedWindowSize(locked,axis,number);setDraft({width:String(next.width),height:String(next.height)});commit(next);
  }
  const available=windowRatio(value.width,value.height);
  return <div className="window-resolution-editor"><div className="field-pair"><label className="field-label">Window width<input type="number" min={0} max={WINDOW_BOUNDS.maxWidth} step={1} value={draft.width} onChange={event=>edit('width',event.target.value)} onBlur={()=>finish('width')}/></label><label className="field-label">Window height<input type="number" min={0} max={WINDOW_BOUNDS.maxHeight} step={1} value={draft.height} onChange={event=>edit('height',event.target.value)} onBlur={()=>finish('height')}/></label></div><Toggle label="Lock aspect ratio" value={!!locked} disabled={!available&&!locked} description={locked?`${locked.width}:${locked.height} · Editing either size adjusts the other. Values fit Minecraft's supported window limits.`:'Choose a window size to keep its proportions while editing. The Minecraft default leaves dimensions unlocked.'} onChange={enabled=>setLocked(enabled?available:undefined)}/></div>;
}
