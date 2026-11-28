import { useSyncExternalStore } from 'react';
import type { Workspace, Channel, RequestMap, Profile } from '../shared/contracts';
import {companionActionForRequest} from '../shared/companion-awareness';
import {activeSetup,setupRoot} from '../shared/playstyles';
export interface State { workspace?: Workspace; selected?: string; loading: boolean; error?: string; toast?: { id: number; message: string }; palette: boolean }
let state:State={loading:true,palette:false};
export const workspaceSnapshot=()=>state.workspace;
const listeners=new Set<()=>void>();
const emit=(patch:Partial<State>)=>{state={...state,...patch};for(const listener of listeners)listener();};
export const subscribe=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
export function useWorkspace(){
  const snapshot=useSyncExternalStore(subscribe,()=>state);
  const profiles=snapshot.workspace?.profiles;
  const selected=profiles?.find(row=>row.id===snapshot.selected);
  return profiles&&selected?{...snapshot,selected:activeSetup(setupRoot(selected,profiles),profiles).id}:snapshot;
}
export class RequestError extends Error {
  constructor(readonly code:string,message:string){super(message);}
}
export async function request<K extends Channel>(channel:K,input:RequestMap[K]['input']):Promise<RequestMap[K]['output']> {
  if(!window.raichi)throw new Error('Open the Raichi desktop application to use your Minecraft files.');
  const result=await window.raichi.request(channel,input);if(!result.ok)throw new RequestError(result.error.code,result.error.message);const action=companionActionForRequest(channel,input);if(action&&typeof CustomEvent!=='undefined')window.dispatchEvent(new CustomEvent('raichi:companion-action',{detail:action}));return result.value;
}
export const actions={
  async refresh(){try{const workspace=await request('workspace:get',undefined);emit({workspace,loading:false,error:undefined,selected:state.selected&&workspace.profiles.some(p=>p.id===state.selected)?state.selected:workspace.profiles.find(p=>p.id===workspace.preferences.homeProfileId)?.id??workspace.profiles.find(p=>p.favorite)?.id??workspace.profiles[0]?.id});}catch(error){emit({loading:false,error:error instanceof Error?error.message:'Could not read workspace.'});}},
  select(profile:Profile){const root=setupRoot(profile,state.workspace?.profiles??[]);emit({selected:root.id});void request('preferences:set',{homeProfileId:root.id}).catch(error=>actions.toast(error instanceof Error?error.message:'Profile selection could not be saved.'));},
  palette(value:boolean){emit({palette:value});},
  toast(message:string){const id=Date.now();emit({toast:{id,message}});setTimeout(()=>{if(state.toast?.id===id)emit({toast:undefined});},3500);},
  async run<T>(operation:()=>Promise<T>,message?:string){try{const value=await operation();if(message)actions.toast(message);return value;}catch(error){actions.toast(error instanceof Error?error.message:'Action failed.');return undefined;}}
};
