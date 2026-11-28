import {useEffect,useState,type ReactNode} from 'react';
import {ArrowDown,ArrowUp,FolderInput,FolderPlus,Pencil,Plus,Trash2} from 'lucide-react';
import {actions,request} from '../state/workspace';
import {Button,Dialog,Spinner} from '../components/ui';
import type {Profile} from '../shared/contracts';
import type {ProfileGroup,ProfileGroupCatalog} from '../shared/profile-groups';
import './ProfileGroups.css';

export function useProfileGroups(revision?:number){
  const [catalog,setCatalog]=useState<ProfileGroupCatalog>();
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{let active=true;void request('profileGroups:list',undefined).then(result=>{if(active){setCatalog(result);setError('');}}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Profile groups could not be loaded.');});return()=>{active=false;};},[revision,attempt]);
  return {catalog,setCatalog,error,retry:()=>setAttempt(value=>value+1)};
}
export function ProfileGroupFilter({catalog,value,onChange,onManage,layoutControl}:{catalog?:ProfileGroupCatalog;value:string;onChange:(id:string)=>void;onManage:()=>void;layoutControl?:ReactNode}){
  return <div className="profile-group-filter"><label htmlFor="profile-group-filter">Group</label><select id="profile-group-filter" aria-label="Filter profile group" value={value} disabled={!catalog} onChange={event=>onChange(event.target.value)}><option value="all">All groups</option>{catalog?.groups.map(group=><option key={group.id} value={group.id}>{group.name} ({Object.values(catalog.memberships).filter(id=>id===group.id).length})</option>)}</select>{layoutControl}<Button disabled={!catalog} onClick={onManage}><FolderPlus size={16}/>Manage groups</Button></div>;
}
export function ProfileGroupsDialog({catalog,onChanged,onClose}:{catalog:ProfileGroupCatalog;onChanged:(catalog:ProfileGroupCatalog)=>void;onClose:()=>void}){
  const [name,setName]=useState('');
  const [editing,setEditing]=useState<string>();
  const [editedName,setEditedName]=useState('');
  const [deleting,setDeleting]=useState<ProfileGroup>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const fallback=catalog.groups.find(group=>group.default)?.name??'Minecraft';
  async function change(operation:()=>Promise<ProfileGroupCatalog>,message:string){
    if(busy)return;setBusy(true);setError('');
    try{const result=await operation();onChanged(result);setName('');setEditing(undefined);setDeleting(undefined);await actions.refresh();actions.toast(message);}
    catch(reason){setError(reason instanceof Error?reason.message:'The group could not be saved.');}
    finally{setBusy(false);}
  }
  function reorder(index:number,direction:-1|1){const ids=catalog.groups.map(group=>group.id);[ids[index],ids[index+direction]]=[ids[index+direction],ids[index]];void change(()=>request('profileGroups:reorder',{ids}),'Group order saved');}
  return <Dialog title="Manage profile groups" onClose={()=>{if(!busy)onClose();}} footer={<Button disabled={busy} onClick={onClose}>Done</Button>}>
    <p className="muted">Organize your launcher profiles. Empty groups stay in your library. Group changes keep every Minecraft file in place.</p>
    <form className="profile-group-create" onSubmit={event=>{event.preventDefault();void change(()=>request('profileGroups:create',{name}),'Profile group created');}}><label className="field-label">New group name<input autoFocus value={name} maxLength={80} disabled={busy} onChange={event=>setName(event.target.value)} placeholder="For example, Survival"/></label><Button type="submit" disabled={busy||!name.trim()}><Plus size={16}/>Create group</Button></form>
    {error&&<p className="profile-group-error" role="alert">{error}</p>}
    <div className="profile-group-list" aria-label="Profile groups">{catalog.groups.map((group,index)=>{const count=Object.values(catalog.memberships).filter(id=>id===group.id).length;return <div className="profile-group-row" key={group.id} data-group-id={group.id}>
      {editing===group.id?<form className="profile-group-rename" onSubmit={event=>{event.preventDefault();void change(()=>request('profileGroups:rename',{id:group.id,name:editedName}),'Profile group renamed');}}><input aria-label={'New name for '+group.name} autoFocus value={editedName} maxLength={80} disabled={busy} onChange={event=>setEditedName(event.target.value)}/><Button type="submit" disabled={busy||!editedName.trim()}>Save</Button><Button type="button" disabled={busy} onClick={()=>setEditing(undefined)}>Cancel</Button></form>:<><div className="profile-group-copy"><strong>{group.name}</strong><span>{count} {count===1?'profile':'profiles'}{group.default?' · Default group':''}</span></div><div className="profile-group-actions"><button className="icon-button" disabled={busy||index===0} aria-label={'Move '+group.name+' group up'} onClick={()=>reorder(index,-1)}><ArrowUp size={15}/></button><button className="icon-button" disabled={busy||index===catalog.groups.length-1} aria-label={'Move '+group.name+' group down'} onClick={()=>reorder(index,1)}><ArrowDown size={15}/></button><button className="icon-button" disabled={busy} aria-label={'Rename '+group.name+' group'} onClick={()=>{setEditing(group.id);setEditedName(group.name);setDeleting(undefined);setError('');}}><Pencil size={15}/></button><button className="icon-button" disabled={busy||!!group.default} aria-label={'Delete '+group.name+' group'} title={group.default?'The default group keeps profiles from deleted groups':'Delete group'} onClick={()=>{setDeleting(group);setEditing(undefined);setError('');}}><Trash2 size={15}/></button></div></>}
    </div>;})}</div>
    {deleting&&<div className="profile-group-delete" role="region" aria-label="Confirm group deletion"><strong>Delete “{deleting.name}”?</strong><p>Its profiles move to {fallback}. Profiles and Minecraft files are kept.</p><div><Button disabled={busy} onClick={()=>setDeleting(undefined)}>Keep group</Button><Button variant="danger" disabled={busy} onClick={()=>void change(()=>request('profileGroups:delete',{id:deleting.id}),'Group deleted. Profiles were kept.')}>Delete group</Button></div></div>}
    {busy&&<Spinner label="Saving group changes"/>}
  </Dialog>;
}
export function MoveProfilesDialog({profiles,catalog,onChanged,onClose}:{profiles:Profile[];catalog:ProfileGroupCatalog;onChanged:(catalog:ProfileGroupCatalog)=>void;onClose:()=>void}){
  const current=profiles.length===1?catalog.memberships[profiles[0].id]:undefined;
  const [groupId,setGroupId]=useState(current??catalog.groups[0]?.id??'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function move(){if(busy)return;setBusy(true);setError('');try{const result=await request('profileGroups:moveProfiles',{profileIds:profiles.map(profile=>profile.id),groupId});onChanged(result);await actions.refresh();actions.toast(profiles.length===1?'Profile moved to group':profiles.length+' profiles moved to group');onClose();}catch(reason){setError(reason instanceof Error?reason.message:'Profiles could not be moved.');}finally{setBusy(false);}}
  return <Dialog title={profiles.length===1?'Move profile to group':'Move '+profiles.length+' profiles to group'} onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy||!groupId||!profiles.length} onClick={()=>void move()}><FolderInput size={16}/>{busy?'Moving…':'Move profiles'}</Button></>}><p className="muted">Choose a group for {profiles.length===1?profiles[0].name:'the selected profiles'}. Your game folders and files stay in place.</p><label className="field-label">Destination group<select value={groupId} aria-label="Destination profile group" disabled={busy} onChange={event=>setGroupId(event.target.value)}>{catalog.groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label>{error&&<p className="profile-group-error" role="alert">{error}</p>}</Dialog>;
}
