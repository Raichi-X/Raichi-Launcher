import {useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronDown,Copy,Ellipsis,FolderOpen,Pin,Plus,SlidersHorizontal} from 'lucide-react';
import {Button,Dialog,DialogDismiss,Spinner,Toggle} from './ui';
import {DuplicateInstanceDialog} from './DuplicateInstanceDialog';
import {actions,request,useWorkspace} from '../state/workspace';
import {defaultPlayerIdentity,playerName} from '../shared/player-identity';
import {activeSetup,playstyleId,playstyleLabel,playstyles,type PlaystyleInstallReview} from '../shared/playstyles';
import {recipeFor} from '../shared/playstyle-recipes';
import type {PlaystyleCategory} from '../shared/playstyles';
import type {DownloadJob,Profile} from '../shared/contracts';
import '../styles/playstyles.css';

type Mode={category:PlaystyleCategory}|{manage:true}|{pending:Profile}|{duplicate:Profile};
const rootLabel=(profile:Profile)=>profile.loader==='vanilla'?'Vanilla / Survival':'Original setup';
const setupLabel=(profile:Profile)=>{
  if(!profile.playstyle)return rootLabel(profile);
  const label=playstyleLabel(profile.playstyle.category);
  return profile.name===label?label:`${label} · ${profile.name}`;
};

export function PlaystyleMenu({root}:{root:Profile}){
  const {workspace}=useWorkspace(),profiles=workspace?.profiles??[root];
  const setups=profiles.filter(profile=>profile.playstyle?.parentId===root.id);
  const pinned=setups.filter(profile=>profile.favorite&&profile.playstyle?.recipe?.state!=='pending');
  const unpinned=setups.filter(profile=>!profile.favorite||profile.playstyle?.recipe?.state==='pending');
  const selected=activeSetup(root,profiles),[mode,setMode]=useState<Mode>();
  const [selecting,setSelecting]=useState(false);
  const [openMenu,setOpenMenu]=useState<'picker'|'options'>();
  const menu=useRef<HTMLDivElement>(null),menuButton=useRef<HTMLButtonElement>(null),pickerButton=useRef<HTMLButtonElement>(null),picker=useRef<HTMLDivElement>(null);
  const pickerId=useId();
  const close=()=>setMode(undefined);

  useEffect(()=>{
    if(!openMenu)return;
    const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node))setOpenMenu(undefined);};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpenMenu(undefined);(openMenu==='picker'?pickerButton:menuButton).current?.focus();}};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[openMenu]);

  useEffect(()=>{if(openMenu==='picker')picker.current?.querySelector<HTMLButtonElement>('button[aria-selected=true]')?.focus();},[openMenu]);
  function openDialog(next:Mode){setOpenMenu(undefined);setMode(next);}

  async function choose(value:string){
    setOpenMenu(undefined);
    if(value.startsWith('new:')){
      const category=value.slice(4);
      if(playstyleId(category))setMode({category});
      return;
    }
    const setup=setups.find(profile=>profile.id===value);
    if(setup?.playstyle?.recipe?.state==='pending'){setMode({pending:setup});return;}
    pickerButton.current?.focus();
    setSelecting(true);
    await actions.run(async()=>{await request('playstyles:select',{parentId:root.id,profileId:value});await actions.refresh();});
    setSelecting(false);
  }

  const option=(profile:Profile)=> <button type="button" key={profile.id} role="option" aria-selected={profile.id===selected.id} data-setup={profile.id} onClick={()=>void choose(profile.id)}><span>{setupLabel(profile)}{profile.playstyle?.recipe?.state==='pending'?' · Setup pending':''}</span>{profile.id===selected.id&&<Check size={14} aria-hidden/>}</button>;
  return <div className="playstyle-menu" ref={menu} data-open={openMenu??''}>
    <div className="playstyle-picker">
      <button ref={pickerButton} type="button" className="playstyle-select" aria-label="Playstyle" aria-haspopup="listbox" aria-expanded={openMenu==='picker'} aria-controls={pickerId} data-setup={selected.id} disabled={selecting} onClick={()=>setOpenMenu(value=>value==='picker'?undefined:'picker')}>
        <span>Playstyle</span><strong>{setupLabel(selected)}</strong><ChevronDown size={14} aria-hidden/>
      </button>
      {openMenu==='picker'&&<div ref={picker} id={pickerId} className="playstyle-picker-panel" role="listbox" aria-label="Playstyle setups" onKeyDown={event=>{
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        const rows=[...event.currentTarget.querySelectorAll('button')],index=rows.indexOf(document.activeElement as HTMLButtonElement);
        const next=event.key==='Home'?0:event.key==='End'?rows.length-1:event.key==='ArrowDown'?Math.min(rows.length-1,index+1):Math.max(0,index-1);
        event.preventDefault();rows[next]?.focus();
      }}>
        {pinned.length>0&&<div role="group" aria-label="Pinned setups" className="playstyle-pinned">
          <span aria-hidden="true"><Pin size={12}/>Pinned</span>
          {pinned.map(option)}
        </div>}
        {option(root)}
        {playstyles.map(style=><div role="group" aria-label={style.label} className="playstyle-picker-section" key={style.id}>
          {unpinned.filter(profile=>profile.playstyle?.category===style.id).map(option)}
          <button type="button" role="option" aria-selected={false} data-setup={'new:'+style.id} onClick={()=>void choose('new:'+style.id)}><span>New {style.label} setup</span><Plus size={13} aria-hidden/></button>
        </div>)}
      </div>}
    </div>
    <div className="playstyle-options">
      <button ref={menuButton} type="button" className="icon-button" aria-label={'Playstyle options for '+root.name} aria-expanded={openMenu==='options'} onClick={()=>setOpenMenu(value=>value==='options'?undefined:'options')}><Ellipsis size={18}/></button>
      {openMenu==='options'&&<div className="playstyle-options-panel">
        <Button variant="quiet" onClick={()=>openDialog({category:'custom'})}><Plus size={15}/>Create setup</Button>
        <Button variant="quiet" onClick={()=>openDialog({duplicate:selected})}><Copy size={15}/>Duplicate setup</Button>
        <Button variant="quiet" onClick={()=>openDialog({manage:true})}><SlidersHorizontal size={15}/>Manage setups</Button>
        <Button variant="quiet" onClick={()=>{setOpenMenu(undefined);void actions.run(()=>request('playstyles:openFolder',{profileId:selected.id}));}}><FolderOpen size={15}/>Open instance folder</Button>
      </div>}
    </div>
    {mode&&'category'in mode&&<CreateSetup key={mode.category} root={root} initial={mode.category} onClose={close} onCreate={profile=>profile.playstyle?.recipe?setMode({pending:profile}):close()}/>}
    {mode&&'pending'in mode&&<InstallPreset profile={mode.pending} onClose={close}/>}
    {mode&&'duplicate'in mode&&<DuplicateInstanceDialog profile={mode.duplicate} playstyleParentId={root.id} onClose={close} onCreated={close}/>}
    {mode&&'manage'in mode&&<ManageSetups root={root} setups={setups} onClose={close} onCreate={()=>setMode({category:'custom'})} onUse={id=>{close();void choose(id);}} onDuplicate={profile=>setMode({duplicate:profile})}/>}
  </div>;
}

