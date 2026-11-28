export const PROFILE_GROUP_DRAG_MIME='application/x-raichi-profile-groups-v1';
export const PROFILE_GROUP_VIEW_LIMIT=512;
export interface ProfileGroupView {schema:1;grouped:boolean;collapsed:string[]}
export interface ProfileGroupDrag {schema:1;token:string;scope:string;revision:number;kind:'group'|'profiles';ids:string[]}
export function normalizeProfileGroupView(value:unknown,existingIds:string[]):ProfileGroupView{
 const row=value as ProfileGroupView,existing=new Set(existingIds);if(!row||row.schema!==1)return{schema:1,grouped:false,collapsed:[]};
 return{schema:1,grouped:row.grouped===true,collapsed:Array.isArray(row.collapsed)?[...new Set(row.collapsed.filter((id):id is string=>typeof id==='string'&&existing.has(id)))].slice(0,PROFILE_GROUP_VIEW_LIMIT):[]};
}
export function parseProfileGroupView(raw:string|null,existingIds:string[]):ProfileGroupView{if(!raw||raw.length>80_000)return normalizeProfileGroupView(undefined,existingIds);try{return normalizeProfileGroupView(JSON.parse(raw),existingIds);}catch{return normalizeProfileGroupView(undefined,existingIds);}}
export function reorderProfileGroupIds(ids:string[],source:string,target:string,after:boolean):string[]|undefined{
 if(source===target||new Set(ids).size!==ids.length||!ids.includes(source)||!ids.includes(target))return;const next=ids.filter(id=>id!==source),index=next.indexOf(target)+(after?1:0);next.splice(index,0,source);return next.every((id,index)=>id===ids[index])?undefined:next;
}
/** An external/cross-window transfer is insufficient: the same mounted organizer must own its exact live token. */
export function acceptProfileGroupDrag(raw:string,active:ProfileGroupDrag|undefined,scope:string,revision:number,groupIds:string[],profileIds:string[]):ProfileGroupDrag|undefined{
 if(!active||typeof raw!=='string'||raw.length>32_000||active.scope!==scope||active.revision!==revision)return;let row:ProfileGroupDrag;try{row=JSON.parse(raw);}catch{return;}
 if(!row||Object.keys(row).sort().join(',')!=='ids,kind,revision,schema,scope,token'||row.schema!==1||row.token!==active.token||row.scope!==scope||row.revision!==revision||row.kind!==active.kind||!Array.isArray(row.ids)||row.ids.length<1||row.ids.length>200||new Set(row.ids).size!==row.ids.length||JSON.stringify(row.ids)!==JSON.stringify(active.ids))return;
 const allowed=new Set(row.kind==='group'?groupIds:profileIds);if(row.kind==='group'&&row.ids.length!==1||!['group','profiles'].includes(row.kind)||row.ids.some(id=>typeof id!=='string'||!allowed.has(id)))return;return row;
}
