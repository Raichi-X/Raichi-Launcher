import {useEffect,useRef,useState} from 'react';
import {Copy,FolderCheck} from 'lucide-react';
import {actions,request} from '../state/workspace';
import type {Profile} from '../shared/contracts';
import {defaultProfileCopyGroups,profileCopyGroups,type ProfileCopyGroup,type ProfileDuplicationReview} from '../shared/profile-duplication';
import {Button,Dialog,DialogDismiss,Toggle} from './ui';
import '../styles/instances.css';

const names:Record<ProfileCopyGroup,string>={
  mods:'Mods',configs:'Mod configurations',resourcepacks:'Resource packs',shaderpacks:'Shader packs',
  options:'Controls and game options',saves:'Worlds',servers:'Saved servers',screenshots:'Screenshots',
  schematics:'Schematics',launch:'Java, memory and launch settings',
};
const release=(ticket:string)=>request('profileDuplication:close',{ticket}).catch(()=>{});

export function DuplicateInstanceDialog({profile,onClose,onCreated,playstyleParentId}:{profile:Profile;onClose:()=>void;onCreated:(profile:Profile)=>void;playstyleParentId?:string}){
  const [name,setName]=useState((profile.name.slice(0,73)+' copy').trim());
  const [groups,setGroups]=useState<ProfileCopyGroup[]>([...defaultProfileCopyGroups]);
  const [shareControls,setShareControls]=useState(true);
  const [review,setReview]=useState<ProfileDuplicationReview>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const active=useRef(true),ticket=useRef<string|undefined>(undefined);
  useEffect(()=>{active.current=true;return()=>{active.current=false;if(ticket.current)void release(ticket.current);};},[]);
  function edit(){if(ticket.current)void release(ticket.current);ticket.current=undefined;setReview(undefined);setError('');}
  async function submit(){
    setBusy(true);setError('');
    try{
      if(review){
        const result=await request('profileDuplication:apply',{ticket:review.ticket});
        ticket.current=undefined;
        if(active.current){await actions.refresh().catch(()=>{});onCreated(result);}
      }else{
        const result=await request('profileDuplication:review',{profileId:profile.id,name,groups,controls:shareControls?'shared':'independent',...(playstyleParentId?{playstyleParentId}:{})});
        if(!active.current){void release(result.ticket);return;}
        ticket.current=result.ticket;setReview(result);
      }
    }catch(cause){if(active.current){edit();setError(cause instanceof Error?cause.message:'Could not copy the instance. Try again.');}}
    finally{if(active.current)setBusy(false);}
  }
  return <Dialog title={playstyleParentId?'Duplicate setup':'Duplicate instance'} className="instance-copy-dialog" busy={busy} onClose={onClose} footer={<>
    {review?<Button disabled={busy} onClick={edit}>Edit selection</Button>:<DialogDismiss disabled={busy}>Cancel</DialogDismiss>}
    <Button variant="primary" disabled={busy||!name.trim()} onClick={()=>void submit()}><Copy size={16}/>{busy?(review?'Copying…':'Checking files…'):(review?'Create copy':'Review copy')}</Button>
  </>}>
    <p><strong>{profile.name}</strong> · Minecraft {profile.version} · {profile.loader}</p>
    {review?<div className="instance-copy-summary">
      <FolderCheck size={22}/><div><strong>{review.name}</strong><p>{review.files.toLocaleString()} files · {Math.ceil(review.bytes/1024).toLocaleString()} KB · {review.worlds} {review.worlds===1?'world':'worlds'}</p><p>{review.controls==='shared'?'Uses shared keybinds':'Uses separate keybinds'}</p><p className="path-label">{review.destination}</p></div>
    </div>:<>
      <label className="instance-copy-name">Instance name<input value={name} maxLength={80} onChange={event=>setName(event.currentTarget.value)} autoFocus/></label>
      <fieldset className="instance-copy-options"><legend>Content to copy</legend>{profileCopyGroups.map(group=><label key={group}><input type="checkbox" checked={groups.includes(group)} onChange={()=>setGroups(previous=>previous.includes(group)?previous.filter(value=>value!==group):[...previous,group])}/>{names[group]}</label>)}</fieldset>
      <Toggle label="Use my shared keybinds" description="Apply your saved Raichi controls on launch." value={shareControls} disabled={busy} onChange={setShareControls}/>
      <p className="muted">The copy has its own game folder. Worlds and other personal files are optional. External tools and launch commands stay with the original.</p>
    </>}
    {error&&<p className="inline-info" role="alert">{error}</p>}
  </Dialog>;
}
