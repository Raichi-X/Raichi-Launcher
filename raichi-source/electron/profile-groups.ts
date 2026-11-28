import {randomUUID} from 'node:crypto';
import type {Profile,Workspace} from '../src/shared/contracts';
import type {ProfileGroup,ProfileGroupCatalog} from '../src/shared/profile-groups';

export const DEFAULT_PROFILE_GROUP='pg_default';
export interface StoredProfileGroups {schema:1;groups:ProfileGroup[];memberships:Record<string,string>}
export type GroupedWorkspace=Workspace&{profileGroups?:StoredProfileGroups};
const own=(value:object,key:string)=>Object.prototype.hasOwnProperty.call(value,key);
const key=(name:string)=>name.normalize('NFKC').toLocaleLowerCase('en-US');
export function assertProfileGroupId(id:unknown):asserts id is string {
  if(typeof id!=='string'||!/^pg_(?:default|[a-f0-9]{32})$/.test(id))throw new Error('Choose an existing profile group.');
}
export function profileGroupName(value:unknown):string {
  if(typeof value!=='string')throw new Error('Enter a group name.');
  const name=value.trim().normalize('NFC');
  if(!name||name.length>80||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name))throw new Error('Use a group name of 1–80 characters without control characters.');
  return name;
}
/** Optional optimistic concurrency for drag operations; older button/IPC callers remain supported. */
export function assertProfileGroupRevision(state:GroupedWorkspace,value:unknown):void {
  if(value!==undefined&&(!Number.isSafeInteger(value)||value!==state.revision))throw new Error('Your profile library changed. Refresh groups and try this move again.');
}
export function newProfileGroup(name:string):ProfileGroup {return {id:'pg_'+randomUUID().replaceAll('-',''),name};}
export function findProfileGroup(state:GroupedWorkspace,id:unknown):ProfileGroup {
  assertProfileGroupId(id);
  const group=state.profileGroups?.groups.find(row=>row.id===id);
  if(!group)throw new Error('This profile group no longer exists. Refresh the library and try again.');
  return group;
}
export function uniqueProfileGroupName(state:GroupedWorkspace,value:unknown,exceptId?:string):string {
  const name=profileGroupName(value);
  if(state.profileGroups?.groups.some(row=>row.id!==exceptId&&key(row.name)===key(name)))throw new Error('A profile group already uses that name.');
  return name;
}
/** Preserve legacy labels and unknown workspace/profile/group metadata while adding stable IDs. */
export function reconcileProfileGroups(state:GroupedWorkspace):void {
  let stored=state.profileGroups;
  if(stored){
    if(stored.schema!==1||!Array.isArray(stored.groups)||!stored.memberships||typeof stored.memberships!=='object'||Array.isArray(stored.memberships))throw new Error('Unsupported profile group data. The workspace was preserved.');
    const ids=new Set<string>();
    for(const group of stored.groups){
      if(!group||typeof group!=='object')throw new Error('Invalid profile group data. The workspace was preserved.');
      assertProfileGroupId(group.id);
      if(ids.has(group.id)||typeof group.name!=='string'||!group.name.trim())throw new Error('Invalid profile group data. The workspace was preserved.');
      ids.add(group.id);
    }
  }else stored={schema:1,groups:[],memberships:{}};
  let fallback=stored.groups.find(row=>row.id===DEFAULT_PROFILE_GROUP);
  if(!fallback){fallback={id:DEFAULT_PROFILE_GROUP,name:'Minecraft',default:true};stored.groups.unshift(fallback);}
  fallback.default=true;
  const memberships:Record<string,string>=Object.create(null);
  for(const profile of state.profiles){
    const assigned=own(stored.memberships,profile.id)?stored.groups.find(row=>row.id===stored!.memberships[profile.id]):undefined;
    let group=assigned;
    if(!group){
      const label=typeof profile.group==='string'&&profile.group.trim()?profile.group:'Minecraft';
      group=stored.groups.find(row=>row.name===label);
      if(!group){group=newProfileGroup(label);stored.groups.push(group);}
    }
    memberships[profile.id]=group.id;
    profile.group=group.name;
  }
  stored.memberships=memberships;
  state.profileGroups=stored;
}
export function profileGroupCatalog(state:GroupedWorkspace):ProfileGroupCatalog {
  reconcileProfileGroups(state);
  return structuredClone({revision:state.revision,groups:state.profileGroups!.groups,memberships:state.profileGroups!.memberships});
}
export function assignProfileGroup(state:GroupedWorkspace,profiles:Profile[],group:ProfileGroup):void {
  for(const profile of profiles){state.profileGroups!.memberships[profile.id]=group.id;profile.group=group.name;}
}
