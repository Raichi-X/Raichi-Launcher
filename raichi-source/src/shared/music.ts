export interface MusicSettings {volume:number;shuffle:boolean;repeat:'off'|'all'|'one'}
export interface MusicTrack {id:string;name:string;kind:'local'|'radio';url:string;bytes?:number}
export interface MusicLibrary {revision:string;tracks:MusicTrack[];queue:string[];settings:MusicSettings;warnings:string[]}
export interface MusicImportResult {library:MusicLibrary;imported:number;skipped:number;warnings:string[]}
