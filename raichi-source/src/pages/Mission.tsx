import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, FileText, Plus, Save, Trash2, Terminal, Copy, Download, ShieldCheck, ArrowDown, Radio, AlertCircle } from 'lucide-react';
import { actions, request, useWorkspace } from '../state/workspace';
import { Button, PageHeading, SearchField, Empty } from '../components/ui';
import type { Note } from '../shared/contracts';
import { createLogPoller, parseLog, redactLog, selectLogLines, type LogFilter } from '../shared/log-view';
import '../styles/console-tools.css';

function savedDraft():Note|undefined {try{const value=sessionStorage.getItem('raichi-note-draft');return value?JSON.parse(value):undefined;}catch{return undefined;}}

export function Mission(){
  const {workspace,selected}=useWorkspace();
  const [tab,setTab]=useState('console'),[filter,setFilter]=useState(''),[severity,setSeverity]=useState<LogFilter>('all');
  const [logs,setLogs]=useState(''),[logsProfile,setLogsProfile]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState(''),[updated,setUpdated]=useState<Date>();
  const [live,setLive]=useState(false),[privateView,setPrivateView]=useState(true),[wrap,setWrap]=useState(true),[compact,setCompact]=useState(false),[follow,setFollow]=useState(true),[exporting,setExporting]=useState(false);
  const [notes,setNotes]=useState<Note[]>([]),[note,setNote]=useState<Note|undefined>(savedDraft),[dirty,setDirty]=useState(()=>!!savedDraft());
  const reader=useRef<ReturnType<typeof createLogPoller>|undefined>(undefined),consoleView=useRef<HTMLDivElement>(null);
  const deferredFilter=useDeferredValue(filter);
  const currentLog=logsProfile===selected?logs:'';
  const displayedLog=useMemo(()=>privateView?redactLog(currentLog):currentLog,[currentLog,privateView]);
  const parsed=useMemo(()=>parseLog(displayedLog),[displayedLog]);
  const filtered=useMemo(()=>selectLogLines(parsed,deferredFilter,severity),[parsed,deferredFilter,severity]);
  const severityCounts=useMemo(()=>({error:parsed.filter(line=>line.level==='error').length,warn:parsed.filter(line=>line.level==='warn').length}),[parsed]);
  const selectedProfile=workspace?.profiles.find(profile=>profile.id===selected);

  useEffect(()=>{
    const poller=createLogPoller({
      read:profileId=>request('logs:read',{profileId,filter:''}),
      onValue:(value,profileId)=>{setLogs(value);setLogsProfile(profileId);setError('');setUpdated(new Date());},
      onError:setError,onBusy:setLoading
    });
    reader.current=poller;
    return()=>{poller.dispose();reader.current=undefined;};
  },[]);
  useEffect(()=>{setLogs('');setError('');setUpdated(undefined);},[selected]);
  useEffect(()=>{reader.current?.configure({profileId:selected,live,active:tab==='console'});},[selected,live,tab]);
  useEffect(()=>{if(follow&&consoleView.current)consoleView.current.scrollTop=consoleView.current.scrollHeight;},[filtered,follow]);
  useEffect(()=>{if(dirty&&note)sessionStorage.setItem('raichi-note-draft',JSON.stringify(note));},[note,dirty]);
  useEffect(()=>{
    if(tab!=='notes')return;
    let active=true;
    request('notes:list',undefined).then(value=>{if(active)setNotes(value);}).catch(error=>{if(active)actions.toast(error.message);});
    return()=>{active=false;};
  },[tab]);

  async function save(){if(!note)return;const saved=await actions.run(()=>request('notes:save',note),'Note saved');if(saved){setNote(saved);setDirty(false);sessionStorage.removeItem('raichi-note-draft');setNotes(await request('notes:list',undefined));}}
  function change(patch:Partial<Note>){if(note){setNote({...note,...patch});setDirty(true);}}
  function diagnosticText(){
    return redactLog(selectLogLines(parsed,filter,severity,Number.MAX_SAFE_INTEGER).rows.map(line=>line.text).join('\n'));
  }
  async function copy(){try{await navigator.clipboard.writeText(diagnosticText());actions.toast('Copied matching lines with private details hidden.');}catch{actions.toast('Clipboard access was unavailable. Save diagnostics instead.');}}
  async function exportLog(){
    if(!selected)return;
    setExporting(true);
    try{const result=await request('logs:export',{profileId:selected,text:diagnosticText()});if(result.saved)actions.toast('Diagnostics saved with private details hidden.');}
    catch(error){actions.toast(error instanceof Error?redactLog(error.message):'Diagnostics could not be saved.');}
    finally{setExporting(false);}
  }

  return <><PageHeading eyebrow="MISSION CONTROL" title="Your workspace" description="Follow your game, find a problem, or keep your next idea close."/>
    <nav className="tabs"><button aria-current={tab==='console'?'page':undefined} onClick={()=>setTab('console')}><Terminal size={17}/>Console</button><button aria-current={tab==='notes'?'page':undefined} onClick={()=>setTab('notes')}><FileText size={17}/>Notes</button></nav>
    {tab==='console'?<section className="mission-console" aria-label="Game console">
      <div className="mission-console-top">
        <label className="mission-profile"><span>Game profile</span><select aria-label="Profile console" value={selected??''} onChange={event=>{const profile=workspace?.profiles.find(profile=>profile.id===event.target.value);if(profile)actions.select(profile);}}>{!workspace?.profiles.length&&<option value="">No profiles</option>}{workspace?.profiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>
        <div className="mission-console-actions">
          <Button className={live?'console-live is-active':'console-live'} aria-pressed={live} disabled={!selected} onClick={()=>setLive(value=>!value)}><Radio size={16}/>{live?'Live updates on':'Live updates off'}</Button>
          <Button aria-label="Refresh game log" disabled={!selected||loading} onClick={()=>reader.current?.refresh()}><RefreshCw size={16} className={loading?'spin':undefined}/>{loading?'Reading…':'Refresh'}</Button>
        </div>
      </div>
      <div className="mission-console-filters">
        <SearchField value={filter} onChange={setFilter} placeholder="Find a message, mod or error…" label="Filter game log"/>
        <label className="mission-severity"><span>Show</span><select aria-label="Log severity" value={severity} onChange={event=>setSeverity(event.target.value as LogFilter)}><option value="all">All messages</option><option value="error">Errors ({severityCounts.error})</option><option value="warn">Warnings ({severityCounts.warn})</option><option value="info">Information</option><option value="debug">Debug & trace</option><option value="other">Other messages</option></select></label>
      </div>
      <div className="mission-console-options">
        <div className="console-view-options"><label><input type="checkbox" checked={wrap} onChange={event=>setWrap(event.target.checked)}/>Wrap lines</label><label><input type="checkbox" checked={compact} onChange={event=>setCompact(event.target.checked)}/>Compact</label><label><input type="checkbox" checked={follow} onChange={event=>setFollow(event.target.checked)}/>Follow latest</label></div>
        <label className="console-private"><ShieldCheck size={15}/><input type="checkbox" checked={privateView} onChange={event=>setPrivateView(event.target.checked)}/>Hide private details</label>
      </div>
      {!privateView&&<p className="console-local-notice">Original details are visible only in this local view. Copy and Save diagnostics always hide private details.</p>}
      {error&&<div className="console-read-error" role="alert"><AlertCircle size={17}/><span>{redactLog(error)} {live?'Live updates will retry.':'Use Refresh to try again.'}</span></div>}
      <div className="mission-console-frame">
        <div className="console-frame-heading"><span><Terminal size={15}/>{selectedProfile?'Latest game log':'Game log'}</span><span className={live?'console-state is-live':'console-state'}><i/>{loading?'Reading log':live?'Live · every 2 seconds':'Manual refresh'}</span></div>
        <div ref={consoleView} className={`mission-log ${wrap?'is-wrapped':''} ${compact?'is-compact':''}`} role="region" aria-label="Log messages" aria-busy={loading} tabIndex={0}>
          {filtered.omitted>0&&<div className="console-truncation">Showing the latest 4,000 matching lines. Copy or Save diagnostics includes all {filtered.matched.toLocaleString()} matches.</div>}
          {filtered.rows.length?filtered.rows.map(line=><div className={`mission-log-line level-${line.level}`} key={line.number}><span className="console-line-number" aria-hidden="true">{line.number}</span><code>{line.text||' '}</code></div>):<div className="console-empty"><Terminal size={28}/><strong>{loading?'Reading your game log…':!selected?'Select a game profile':logs?'No matching messages':'No game log yet'}</strong><span>{logs?'Try another search or message level.':'Start Minecraft with this profile, then return here to follow its log.'}</span></div>}
        </div>
        <div className="console-frame-footer"><span>{filtered.matched.toLocaleString()} of {parsed.length.toLocaleString()} lines{updated&&` · Updated ${updated.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}`}</span><Button variant="quiet" disabled={!filtered.rows.length} onClick={()=>{if(consoleView.current)consoleView.current.scrollTop=consoleView.current.scrollHeight;}}><ArrowDown size={14}/>Latest</Button></div>
      </div>
      <footer className="mission-console-footer"><p><ShieldCheck size={15}/><span>Copy and save hide credentials, player IDs, server addresses and local paths. Review diagnostics before sharing. Reads are limited to the latest 2 MB.</span></p><div><Button disabled={!filtered.matched} onClick={copy}><Copy size={16}/>Copy matching lines</Button><Button disabled={!filtered.matched||exporting} onClick={exportLog}><Download size={16}/>{exporting?'Saving…':'Save diagnostics'}</Button></div></footer>
    </section>:<div className="notes-layout"><aside className="notes-list"><Button variant="primary" onClick={()=>{if(dirty){actions.toast('Save your current note first.');return;}setNote({id:crypto.randomUUID(),title:'Untitled note',body:'',modified:new Date().toISOString()});setDirty(true);}}><Plus size={16}/>New note</Button>{notes.map(value=><button key={value.id} aria-current={note?.id===value.id?'page':undefined} onClick={()=>{if(dirty){actions.toast('Save your current note first.');return;}setNote(value);setDirty(false);}}><strong>{value.title}</strong><small>{new Date(value.modified).toLocaleDateString()}</small></button>)}</aside>{note?<div className="note-editor"><div className="toolbar"><input aria-label="Note title" value={note.title} onChange={event=>change({title:event.target.value})}/><Button variant="primary" disabled={!dirty} onClick={save}><Save size={16}/>{dirty?'Save note':'Saved'}</Button><Button variant="quiet" aria-label="Delete note" onClick={()=>actions.run(async()=>{await request('notes:delete',{id:note.id});setNote(undefined);setDirty(false);sessionStorage.removeItem('raichi-note-draft');setNotes(await request('notes:list',undefined));},'Note deleted')}><Trash2 size={17}/></Button></div><textarea aria-label="Note contents" placeholder="Ideas, coordinates, building plans…" value={note.body} onChange={event=>change({body:event.target.value})}/><footer>{note.body.trim().split(/\s+/).filter(Boolean).length} words · {dirty?'Unsaved changes':'Saved locally'}</footer></div>:<Empty icon={<FileText size={36}/>} title="A place for your ideas" description="Create a note for builds, coordinates or your next adventure."/>}</div>}
  </>;
}
