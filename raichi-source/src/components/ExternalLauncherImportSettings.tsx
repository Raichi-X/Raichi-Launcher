import {useEffect,useState} from 'react';
import {ArrowRight,FolderInput,FolderOpen} from 'lucide-react';
import {actions,request} from '../state/workspace';
import {Button,Dialog} from './ui';
import {externalContentKinds,type ExternalContentKind,type ExternalImportReview,type ExternalLoader} from '../shared/external-launcher-import';
import type {VersionCatalog} from '../shared/contracts';
import '../styles/external-launcher-import.css';

const labels:Record<ExternalContentKind,string>={mods:'Mods',config:'Mod settings',resourcepacks:'Resource packs',shaderpacks:'Shaders',saves:'Worlds',schematics:'Schematics',screenshots:'Screenshots',settings:'Controls and video settings',servers:'Saved servers'};
const size=(bytes:number)=>bytes<1024**2?`${(bytes/1024).toFixed(1)} KB`:`${(bytes/1024**2).toFixed(1)} MB`;
export function ExternalLauncherImportSettings(){
  const[method,setMethod]=useState<'detect'|'folder'>('detect'),[name,setName]=useState('Imported Minecraft'),[version,setVersion]=useState(''),[loader,setLoader]=useState<ExternalLoader>('vanilla'),[loaderVersion,setLoaderVersion]=useState('');
  const[catalog,setCatalog]=useState<VersionCatalog>(),[review,setReview]=useState<ExternalImportReview>(),[selected,setSelected]=useState(''),[kinds,setKinds]=useState<ExternalContentKind[]>([]),[copySettings,setCopySettings]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState('');
  const profile=review?.profiles.find(row=>row.id===selected);
  useEffect(()=>{if(method!=='folder'||catalog)return;let current=true;void request('catalog:versions',undefined).then(value=>{if(current){setCatalog(value);setVersion(previous=>previous||value.latest.release);}}).catch(()=>{});return()=>{current=false;};},[method,catalog]);
  useEffect(()=>()=>{if(review)void request('externalImport:close',{ticket:review.ticket}).catch(()=>{});},[review?.ticket]);
  async function choose(){
    setBusy(true);setError('');setResult('');
    try{const next=await request('externalImport:review',method==='detect'?{mode:'detect'}:{mode:'folder',name,version,loader,loaderVersion});if(next){setReview(next);setSelected(next.profiles[0]?.id??'');setKinds([]);}}
    catch(reason){setError(reason instanceof Error?reason.message:'The launcher folder could not be reviewed.');}finally{setBusy(false);}
  }
  async function apply(){
    if(!review||!profile||busy)return;setBusy(true);setError('');
    try{const value=await request('externalImport:apply',{ticket:review.ticket,profileId:profile.id,kinds,copyLaunchSettings:copySettings});await actions.refresh();setResult(`${value.profile.name} is ready in Profiles. ${value.files} files (${size(value.bytes)}) copied into its own folder.`);setReview(undefined);}
    catch(reason){setError(reason instanceof Error?reason.message:'The selected installation could not be copied.');}finally{setBusy(false);}
  }
  const selectedFiles=profile?.categories.filter(row=>kinds.includes(row.kind)).reduce((sum,row)=>sum+row.files,0)??0;
  const selectedBytes=profile?.categories.filter(row=>kinds.includes(row.kind)).reduce((sum,row)=>sum+row.bytes,0)??0;
  return <section className="panel external-launcher-import" aria-label="Import from another launcher">
    <div className="setting-row"><div><strong><FolderInput size={18}/>Bring your existing Minecraft setup</strong><p>Copy an installation from the Minecraft Launcher, Prism, MultiMC or another launcher into Raichi.</p></div></div>
    <div className="external-import-methods" role="group" aria-label="Installation import method">
      <button className={method==='detect'?'selected':''} disabled={busy} onClick={()=>setMethod('detect')}><strong>Find installations</strong><span>Official .minecraft, Prism or MultiMC folder</span></button>
      <button className={method==='folder'?'selected':''} disabled={busy} onClick={()=>setMethod('folder')}><strong>Game folder</strong><span>Modrinth and other launchers · choose the version</span></button>
    </div>
    {method==='folder'&&<div className="external-import-fields">
      <label className="field-label">Profile name<input aria-label="Imported profile name" maxLength={80} value={name} disabled={busy} onChange={event=>setName(event.target.value)}/></label>
      <label className="field-label">Minecraft version<input aria-label="Imported Minecraft version" list="external-import-versions" placeholder="For example, 1.21.11" maxLength={80} value={version} disabled={busy} onChange={event=>setVersion(event.target.value)}/><datalist id="external-import-versions">{catalog?.versions.map(row=><option key={row.id} value={row.id}/>)}</datalist></label>
      <label className="field-label">Mod loader<select aria-label="Imported mod loader" disabled={busy} value={loader} onChange={event=>{setLoader(event.target.value as ExternalLoader);setLoaderVersion('');}}>{(['vanilla','fabric','quilt','forge','neoforge'] as const).map(value=><option key={value} value={value}>{value==='vanilla'?'Vanilla':value==='neoforge'?'NeoForge':value[0].toUpperCase()+value.slice(1)}</option>)}</select></label>
      {loader!=='vanilla'&&<label className="field-label">Loader version <small>Optional · automatic if blank</small><input aria-label="Imported loader version" maxLength={80} disabled={busy} value={loaderVersion} onChange={event=>setLoaderVersion(event.target.value)}/></label>}
    </div>}
    <div className="external-import-action"><p className="muted small">{method==='detect'?'Choose the official .minecraft folder, an individual Prism/MultiMC instance, or its instances folder.':'Open the source launcher’s instance folder, then choose the folder containing mods, config and saves. Match the version and loader shown in that launcher.'}</p><Button disabled={busy||method==='folder'&&(!name.trim()||!version.trim())} onClick={()=>void choose()}><FolderOpen size={16}/>{busy?'Reviewing…':'Choose source folder'}</Button></div>
    <p className="muted small">Review before copying. Your original setup stays in place; accounts and passwords are excluded.</p>
    {result&&<div role="status" className="inline-info"><ArrowRight size={17}/>{result}</div>}{error&&!review&&<p role="alert" className="setup-error">{error}</p>}
    {review&&<Dialog title="Import your Minecraft installation" busy={busy} onClose={()=>{if(!busy)setReview(undefined);}} footer={<><Button onClick={()=>{if(busy)void request('externalImport:close',{ticket:review.ticket});else setReview(undefined);}}>{busy?'Cancel import':'Close'}</Button><Button variant="primary" disabled={busy||!profile} onClick={()=>void apply()}>{busy?'Copying…':`Import profile${selectedFiles?` · ${selectedFiles} files`:''}`}</Button></>}>
      <label className="field-label">Source installation<select aria-label="Source installation" value={selected} disabled={busy} onChange={event=>{setSelected(event.target.value);setKinds([]);setError('');}}>{review.profiles.map(row=><option key={row.id} value={row.id}>{row.name} · {row.version} · {row.loader}</option>)}</select></label>
      {profile&&<><p className="path-label">{profile.source}</p><div className="external-import-selection"><strong>Choose what to bring</strong><Button variant="quiet" disabled={busy} onClick={()=>setKinds(kinds.length?[]:profile.categories.filter(row=>row.files).map(row=>row.kind))}>{kinds.length?'Clear selection':'Select all game content'}</Button></div>
        <fieldset className="modpack-categories"><legend>Game content</legend>{externalContentKinds.map(kind=>{const row=profile.categories.find(value=>value.kind===kind);return <label key={kind}><input type="checkbox" disabled={busy||!row?.files||!!row.blocked} checked={kinds.includes(kind)} onChange={event=>setKinds(current=>event.target.checked?[...current,kind]:current.filter(value=>value!==kind))}/><span>{labels[kind]}<small>{row?.blocked??`${row?.files??0} files · ${size(row?.bytes??0)}`}</small></span></label>;})}</fieldset>
        <label className="setting-row"><span><strong>Copy memory and window preferences</strong><small>{profile.settings.memoryMb} MB maximum memory · {profile.settings.width?`${profile.settings.width} × ${profile.settings.height}`:'Automatic window size'}</small></span><input type="checkbox" disabled={busy} checked={copySettings} onChange={event=>setCopySettings(event.target.checked)}/></label>
        <p className="inline-info">{selectedFiles} selected files · {size(selectedBytes)} · a new separate profile</p>{profile.notes.map((note,index)=><p key={index} className="muted small">{note}</p>)}
      </>}{review.warnings.map((warning,index)=><p key={index} className="muted small">{warning}</p>)}{error&&<p role="alert" className="setup-error">{error}</p>}
    </Dialog>}
  </section>;
}
