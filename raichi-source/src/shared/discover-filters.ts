import type {Profile} from './contracts';

export const discoverModLoaders=['fabric','forge','neoforge','quilt'] as const;
type DiscoveryFocus=''|'optimization'|'utility';
let requestedFocus:DiscoveryFocus|undefined;
export function requestDiscoveryFocus(focus:DiscoveryFocus){requestedFocus=focus;}
export function takeDiscoveryFocus():DiscoveryFocus|undefined{const focus=requestedFocus;requestedFocus=undefined;return focus;}
export function filtersForProfile(profile:Pick<Profile,'version'|'loader'>|undefined){
  const loader=profile?.loader.toLowerCase()??'';
  return {version:profile?.version??'',loader:discoverModLoaders.some(value=>value===loader)?loader:''};
}

/** Build the official website route; arbitrary protocols and hosts are not accepted. */
export function curseForgeBrowseUrl(input:{kind?:string;query?:string}){
  const sections:Record<string,string>={mod:'mc-mods',modpack:'modpacks',resourcepack:'texture-packs',shader:'shaders',datapack:'data-packs'};
  const kind=input?.kind??'mod';
  if(typeof kind!=='string'||!Object.hasOwn(sections,kind)||typeof input?.query!=='string'&&input?.query!==undefined||String(input.query??'').length>160)throw Error('Choose a valid CurseForge search.');
  const section=sections[kind];
  const url=new URL('https://www.curseforge.com/minecraft/'+section);
  if(input.query?.trim())url.searchParams.set('search',input.query.trim());
  return url.href;
}
