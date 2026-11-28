import type{Profile}from'./contracts';
export function sharedModTarget(profile:Profile){return `${profile.version}|${profile.loader.toLowerCase()}`;}
export function sharedModTargetStorageKey(profile:Profile){return `raichi.shared-mod-target:${encodeURIComponent(profile.gameDirectory.replace(/[\\/]+$/,'').toLowerCase())}`;}
export function needsSharedModReview(profile:Profile,profiles:Profile[]|undefined){
 if(profile.loader.toLowerCase()==='vanilla')return false;
 const target=sharedModTarget(profile),key=sharedModTargetStorageKey(profile);try{const saved=window.localStorage.getItem(key);if(saved!==null)return saved!==target;}catch{/* Workspace history is the fallback when local storage is unavailable. */}
 const directory=profile.gameDirectory.replace(/[\\/]+$/,'').toLowerCase(),previous=[...(profiles??[])].filter(row=>row.gameDirectory.replace(/[\\/]+$/,'').toLowerCase()===directory&&row.lastPlayed).sort((a,b)=>String(b.lastPlayed).localeCompare(String(a.lastPlayed)))[0];return previous?sharedModTarget(previous)!==target:false;
}
export function shouldReviewLaunchMods(profile:Profile,check:{hasAnyMods:boolean},profiles:Profile[]|undefined){
 return check.hasAnyMods&&needsSharedModReview(profile,profiles);
}
