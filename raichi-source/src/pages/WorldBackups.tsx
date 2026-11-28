import {useEffect,useRef,useState} from 'react';
import {Archive,Clock,RefreshCw,RotateCcw,ShieldCheck,Trash2} from 'lucide-react';
import {Button,Dialog,Empty,Spinner,Toggle} from '../components/ui';
import {actions,request} from '../state/workspace';
import type {WorldBackup,WorldBackupPolicy,WorldBackupAutomationView} from '../shared/contracts';

type RestoreResult={imported:number;skipped:number;warnings:string[];names?:string[]};
const defaults=(worldId:string):Omit<WorldBackupPolicy,'nextDue'>=>({worldId,intervalHours:0,onGameExit:false,keepAutomatic:null});
function sizeLabel(bytes:number){if(bytes<1024)return `${bytes} B`;if(bytes<1024*1024)return `${(bytes/1024).toFixed(1)} KB`;if(bytes<1024*1024*1024)return `${(bytes/1024/1024).toFixed(1)} MB`;return `${(bytes/1024/1024/1024).toFixed(1)} GB`;}
function timestamp(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleString();}
const reasonLabel=(backup:WorldBackup)=>backup.reason==='scheduled'?'Scheduled':backup.reason==='game-exit'?'After game exit':'Manual';

