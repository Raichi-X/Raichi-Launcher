import type {AppliedSkinSnapshot} from '../shared/contracts';

export interface AppliedSkinKey {profileId:string;binding:string}
export interface AppliedSkinState {phase:'idle'|'loading'|'ready'|'error';snapshot?:AppliedSkinSnapshot;refreshing:boolean;error?:string}
export interface AppliedSkinPort {
 read(key:AppliedSkinKey,signal:AbortSignal):Promise<AppliedSkinSnapshot>;
 listen(listener:()=>void):()=>void;
}
type Listener=()=>void;
interface Entry {key:AppliedSkinKey;state:AppliedSkinState;listeners:Set<Listener>;generation:number;scheduled:boolean;request?:{generation:number;controller:AbortController;promise:Promise<void>};touched:number}
const empty:AppliedSkinState=Object.freeze({phase:'idle',refreshing:false});
export const appliedSkinKey=(key:AppliedSkinKey)=>JSON.stringify([key.profileId,key.binding]);

export function validateAppliedSkinSnapshot(key:AppliedSkinKey,snapshot:AppliedSkinSnapshot){
 if(snapshot.profileId!==key.profileId||snapshot.binding!==key.binding)throw Error('The applied appearance belongs to another profile folder.');
 if(typeof snapshot.enabled!=='boolean'||typeof snapshot.revision!=='string'||!snapshot.revision||snapshot.revision.length>256||!['classic','slim'].includes(snapshot.model)||!['profile','singleplayer','servers','global'].includes(snapshot.target)||!Array.isArray(snapshot.serverAddresses)||snapshot.serverAddresses.some(value=>typeof value!=='string'))throw Error('The committed appearance could not be verified.');
 if(snapshot.enabled){
  if(snapshot.source!=='local-override'||!snapshot.skin||snapshot.skin.model!==snapshot.model||typeof snapshot.skin.preview!=='string'||snapshot.skin.preview.length>6_000_000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(snapshot.skin.preview))throw Error('The applied skin image could not be verified.');
 }else if(snapshot.source!=='none'||snapshot.skin)throw Error('The cleared appearance still contains a local skin.');
}

/** Shares committed images across surfaces. Library selection never enters this store. */
export function createAppliedSkinStore(port:AppliedSkinPort,maxCachedEntries=32){
 const entries=new Map<string,Entry>();let stopListening:(()=>void)|undefined,closed=false;
 const entryFor=(key:AppliedSkinKey)=>{const id=appliedSkinKey(key);let entry=entries.get(id);if(!entry){entry={key:{...key},state:empty,listeners:new Set(),generation:0,scheduled:false,touched:Date.now()};entries.set(id,entry);}entry.touched=Date.now();return entry;};
 const emit=(entry:Entry,state:AppliedSkinState)=>{entry.state=state;for(const listener of entry.listeners)listener();};
 const prune=()=>{if(entries.size<=maxCachedEntries)return;for(const[id,entry]of [...entries].sort((a,b)=>a[1].touched-b[1].touched)){if(entries.size<=maxCachedEntries)break;if(entry.listeners.size)continue;entry.generation++;entry.request?.controller.abort();entries.delete(id);}};
 const refresh=(key:AppliedSkinKey):Promise<void>=>{
  if(closed)return Promise.resolve();const entry=entryFor(key);if(entry.request)return entry.request.promise;
  const generation=++entry.generation,controller=new AbortController();emit(entry,{...entry.state,phase:'loading',refreshing:true,error:undefined});
  const promise=Promise.resolve().then(()=>port.read(entry.key,controller.signal)).then(snapshot=>{
   if(closed||controller.signal.aborted||generation!==entry.generation)return;validateAppliedSkinSnapshot(entry.key,snapshot);
   const stable=entry.state.snapshot?.revision===snapshot.revision?entry.state.snapshot:snapshot;
   emit(entry,{phase:'ready',snapshot:stable,refreshing:false});
  }).catch(error=>{if(closed||controller.signal.aborted||generation!==entry.generation)return;emit(entry,{phase:'error',snapshot:entry.state.snapshot,error:error instanceof Error?error.message:'The applied appearance could not be read.',refreshing:false});}).finally(()=>{if(entry.request?.generation===generation)entry.request=undefined;});
  entry.request={generation,controller,promise};return promise;
 };
 const invalidate=(entry:Entry)=>{entry.generation++;entry.request?.controller.abort();entry.request=undefined;if(entry.scheduled||!entry.listeners.size)return;entry.scheduled=true;queueMicrotask(()=>{entry.scheduled=false;if(!closed&&entry.listeners.size)void refresh(entry.key);});};
 const stopIfUnused=()=>{if([...entries.values()].some(entry=>entry.listeners.size))return;stopListening?.();stopListening=undefined;};
 return {
  snapshot(key:AppliedSkinKey|undefined):AppliedSkinState{return key?entryFor(key).state:empty;},
  subscribe(key:AppliedSkinKey|undefined,listener:Listener){
   if(!key||closed)return()=>{};const entry=entryFor(key),first=entry.listeners.size===0;entry.listeners.add(listener);
   stopListening??=port.listen(()=>{for(const current of entries.values())invalidate(current);});if(first)invalidate(entry);prune();let live=true;
   return()=>{if(!live)return;live=false;entry.listeners.delete(listener);if(!entry.listeners.size){entry.generation++;entry.request?.controller.abort();entry.request=undefined;entry.state=empty;}stopIfUnused();prune();};
  },
  refresh,
  revalidateObserved(){for(const entry of entries.values())if(entry.listeners.size)invalidate(entry);},
  dispose(){closed=true;stopListening?.();stopListening=undefined;for(const entry of entries.values()){entry.generation++;entry.request?.controller.abort();entry.listeners.clear();}entries.clear();},
  debug(){return{cachedEntries:entries.size,subscribers:[...entries.values()].reduce((n,e)=>n+e.listeners.size,0),requests:[...entries.values()].filter(e=>e.request).length,listening:!!stopListening};}
 };
}
