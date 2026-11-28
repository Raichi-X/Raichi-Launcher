import type { Workspace } from './contracts';

/** Offline names are existing local identities, independent of setup titles. */
export function playerName(value:unknown):string|undefined {
  if(typeof value!=='string')return undefined;
  const clean=value.trim();return /^[A-Za-z0-9_]{3,16}$/.test(clean)?clean:undefined;
}

/** Shared by profile creation in React and its desktop fallback. Never invents an account. */
export function defaultPlayerIdentity(workspace:Pick<Workspace,'profiles'|'preferences'>|undefined,selectedProfileId?:string):string {
  if(!workspace)return '';
  for(const id of [selectedProfileId,workspace.preferences.homeProfileId]){
    const selected=workspace.profiles.find(profile=>profile.id===id);
    const name=playerName(selected?.launch?.playerName);if(name)return name;
  }
  const valid=workspace.profiles.map((profile,index)=>({profile,index,name:playerName(profile.launch?.playerName)})).filter(row=>row.name);
  // Old previews seeded this generic identity. Prefer a user's named account
  // when recovering a default, while still honoring an explicitly selected one.
  const personal=valid.filter(row=>row.name!.toLowerCase()!=='raichiplayer');
  const candidates=personal.length?personal:valid;
  candidates.sort((a,b)=>{
    const recent=(value:string|undefined)=>{const time=Date.parse(value??'');return Number.isFinite(time)?time:0;};
    return recent(b.profile.lastPlayed)-recent(a.profile.lastPlayed)||(a.profile.priority??Number.MAX_SAFE_INTEGER)-(b.profile.priority??Number.MAX_SAFE_INTEGER)||a.index-b.index;
  });
  return candidates[0]?.name??'';
}