export function WorldBackupsDialog({profileId,onClose,onRestored}:{profileId:string;onClose:()=>void;onRestored:(result:RestoreResult)=>void}){
  const [backups,setBackups]=useState<WorldBackup[]>([]),[automation,setAutomation]=useState<WorldBackupAutomationView>({policies:[],status:[]}),[worlds,setWorlds]=useState<string[]>([]);
  const [draft,setDraft]=useState(defaults('')),[loading,setLoading]=useState(true),[operation,setOperation]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [candidate,setCandidate]=useState<{backup:WorldBackup;action:'restore'|'delete'}>();
  const busy=useRef(false),generation=useRef(0);
  const choose=(worldId:string,value=automation)=>{const saved=value.policies.find(row=>row.worldId===worldId);setDraft(saved?{worldId:saved.worldId,intervalHours:saved.intervalHours,onGameExit:saved.onGameExit,keepAutomatic:saved.keepAutomatic}:defaults(worldId));};
  async function load(){
    if(busy.current)return;busy.current=true;const current=++generation.current;setLoading(true);setError('');
    try{const [rows,settings,entries]=await Promise.all([request('worldBackups:list',{profileId}),request('worldBackups:automation',{profileId}),request('content:list',{profileId,kind:'saves'})]);if(current!==generation.current)return;
      const names=[...new Set([...entries.filter(row=>row.directory).map(row=>row.id),...settings.policies.map(row=>row.worldId)])].sort((a,b)=>a.localeCompare(b));setBackups([...rows].sort((a,b)=>b.created.localeCompare(a.created)));setAutomation(settings);setWorlds(names);choose(names.includes(draft.worldId)?draft.worldId:names[0]??'',settings);
    }catch(reason){if(current===generation.current)setError(reason instanceof Error?reason.message:'World backups could not be read.');}finally{if(current===generation.current){busy.current=false;setLoading(false);}}
  }
  useEffect(()=>{void load();return()=>{generation.current++;busy.current=false;};},[profileId]);
  async function saveSettings(){
    if(busy.current||!draft.worldId)return;busy.current=true;const current=generation.current;setOperation('settings');setError('');setNotice('');
    try{const result=await request('worldBackups:configure',{profileId,...draft});if(current!==generation.current)return;setAutomation(result);setNotice('Backup settings saved for '+draft.worldId+'.');}catch(reason){if(current===generation.current)setError(reason instanceof Error?reason.message:'Backup settings could not be saved.');}finally{if(current===generation.current){busy.current=false;setOperation('');}}
  }
  async function confirm(){
    if(!candidate||busy.current)return;busy.current=true;const current=generation.current;setOperation(candidate.action);setError('');setNotice('');
    try{
      if(candidate.action==='delete'){await request('worldBackups:delete',{profileId,backupId:candidate.backup.id});if(current!==generation.current)return;setBackups(rows=>rows.filter(row=>row.id!==candidate.backup.id));setNotice('Deleted the selected backup.');}
      else{const result=await request('worldBackups:restore',{profileId,backupId:candidate.backup.id});if(current!==generation.current)return;const message=result.imported?`Restored ${result.imported} world ${result.imported===1?'copy':'copies'}${result.names?.length?': '+result.names.join(', '):''}.`:'No world copies were restored.';setNotice([message,...result.warnings].join(' '));actions.toast(message);onRestored(result);}
      setCandidate(undefined);
    }catch(reason){if(current===generation.current)setError(reason instanceof Error?reason.message:'The backup operation failed.');}finally{if(current===generation.current){busy.current=false;setOperation('');}}
  }
  const close=()=>{if(!operation)onClose();},selected=automation.policies.find(row=>row.worldId===draft.worldId),status=automation.status.find(row=>row.worldId===draft.worldId),deleting=candidate?.action==='delete';
  return <Dialog title={candidate?(deleting?'Delete this backup?':'Restore as a new world?'):'World backups'} onClose={close} footer={candidate?<><Button disabled={!!operation} onClick={()=>{setCandidate(undefined);setError('');}}>Keep backup</Button><Button variant={deleting?'danger':'primary'} disabled={!!operation} onClick={()=>void confirm()}>{deleting?<Trash2 size={16}/>:<RotateCcw size={16}/>} {operation?(deleting?'Deleting…':'Restoring…'):(deleting?'Delete backup':'Restore copy')}</Button></>:<Button disabled={!!operation} onClick={close}>Close</Button>}>
    {candidate?<>
      <div className="launch-summary"><div className="profile-emblem"><Archive size={25}/></div><div><h3>{candidate.backup.name}</h3><p><time dateTime={candidate.backup.created}>{timestamp(candidate.backup.created)}</time> · {reasonLabel(candidate.backup)}</p></div></div>
      <p className="muted">{deleting?'Permanently delete only this verified snapshot from Raichi’s backup folder. Your current world is kept. This cannot be undone.':'Restore these saved files into a new, uniquely named world in this profile’s Worlds folder. Your current world and the backup are kept.'}</p>
      <p className="section-count">{sizeLabel(candidate.backup.bytes)} · {candidate.backup.files.toLocaleString()} {candidate.backup.files===1?'file':'files'}</p>
      {error&&<p className="setup-error" role="alert">{error} You can retry {deleting?'Delete backup':'Restore copy'}.</p>}
    </>:<>
      <div className="inline-info"><ShieldCheck size={18}/><span>Close Minecraft before saving or restoring a snapshot. Restore always creates a new world copy. Automatic backups wait while this folder is busy.</span></div>
      <div className="toolbar"><span className="section-count">{backups.length} {backups.length===1?'backup':'backups'}</span><div className="spacer"/><Button disabled={loading||!!operation} onClick={()=>void load()}><RefreshCw size={16}/>Refresh backups</Button></div>
      {error&&<div className="inline-info" role="alert"><span>{error}</span><Button disabled={!!operation} onClick={()=>void load()}>Try again</Button></div>}
      {notice&&<p className="inline-info" role="status">{notice}</p>}
      {loading?<Spinner label="Reading world backups…"/>:<>
        <details className="backup-automation" style={{margin:'12px 0 20px',padding:14,border:'1px solid var(--border)',borderRadius:12}}><summary style={{cursor:'pointer',fontWeight:700}}><Clock size={16} style={{verticalAlign:'middle',marginRight:7}}/>Automatic backups</summary>
          <p className="muted">Off by default. Choose a world to back up while Raichi is open. Missed backups wait until Minecraft and file changes finish. All snapshots are kept unless you choose a limit.</p>
          {!worlds.length?<p className="muted">Add a world in Worlds to configure automatic backups.</p>:<>
            <label className="field-label">World<select aria-label="Automatic backup world" value={draft.worldId} disabled={!!operation} onChange={event=>choose(event.target.value)}>{worlds.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
            <div className="field-pair"><label className="field-label">Schedule<select aria-label="Backup schedule" value={draft.intervalHours} disabled={!!operation} onChange={event=>setDraft(row=>({...row,intervalHours:Number(event.target.value) as WorldBackupPolicy['intervalHours']}))}><option value={0}>Off</option><option value={1}>Every hour</option><option value={6}>Every 6 hours</option><option value={12}>Every 12 hours</option><option value={24}>Every day</option><option value={168}>Every week</option></select></label>
            <label className="field-label">Automatic snapshot limit<select aria-label="Automatic backup retention" value={draft.keepAutomatic??'all'} disabled={!!operation} onChange={event=>setDraft(row=>({...row,keepAutomatic:event.target.value==='all'?null:Number(event.target.value)}))}><option value="all">Preserve all</option>{[1,3,5,10,20,50,100].map(count=><option key={count} value={count}>Keep latest {count}</option>)}</select></label></div>
            <Toggle label="Back up after game exit" description="Backs up this world after a game launched here closes. Existing history is never replayed." value={draft.onGameExit} disabled={!!operation} onChange={value=>setDraft(row=>({...row,onGameExit:value}))}/>
            {draft.keepAutomatic!==null&&<p className="muted">After a new automatic backup succeeds, older verified automatic snapshots of this world are permanently deleted. Manual snapshots are kept.</p>}
            <p className="section-count">{selected?.nextDue?'Next scheduled check: '+timestamp(selected.nextDue):'Schedule is off.'}</p>
            {status&&<p className={status.state==='error'?'setup-error':'muted'} role={status.state==='error'?'alert':'status'}>{status.state==='deferred'?'Waiting until safe: ':''}{status.message} · {timestamp(status.updated)}</p>}
            <Button variant="primary" disabled={!!operation||!draft.worldId} onClick={()=>void saveSettings()}>{operation==='settings'?'Saving…':'Save backup settings'}</Button>
          </>}
        </details>
        {!error&&!backups.length?<Empty icon={<Archive size={36}/>} title="No world backups yet" description="Choose Backup beside a world folder in Worlds to save a snapshot of its files."/>:<ul className="content-list" aria-label="Saved world backups" style={{listStyle:'none',padding:0,margin:0}}>{backups.map(backup=><li key={backup.id}><article className="content-row"><div className="content-icon"><Archive size={22}/></div><div className="content-name"><strong title={backup.name}>{backup.name}</strong><p><time dateTime={backup.created}>{timestamp(backup.created)}</time> · {sizeLabel(backup.bytes)} · {backup.files.toLocaleString()} {backup.files===1?'file':'files'} · {reasonLabel(backup)}</p></div><Button disabled={!!operation} aria-label={'Restore a copy of '+backup.name+' from '+timestamp(backup.created)} onClick={()=>{setCandidate({backup,action:'restore'});setError('');setNotice('');}}><RotateCcw size={16}/>Restore copy</Button><Button variant="quiet" disabled={!!operation} aria-label={'Delete backup of '+backup.name+' from '+timestamp(backup.created)} onClick={()=>{setCandidate({backup,action:'delete'});setError('');setNotice('');}}><Trash2 size={16}/></Button></article></li>)}</ul>}
      </>}
    </>}
  </Dialog>;
}

