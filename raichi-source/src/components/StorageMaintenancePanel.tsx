import {useEffect,useState} from 'react';
import {HardDrive,RefreshCw,ShieldCheck,Trash2} from 'lucide-react';
import {Button,Spinner} from './ui';
import {request} from '../state/workspace';
import type {StorageCleanupResult,StorageReview} from '../shared/storage';
import '../styles/storage.css';

const bytes=(value:number)=>value>=1024**3?(value/1024**3).toFixed(2)+' GB':value>=1024**2?(value/1024**2).toFixed(1)+' MB':value>=1024?(value/1024).toFixed(1)+' KB':value+' B';
export function StorageMaintenancePanel(){
  const [review,setReview]=useState<StorageReview>(),[selected,setSelected]=useState<string[]>([]),[loading,setLoading]=useState(true),[cleaning,setCleaning]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<StorageCleanupResult>();
  useEffect(()=>{let active=true;void request('storage:scan',undefined).then(value=>{if(active)setReview(value);}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Storage could not be inspected.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
  async function refresh(){setLoading(true);setError('');setSelected([]);try{setReview(await request('storage:scan',undefined));}catch(reason){setError(reason instanceof Error?reason.message:'Storage could not be inspected.');}finally{setLoading(false);}}
  async function clean(){if(!review||!selected.length)return;setCleaning(true);setError('');setResult(undefined);try{const outcome=await request('storage:cleanup',{ticket:review.ticket,ids:selected});setResult(outcome);await refresh();}catch(reason){setError(reason instanceof Error?reason.message:'The selected files could not be removed.');}finally{setCleaning(false);}}
  const busy=loading||cleaning,chosen=review?.candidates.filter(file=>selected.includes(file.id))??[];
  return <section className="panel storage-maintenance" aria-label="Launcher storage maintenance">
    <header><div><span className="eyebrow">LOCAL STORAGE</span><h3>Keep the useful files</h3><p>Inspect Raichi's downloaded game files and remove selected abandoned downloads.</p></div><Button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/>{loading?'Scanning…':'Scan again'}</Button></header>
    {loading&&!review?<Spinner label="Inspecting launcher cache…"/>:review&&<>
      <div className="storage-summary"><article><HardDrive size={20}/><div><span>Inspected cache</span><strong>{bytes(review.totalBytes)}</strong></div></article><article><Trash2 size={20}/><div><span>Old temporary files</span><strong>{bytes(review.reclaimableBytes)}</strong></div></article></div>
      <div className="storage-preserved"><ShieldCheck size={18}/><p>Installed game files stay available for offline play. Worlds, profiles, mods, packs, skins and accounts are outside this cleanup.</p></div>
      <details className="storage-breakdown"><summary>Downloaded files by category</summary><div>{review.categories.map(category=><article key={category.id} title={category.note}><span>{category.label}</span><strong>{bytes(category.bytes)}</strong><small>{category.files} files · kept</small></article>)}</div></details>
      <div className="storage-candidates-heading"><div><h4>Review temporary files</h4><p>Only recognized download remnants older than seven days appear here.</p></div><span>{review.candidates.length} available</span></div>
      {review.candidates.length?<div className="storage-candidates" aria-label="Temporary files available for cleanup">{review.candidates.map(file=><label key={file.id}><input type="checkbox" checked={selected.includes(file.id)} disabled={busy||!review.cleanupAllowed} onChange={event=>setSelected(current=>event.target.checked?[...current,file.id]:current.filter(id=>id!==file.id))}/><div><strong>{file.label}</strong><small>{review.categories.find(category=>category.id===file.category)?.label??file.category} · {new Date(file.modified).toLocaleDateString()}</small></div><span>{bytes(file.bytes)}</span></label>)}</div>:<div className="storage-clean-state"><ShieldCheck size={20}/><div><strong>No abandoned download files found</strong><p>Your downloaded game files are being kept.</p></div></div>}
      {review.blockedReason&&<p className="inline-info" role="status">{review.blockedReason}</p>}
      {review.warnings.length>0&&<ul className="storage-warnings">{review.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul>}
      <footer><span>{chosen.length} selected · {bytes(chosen.reduce((total,file)=>total+file.bytes,0))}</span><Button variant="danger" disabled={busy||!review.cleanupAllowed||!selected.length} onClick={()=>void clean()}><Trash2 size={16}/>{cleaning?'Removing…':`Remove selected${selected.length?' ('+selected.length+')':''}`}</Button></footer>
    </>}
    {result&&<div className="storage-result" role="status"><strong>Removed {result.removed} temporary {result.removed===1?'file':'files'} · {bytes(result.bytes)}</strong>{result.skipped.length>0&&<p>{result.skipped.length} files were kept: {[...new Set(result.skipped.map(file=>file.reason))].join(' ')}</p>}{result.warnings.map((warning,index)=><p key={index}>{warning}</p>)}</div>}
    {error&&<p className="inline-info" role="alert">{error}</p>}
  </section>;
}