function CreateSetup({root,initial,onClose,onCreate}:{root:Profile;initial:PlaystyleCategory;onClose:()=>void;onCreate:(profile:Profile)=>void}){
  const {workspace}=useWorkspace();
  const [category,setCategory]=useState(initial),[name,setName]=useState(''),[identity,setIdentity]=useState(defaultPlayerIdentity(workspace,root.id));
  const [share,setShare]=useState(true),[preset,setPreset]=useState(false),[working,setWorking]=useState(false),[error,setError]=useState('');
  const style=playstyles.find(row=>row.id===category)!;
  const loader=category==='survival'?'vanilla':root.loader;
  const recipe=recipeFor(category,root.version,loader);
  const valid=playerName(identity);
  async function create(){
    if(!valid)return;
    setWorking(true);setError('');
    try{
      const profile=await request('playstyles:create',{parentId:root.id,category,name:name.trim()||style.label,playerName:valid,shareKeybinds:share,useRecipe:preset&&Boolean(recipe)});
      await actions.refresh();onCreate(profile);
    }catch(cause){setError(cause instanceof Error?cause.message:'The setup could not be created.');}
    finally{setWorking(false);}
  }
  return <Dialog title="Create Playstyle setup" onClose={onClose} busy={working} footer={<>
    <DialogDismiss disabled={working}>Cancel</DialogDismiss>
    <Button variant="primary" disabled={working||!valid} onClick={create}>{working?'Creating…':preset&&recipe?'Review downloads':'Create setup'}</Button>
  </>}>
    <div className="playstyle-form">
      <label className="field-label">Playstyle<select value={category} disabled={working} onChange={event=>{const value=event.target.value;if(playstyleId(value)){setCategory(value);setPreset(false);}}}>{playstyles.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
      <p className="muted">{style.description} Minecraft {root.version} · {loader}</p>
      <label className="field-label">Setup name<input value={name} placeholder={style.label} maxLength={80} disabled={working} onChange={event=>setName(event.target.value)} autoFocus/></label>
      <label className="field-label">Local player name<input value={identity} maxLength={16} disabled={working} onChange={event=>setIdentity(event.target.value)}/></label>
      <Toggle label="Use my shared keybinds" value={share} disabled={working} onChange={setShare}/>
      {recipe?<Toggle label={recipe.label} description={recipe.notes} value={preset} disabled={working} onChange={setPreset}/>:category!=='survival'&&category!=='custom'&&<p className="inline-info">There’s no curated preset for this version and loader. This creates a base setup you can customize.</p>}
      {error&&<p className="setup-error" role="alert">{error}</p>}
    </div>
  </Dialog>;
}

const finished=(job:DownloadJob)=>['successful','failed','canceled'].includes(job.state);
function InstallPreset({profile,onClose}:{profile:Profile;onClose:()=>void}){
  const [review,setReview]=useState<PlaystyleInstallReview>(),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[job,setJob]=useState<DownloadJob>(),[revision,setRevision]=useState(0);
  useEffect(()=>{
    let live=true;
    setLoading(true);setError('');setReview(undefined);
    const check=async()=>{
      const jobs=await request('downloads:list',undefined);
      if(!live)return;
      const active=jobs.find(row=>row.profileId===profile.id&&!finished(row));
      if(active){setJob(active);return;}
      const plan=await request('playstyles:reviewInstall',{profileId:profile.id});
      if(live)setReview(plan);
    };
    void check().catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'The preset could not be reviewed.');}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[profile.id,revision]);
  useEffect(()=>{
    if(!job||finished(job))return;
    let live=true;
    const tick=()=>request('downloads:list',undefined).then(rows=>{
      if(!live)return;
      const row=rows.find(entry=>entry.id===job.id);
      if(row)setJob(row);
      else{setJob(undefined);setRevision(value=>value+1);}
    }).catch(()=>{});
    const timer=window.setInterval(tick,500);
    return()=>{live=false;window.clearInterval(timer);};
  },[job?.id,job?.state]);

  const plan=review?.plan;
  const canFinish=job?.state==='successful'||Boolean(plan&&plan.files.length&&plan.files.every(file=>file.present)&&!plan.blockers.length);
  async function run(){
    setWorking(true);setError('');
    try{
      if(canFinish){await request('playstyles:finish',{profileId:profile.id});await actions.refresh();onClose();}
      else if(review){const queued=await request('playstyles:install',{ticket:review.ticket});setJob(queued);setReview(undefined);}
    }catch(cause){setError(cause instanceof Error?cause.message:'The preset could not be installed.');setReview(undefined);setJob(undefined);}
    finally{setWorking(false);}
  }
  const retry=()=>{setJob(undefined);setRevision(value=>value+1);};
  return <Dialog title="Review preset downloads" busy={working} onClose={onClose} footer={<>
    <DialogDismiss disabled={working}>{job&&!finished(job)?'Run in background':'Close'}</DialogDismiss>
    {((!review&&error)||job?.state==='failed'||job?.state==='canceled')?<Button onClick={retry}>Review again</Button>:<Button variant="primary" disabled={working||loading||Boolean(job&&!finished(job))||Boolean(plan?.blockers.length)||(!review&&!canFinish)} onClick={run}>{canFinish?'Use this setup':'Install reviewed files'}</Button>}
  </>}>
    <p className="muted">{profile.name} · Minecraft {profile.version} · {profile.loader}</p>
    {loading&&<Spinner label="Checking published files…"/>}
    {plan&&<><h3>{plan.title}</h3><ul className="playstyle-files">{plan.files.map(file=><li key={file.versionId}><strong>{file.title}</strong><small>{file.name} · Modrinth · {Math.ceil(file.size/1024).toLocaleString()} KB{file.present?' · Already in this setup':''}</small></li>)}</ul>{plan.blockers.map(message=><p className="setup-error" key={message}>{message}</p>)}</>}
    {job&&<div className="playstyle-download" role="status"><strong>{job.state==='successful'?'Download verified':job.state}</strong>{job.totalBytes>0&&<progress max={job.totalBytes} value={job.bytes} aria-label="Preset download"/>}{job.error&&<p className="setup-error">{job.error}</p>}</div>}
    {error&&<p className="setup-error" role="alert">{error}</p>}
  </Dialog>;
}

