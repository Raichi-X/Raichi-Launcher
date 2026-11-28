import type {LaunchSettings,Profile} from './contracts';

export const externalContentKinds=['mods','config','resourcepacks','shaderpacks','saves','schematics','screenshots','settings','servers'] as const;
export type ExternalContentKind=typeof externalContentKinds[number];
export type ExternalLoader='vanilla'|'fabric'|'quilt'|'forge'|'neoforge';
export type ExternalImportChoice={mode:'detect'}|{mode:'folder';name:string;version:string;loader:ExternalLoader;loaderVersion:string};
export interface ExternalImportProfile {
  id:string;name:string;version:string;loader:ExternalLoader;format:'official'|'prism'|'folder';source:string;
  settings:LaunchSettings;notes:string[];
  categories:{kind:ExternalContentKind;files:number;bytes:number;blocked?:string}[];
}
export interface ExternalImportReview {ticket:string;source:string;profiles:ExternalImportProfile[];warnings:string[]}
export interface ExternalImportInput {ticket:string;profileId:string;kinds:ExternalContentKind[];copyLaunchSettings:boolean}
export interface ExternalImportResult {profile:Profile;files:number;bytes:number;notes:string[]}
