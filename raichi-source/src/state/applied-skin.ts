import {useCallback,useSyncExternalStore} from 'react';
import type {Profile} from '../shared/contracts';
import {appliedSkinBinding} from '../shared/applied-skin';
import {request} from './workspace';
import {createAppliedSkinStore,type AppliedSkinKey} from './applied-skin-store';

const store=createAppliedSkinStore({
 read:key=>request('skins:applied',{profileId:key.profileId}),
 listen:listener=>{
  const stop=window.raichi?.onWorkspaceChanged(listener);const focus=()=>listener();window.addEventListener('focus',focus);
  return()=>{stop?.();window.removeEventListener('focus',focus);};
 }
});
export function useAppliedSkin(profile:Pick<Profile,'id'|'gameDirectory'>|undefined){
 const binding=profile?appliedSkinBinding(profile):'',profileId=profile?.id;
 const key:AppliedSkinKey|undefined=profileId?{profileId,binding}:undefined;
 const subscribe=useCallback((listener:()=>void)=>store.subscribe(key,listener),[profileId,binding]);
 const snapshot=useCallback(()=>store.snapshot(key),[profileId,binding]);
 const state=useSyncExternalStore(subscribe,snapshot,snapshot);
 const refresh=useCallback(()=>key?store.refresh(key):Promise.resolve(),[profileId,binding]);
 return {...state,skin:state.snapshot?.enabled?state.snapshot.skin:undefined,refresh};
}
