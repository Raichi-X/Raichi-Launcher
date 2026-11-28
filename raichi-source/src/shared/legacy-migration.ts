import type {LaunchSettings,Profile} from './contracts';
export const legacyContentKinds=['mods','config','resourcepacks','shaderpacks','saves','schematics','screenshots','settings','servers'] as const;
export type LegacyContentKind=typeof legacyContentKinds[number];
export interface LegacyMigrationProfile {id:string;name:string;version:string;loader:string;source:string;settings:LaunchSettings;notes:string[];categories:{kind:LegacyContentKind;files:number;bytes:number}[]}
export interface LegacyMigrationReview {ticket:string;source:string;profiles:LegacyMigrationProfile[];warnings:string[]}
export interface LegacyMigrationInput {ticket:string;profileId:string;kinds:LegacyContentKind[];copyLaunchSettings:boolean}
export interface LegacyMigrationResult {profile:Profile;files:number;bytes:number;notes:string[]}
