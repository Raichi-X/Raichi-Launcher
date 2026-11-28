import {useState} from 'react';
import {Gauge,RefreshCw,ArrowRight} from 'lucide-react';
import type {Profile} from '../shared/contracts';
import type {PerformanceAdvice,PerformanceCommit} from '../shared/performance-advice';
import {request,actions} from '../state/workspace';
import {Button,Dialog,DialogDismiss} from './ui';
import '../styles/performance-check.css';
import {requestDiscoveryFocus} from '../shared/discover-filters';
export function PerformanceCheck({profile,onUseRam,standalone=false}:{profile:Profile;onUseRam:(memoryMb:number,advice:PerformanceAdvice)=>void;standalone?:boolean}){
  const [advice,setAdvice]=useState<PerformanceAdvice>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function analyze(){setBusy(true);setError('');try{setAdvice(await request('performance:analyze',{profileId:profile.id}));}catch(reason){setError(reason instanceof Error?reason.message:'This setup could not be checked.');}finally{setBusy(false);}}
  return <section className="panel performance-check"><div className="performance-check-heading"><div><h3><Gauge size={20}/>Performance check</h3><p className="muted">Understand the memory budget and available upgrades for this profile.</p></div><Button disabled={busy} onClick={()=>void analyze()}><RefreshCw size={15}/>{busy?'Checking…':advice?'Check again':'Check my setup'}</Button></div>{advice&&<><dl className="performance-facts"><div><dt>Computer RAM</dt><dd>{(advice.totalRamMb/1024).toFixed(1)} GB</dd></div><div><dt>Java budget when checked</dt><dd>{advice.savedRamMb.toLocaleString()} MB</dd></div><div><dt>{profile.loader==='vanilla'?'Mod files (not loaded)':'Enabled mod files'}</dt><dd>{advice.activeModFiles}</dd></div></dl><div className="performance-notes">{advice.notes.map(note=><article key={note.id} data-level={note.level}><strong>{note.title}</strong><p>{note.description}</p></article>)}</div><div className="performance-check-actions"><Button disabled={standalone&&advice.savedRamMb===advice.recommendedRamMb} onClick={()=>onUseRam(advice.recommendedRamMb,advice)}>{standalone?'Review '+advice.recommendedRamMb.toLocaleString()+' MB':'Use '+advice.recommendedRamMb.toLocaleString()+' MB in this form'}</Button><Button variant="quiet" onClick={()=>{actions.select(profile);requestDiscoveryFocus('optimization');window.location.hash='discover';}}>Browse performance upgrades<ArrowRight size={15}/></Button></div><p className="muted small">{standalone?'Review and confirm your memory change before saving.':'Use the page’s Save settings button to commit a RAM change.'} Recommendations do not change your files automatically.</p></>}{error&&<p className="setup-error" role="alert">{error}</p>}</section>;
}

/** The Home shortcut reviews one safe, reversible launch-setting change. */
export function PerformanceDialog({profile,onClose}:{profile:Profile;onClose:()=>void}){
  const [review,setReview]=useState<PerformanceAdvice>(),[change,setChange]=useState<PerformanceCommit>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function commit(undo=false){
    if(busy||(!undo&&!review)||(undo&&!change))return;
    setBusy(true);setError('');
    try{
      if(undo){await request('performance:undoRam',{profileId:profile.id,receipt:change!.receipt});setChange(undefined);}
      else setChange(await request('performance:applyRam',{profileId:profile.id,checkedAt:review!.checkedAt}));
      setReview(undefined);await actions.refresh();
    }catch(reason){setError(reason instanceof Error?reason.message:'The memory budget could not be saved.');}
    finally{setBusy(false);}
  }
  return <Dialog className="home-performance-dialog" title="Optimize your setup" onClose={onClose} busy={busy} footer={<><DialogDismiss disabled={busy}>Close</DialogDismiss>{change&&!review&&<Button disabled={busy} onClick={()=>void commit(true)}>Undo memory change</Button>}<Button variant="primary" disabled={busy||!review} onClick={()=>void commit()}>{busy?'Saving…':'Apply memory budget'}</Button></>}>
    <p className="muted">{profile.name} · Minecraft {profile.version} · {profile.loader}</p>
    <PerformanceCheck key={change?.receipt??'review'} standalone profile={profile} onUseRam={(_,advice)=>{setReview(advice);setError('');}}/>
    {review&&<div className="inline-info" role="status"><strong>Review:</strong> {review.savedRamMb.toLocaleString()} MB → {review.recommendedRamMb.toLocaleString()} MB. Applies on the next launch.</div>}
    {change&&!review&&<div className="inline-info" role="status"><strong>Saved:</strong> {change.before.memoryMb.toLocaleString()} MB → {change.after.memoryMb.toLocaleString()} MB. Undo is available for 15 minutes in this review.</div>}
    {error&&<p className="setup-error" role="alert">{error}</p>}
  </Dialog>;
}
