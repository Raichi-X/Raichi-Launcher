export interface ArtworkChoice{id:string;x:number;y:number}
export interface ArtworkItem{id:string;name:string;favorite:boolean;width:number;height:number;preview:string}
export interface ArtworkTarget{profileId?:string}
export function artworkChoice(value:unknown):ArtworkChoice|undefined{const v=value as ArtworkChoice;if(!v||typeof v.id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(v.id)||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<0||v.x>100||v.y<0||v.y>100)return;return{id:v.id,x:v.x,y:v.y};}
