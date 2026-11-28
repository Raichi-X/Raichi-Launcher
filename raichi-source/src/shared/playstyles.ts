import type {InstallPlan,Profile} from './contracts';

export const playstyles=[
  {id:'survival',label:'Vanilla / Survival',description:'A clean Vanilla setup for survival, Hardcore and multiplayer.'},
  {id:'pvp',label:'PvP',description:'Keep combat settings and mods in a dedicated setup.'},
  {id:'performance',label:'Max FPS',description:'An isolated performance setup with optional verified optimization mods.'},
  {id:'visuals',label:'Visuals',description:'Keep shaders, resource packs and visual settings in a separate setup.'},
  {id:'speedrun',label:'Speedrun',description:'Keep attempts and practice tools separate.'},
  {id:'modded',label:'Modded',description:'A dedicated folder for a mod collection or pack.'},
  {id:'building',label:'Building / Creative',description:'Keep creative worlds, schematics and visual settings together.'},
  {id:'custom',label:'Custom',description:'A separate setup you can configure from scratch.'},
] as const;

export type PlaystyleCategory=typeof playstyles[number]['id'];
export const playstyleId=(value:unknown):value is PlaystyleCategory=>playstyles.some(style=>style.id===value);
export const playstyleLabel=(id:PlaystyleCategory)=>playstyles.find(style=>style.id===id)?.label??'Custom';
export interface PlaystyleMembership {
  parentId:string;
  category:PlaystyleCategory;
  recipe?:{id:string;revision:number;state:'pending'|'installed'};
}

export interface PlaystyleCreateInput {
  parentId:string;
  category:PlaystyleCategory;
  name:string;
  playerName:string;
  shareKeybinds:boolean;
  useRecipe:boolean;
}
export interface PlaystyleInstallReview {ticket:string;plan:InstallPlan}

export function setupRoot(profile:Profile,profiles:readonly Profile[]){
  return profiles.find(row=>row.id===profile.playstyle?.parentId)??profile;
}
export function activeSetup(root:Profile,profiles:readonly Profile[]){
  return profiles.find(row=>row.id===root.activePlaystyleId&&row.playstyle?.parentId===root.id&&row.playstyle.recipe?.state!=='pending')??root;
}