function ManageSetups({root,setups,onClose,onUse,onCreate,onDuplicate}:{root:Profile;setups:Profile[];onClose:()=>void;onUse:(id:string)=>void;onCreate:()=>void;onDuplicate:(profile:Profile)=>void}){
  const [editing,setEditing]=useState<{profile:Profile;name:string}>(),[removing,setRemoving]=useState<Profile>(),[working,setWorking]=useState(false),[error,setError]=useState('');
  const run=async(operation:()=>Promise<unknown>)=>{
    setWorking(true);setError('');
    try{await operation();await actions.refresh();setRemoving(undefined);setEditing(undefined);}
    catch(cause){setError(cause instanceof Error?cause.message:'The setup could not be changed.');}
    finally{setWorking(false);}
  };
  return <Dialog title="Manage Playstyles" onClose={onClose} busy={working} className="playstyle-manage" footer={<><DialogDismiss disabled={working}>Done</DialogDismiss><Button variant="primary" disabled={working} onClick={onCreate}><Plus size={16}/>Create setup</Button></>}>
    <div className="playstyle-setups">{[root,...setups].map(profile=><article key={profile.id}>
      <div><strong>{profile.name}</strong><p>{profile.playstyle?playstyleLabel(profile.playstyle.category):rootLabel(root)} · {profile.loader}{profile.id===(root.activePlaystyleId??root.id)?' · Selected':''}{profile.playstyle&&profile.favorite?' · Pinned':''}</p><small className="path-label">{profile.gameDirectory}</small></div>
      <div className="launch-action-row">
        <Button variant="quiet" disabled={working} onClick={()=>onUse(profile.id)}>{profile.playstyle?.recipe?.state==='pending'?'Finish setup':'Use setup'}</Button>
        {profile.playstyle?.recipe?.state!=='pending'&&<Button variant="quiet" disabled={working} onClick={()=>onDuplicate(profile)}>Duplicate</Button>}
        {profile.playstyle&&profile.playstyle.recipe?.state!=='pending'&&<Button variant="quiet" disabled={working} onClick={()=>void run(()=>request('profiles:favorite',{id:profile.id,favorite:!profile.favorite}))}>
          <Pin size={14} aria-hidden/>{profile.favorite?'Unpin setup':'Pin setup'}
        </Button>}
        <Button variant="quiet" disabled={working} onClick={()=>void actions.run(()=>request('playstyles:openFolder',{profileId:profile.id}))}>Open folder</Button>
        {profile.id!==root.id&&<><Button variant="quiet" disabled={working} onClick={()=>{setRemoving(undefined);setEditing({profile,name:profile.name});}}>Rename</Button><Button variant="quiet" disabled={working} onClick={()=>{setEditing(undefined);setRemoving(profile);}}>Remove</Button></>}
      </div>
      {editing?.profile.id===profile.id&&<form className="playstyle-inline-form" onSubmit={event=>{event.preventDefault();void run(()=>request('profiles:rename',{id:profile.id,name:editing.name}));}}>
        <label className="field-label">New setup name<input value={editing.name} maxLength={80} disabled={working} onChange={event=>setEditing({...editing,name:event.target.value})} autoFocus/></label><Button type="submit" disabled={working||!editing.name.trim()}>Save name</Button><Button type="button" variant="quiet" disabled={working} onClick={()=>setEditing(undefined)}>Cancel</Button>
      </form>}
      {removing?.id===profile.id&&<><p className="inline-info">Remove this setup from Raichi? Its game folder and files are kept at the path above.</p><Button variant="danger" disabled={working} onClick={()=>void run(()=>request('profiles:remove',{id:profile.id}))}>Remove from Raichi</Button> <Button variant="quiet" disabled={working} onClick={()=>setRemoving(undefined)}>Cancel</Button></>}
    </article>)}</div>
    {error&&<p className="setup-error" role="alert">{error}</p>}
  </Dialog>;
}
