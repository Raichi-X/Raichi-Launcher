import {useEffect,useRef,useState} from 'react';
import {Archive,Check,Download,RefreshCw,ShieldCheck} from 'lucide-react';
import {Button,Dialog,Spinner} from './ui';
import {request} from '../state/workspace';
import type {WorldExportReview,WorldExportResult} from '../shared/world-export';
import '../styles/world-export.css';
const size=(bytes:number)=>bytes<1_000_000?`${(bytes/1000).toFixed(1)} KB`:`${(bytes/1_000_000).toFixed(1)} MB`;
export function WorldExportDialog({profileId,worldId,worldName,onClose}:{profileId:string;worldId:string;worldName:string;onClose:()=>void}){
 const [review,setReview]=useState<WorldExportReview>();const[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');const[result,setResult]=useState<WorldExportResult>();
 const mounted=useRef(true),ticket=useRef('');
 async function load(){setLoading(true);setError('');setMessage('');setResult(undefined);if(ticket.current){void request('worlds:closeExport',{ticket:ticket.current}).catch(()=>{});ticket.current='';}try{const value=await request('worlds:inspectExport',{profileId,worldId});if(!mounted.current){void request('worlds:closeExport',{ticket:value.ticket}).catch(()=>{});return;}ticket.current=value.ticket;setReview(value);}catch(cause){if(mounted.current){setReview(undefined);setError(cause instanceof Error?cause.message:'This world could not be reviewed.');}}finally{if(mounted.current)setLoading(false);}}
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;if(ticket.current)void request('worlds:closeExport',{ticket:ticket.current}).catch(()=>{});};},[profileId,worldId]);
 async function save(){if(!review)return;setBusy(true);setError('');setMessage('');try{const value=await request('worlds:export',{ticket:review.ticket});if(!mounted.current)return;if(value.saved){setResult(value);ticket.current='';}else setMessage('Export canceled. Your world stays unchanged.');}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:'The world ZIP could not be exported.');}finally{if(mounted.current)setBusy(false);}}
 return <Dialog title="Export world" onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>{result?.saved?'Done':'Cancel'}</Button>{!result?.saved&&<Button variant="primary" disabled={loading||busy||!review} onClick={()=>void save()}><Download size={16}/>{busy?'Exporting…':'Choose ZIP destination'}</Button>}</>}><div className="world-export-body">
  <div className="world-export-heading"><span><Archive size={25}/></span><div><strong>{worldName}</strong><p>A portable Java Edition world, ready to keep or import elsewhere.</p></div></div>
  {loading?<Spinner label="Reviewing world files safely…"/>:review&&<><div className="world-export-stats"><div><small>World files</small><strong>{review.files.toLocaleString()}</strong></div><div><small>World data</small><strong>{size(review.bytes)}</strong></div><div><small>ZIP size</small><strong>{size(review.archiveBytes)}</strong></div></div><p className="world-export-note">Includes the world’s blocks, player data, settings and data packs that are present. Keep private player data in mind before sharing the ZIP.</p></>}
  <div className="world-export-preserve"><ShieldCheck size={19}/><div><strong>Your original world stays in place</strong><p>The export reads a closed world and creates a new ZIP. An existing destination file is never replaced.</p></div></div>
  <p className="world-export-limit">Removed data packs kept in recovery are excluded from this portable ZIP. Full world backups keep that recovery data. Portable exports support ZIPs up to 1 GB, with 20,000 files and folders and individual files up to 256 MiB. Close Minecraft before reviewing or exporting.</p>
  {busy&&<div className="world-export-progress" role="status"><Spinner label="Writing and verifying your world ZIP…"/><p>Keep Raichi open until this finishes.</p></div>}
  {message&&<p className="world-export-message" role="status">{message}</p>}{error&&<div className="world-export-error" role="alert"><p>{error}</p><Button disabled={busy||loading} onClick={()=>void load()}><RefreshCw size={14}/>Review world again</Button></div>}
  {result?.saved&&<section className="world-export-success" role="status"><Check size={19}/><div><strong>World exported and verified</strong><p>{result.files?.toLocaleString()} files · {size(result.bytes??0)} ZIP</p>{result.sha256&&<details><summary>Verification checksum</summary><code>{result.sha256}</code></details>}</div></section>}
 </div></Dialog>;
}
