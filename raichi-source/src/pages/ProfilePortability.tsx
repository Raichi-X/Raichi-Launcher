import {useEffect,useState} from 'react';
import {Archive,Download,Upload} from 'lucide-react';
import {Button,Dialog,Spinner} from '../components/ui';
import {actions,request} from '../state/workspace';
import type {ContentKind,Profile,ProfileArchiveReview} from '../shared/contracts';
import '../styles/profile-portability.css';

export function ImportProfileDialog({onClose,onImported}:{onClose:()=>void;onImported:(profile:Profile)=>void}){
  const [review,setReview]=useState<ProfileArchiveReview>();const [name,setName]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  async function choose(){setBusy(true);setError('');try{const selected=await request('profiles:inspectArchive',undefined);if(selected){setReview(selected);setName(selected.name);}}catch(error){setError(error instanceof Error?error.message:'The archive could not be read.');}finally{setBusy(false);}}
  async function restore(){if(!review)return;setBusy(true);setError('');try{const profile=await request('profiles:importArchive',{ticket:review.ticket,name:name.trim()});await actions.refresh();actions.select(profile);actions.toast('Profile imported into its own game folder');onImported(profile);}catch(error){setError(error instanceof Error?error.message:'The profile could not be imported.');}finally{setBusy(false);}}
  return <Dialog title="Import a profile" onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy||!review||!name.trim()} onClick={()=>void restore()}><Download size={16}/>{busy?'Working…':'Import profile'}</Button></>}>
    <p className="portable-profile-intro">Restore a portable Raichi profile in a separate game folder. Your existing profiles and shared Minecraft content stay in place.</p>
    <Button disabled={busy} onClick={()=>void choose()}><Archive size={17}/>{review?'Choose another archive':'Choose Raichi profile ZIP'}</Button>
    {review&&<div className="portable-profile-review"><label className="field-label">Profile name<input value={name} maxLength={80} disabled={busy} onChange={event=>setName(event.target.value)}/></label><p><strong>Minecraft {review.version}</strong> · {review.loader}</p><p className="muted">{review.files} content {review.files===1?'file':'files'} · {(review.bytes/1024/1024).toFixed(2)} MB</p></div>}
    <p className="muted small portable-profile-note">Supports Raichi profile archives. Game files and loaders are downloaded when needed; account sign-in and worlds are kept separate.</p>{error&&<p className="inline-info" role="alert">{error}</p>}
  </Dialog>;
}

type Candidate={path:string;name:string;kind:string;size:number};
export function ExportProfileDialog({profile,onClose}:{profile:Profile;onClose:()=>void}){
  const [candidates,setCandidates]=useState<Candidate[]>([]);const [selected,setSelected]=useState<string[]>([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{let canceled=false;setLoading(true);setError('');void Promise.all((['mods','resourcepacks','shaderpacks'] as ContentKind[]).map(async kind=>{const rows=await request('content:list',{profileId:profile.id,kind});return rows.filter(row=>!row.directory&&(kind==='mods'?/\.jar(?:\.disabled)?$/i:/\.zip(?:\.disabled)?$/i).test(row.id)).map(row=>({path:kind+'/'+row.id,name:row.name,kind:kind==='mods'?'Mod':kind==='resourcepacks'?'Resource pack':'Shader',size:row.size}));})).then(rows=>{if(!canceled)setCandidates(rows.flat());}).catch(error=>{if(!canceled)setError(error instanceof Error?error.message:'Optional content could not be listed. You can still export profile settings.');}).finally(()=>{if(!canceled)setLoading(false);});return()=>{canceled=true;};},[profile.id]);
  async function save(){setBusy(true);setError('');try{const result=await request('profiles:exportArchive',{profileId:profile.id,selectedPaths:selected});if(result.saved){actions.toast('Portable profile exported'+(result.files?' with '+result.files+' selected files':''));onClose();}}catch(error){setError(error instanceof Error?error.message:'The archive could not be saved.');}finally{setBusy(false);}}
  return <Dialog title={'Export '+profile.name} onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={()=>void save()}><Upload size={16}/>{busy?'Saving…':'Export profile'}</Button></>}>
    <p>Your Minecraft version, loader and Raichi client choice are included. Select the content files you also want to copy.</p>
    <div className="portable-profile-summary"><strong>{selected.length?selected.length+' selected content '+(selected.length===1?'file':'files'):'Profile settings only'}</strong><span className="muted small">{(candidates.filter(row=>selected.includes(row.path)).reduce((sum,row)=>sum+row.size,0)/1024/1024).toFixed(2)} MB</span></div>
    {loading?<Spinner label="Finding optional content…"/>:<div className="portable-profile-files" aria-label="Optional profile content">{candidates.map(row=><label key={row.path}><input type="checkbox" disabled={busy} checked={selected.includes(row.path)} onChange={event=>setSelected(previous=>event.target.checked?[...previous,row.path]:previous.filter(path=>path!==row.path))}/><span><strong>{row.name}</strong><small>{row.kind} · {(row.size/1024/1024).toFixed(2)} MB</small></span></label>)}</div>}
    <p className="muted small">Worlds, accounts, skins and personal configuration are excluded. Share only files you have permission to distribute. Choose a new ZIP filename to keep existing archives.</p>{error&&<p className="inline-info" role="alert">{error}</p>}
  </Dialog>;
}
