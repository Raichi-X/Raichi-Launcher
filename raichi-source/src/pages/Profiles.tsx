import {ContentTransferSettings} from '../components/ContentTransferDialog';
import {InstanceKeybindSettings,ProfileFolderSettings} from '../components/WorkspaceFolderSettings';
import{translateUi as tr}from'../state/locale';
import { useEffect, useRef, useState,type DragEvent,type ReactNode } from 'react';
import { Boxes, Check, FolderOpen, FolderInput, Grid2X2, List, Plus, Star, ArrowLeft, RefreshCw, Upload, File, Image, Layers, Compass, Package, Settings2, Terminal, Blocks, ChevronRight, CalendarDays, Sparkles, Pencil, Puzzle, Trash2, Archive,Download,Play } from 'lucide-react';
import { actions, request, useWorkspace } from '../state/workspace';
import { Button, Dialog, Empty, PageHeading, SearchField, Spinner, Toggle, Pending } from '../components/ui';
import type { Profile, ContentKind, Entry } from '../shared/contracts';
import { CreateProfile } from './ProfileCreation';
import {LaunchControl,ProfileLaunchSettings} from './Launch';
import {CustomComponentSettings} from '../components/CustomComponentSettings';
import {versionArtworkFor,versionKindFor} from '../shared/version-art';
import {ArtworkImage,ArtworkPicker} from '../components/ArtworkPicker';
import {VersionArtworkImage} from '../components/VersionArtworkImage';
import {VersionSwitchDialog} from '../components/VersionSwitchDialog';
import {WorldBackupsDialog} from './WorldBackups';
import {ImportProfileDialog,ExportProfileDialog} from './ProfilePortability';
import {CurrentContentUpdatesDialog} from '../components/CurrentContentUpdatesDialog';
import {WorldDataPacksDialog} from './WorldDataPacks';
import {MoveProfilesDialog,ProfileGroupFilter,ProfileGroupsDialog,useProfileGroups} from './ProfileGroups';
import {ResourcePackOrderDialog} from '../components/ResourcePackOrderDialog';
import {ModpackImportDialog,ExportModpackDialog} from '../components/ModpackImportDialog';
import {WorldExportDialog} from '../components/WorldExportDialog';
import {WorldQuickPlayDialog} from '../components/WorldQuickPlayDialog';
import{WorldCreationDialog}from'../components/WorldCreationDialog';
import {RemovalReviewDialog,RecoveryDialog} from '../components/WorldRecoveryDialogs';
import {ProfileGroupedLibrary,useProfileGroupLayout} from '../components/ProfileGroupedLibrary';
import {RaichiClientControl} from '../components/RaichiClientControl';
import {DuplicateInstanceDialog} from '../components/DuplicateInstanceDialog';
import {PlaystyleMenu} from '../components/Playstyles';
import {activeSetup,setupRoot} from '../shared/playstyles';
import {Copy,Ellipsis} from 'lucide-react';
export { CreateProfile };

function ContentArtwork({entry,kind,remote}:{entry:Entry;kind:ContentKind;remote?:string}){
  const [failed,setFailed]=useState<string[]>([]);
  useEffect(()=>setFailed([]),[entry.id,entry.preview,remote,kind]);
  const source=[entry.preview,remote].find((value):value is string=>!!value&&!failed.includes(value));
  return <div className="content-icon">{source?<img loading="lazy" decoding="async" src={source} alt="" onError={()=>setFailed(previous=>[...previous,source])}/>:entry.directory?<FolderOpen size={22}/>:kind==='mods'?<Puzzle size={22}/>:kind==='resourcepacks'?<Image size={22}/>:kind==='shaderpacks'?<Sparkles size={22}/>:kind==='saves'?<Blocks size={22}/>:kind==='schematics'?<Boxes size={22}/>:<Settings2 size={22}/>}</div>;
}

export function ProfileCard({profile,onOpen,onEditIdentity,onRemove,onSelect,onMoveGroup,onDuplicated,selected=false,list=false,dragHandle}:{profile:Profile;onOpen:()=>void;onEditIdentity?:()=>void;onRemove?:()=>void;onSelect?:()=>void;onMoveGroup?:()=>void;onDuplicated?:(p:Profile)=>void;selected?:boolean;list?:boolean;dragHandle?:ReactNode}) {
  const kind=versionKindFor(profile.version),art=versionArtworkFor(profile.version,kind);
  const [duplicate,setDuplicate]=useState(false);
  const menu=useRef<HTMLDetailsElement>(null);
  return <article className={'profile-card '+(list?'list ':'')+(selected?'profile-selected ':'')+'profile-card-premium'} data-loader={profile.loader.toLowerCase()} data-version-art={art.key}>
    <button className="profile-cover" onClick={onOpen} aria-label={'Open '+profile.name+', Minecraft '+profile.version+', '+art.title}>
      <VersionArtworkImage version={profile.version} className="profile-cover-image" alt="" /><ArtworkImage choice={profile.artwork} className="profile-cover-image"/>
      {kind==='snapshot'&&<span className="profile-preview-badge">Snapshot</span>}
      <span className="profile-cover-version">{profile.version}</span>
      <span className="profile-cover-caption">{art.title}</span>
    </button>
    <div className="profile-card-body">
      {onSelect&&<div className="profile-card-group-row"><label><input type="checkbox" checked={selected} aria-label={'Select profile '+profile.name} onChange={onSelect}/>Select</label>{dragHandle}<button className="profile-card-group-button" title={'Move '+profile.name+' to a group'} aria-label={'Move '+profile.name+' to a group'} onClick={onMoveGroup}><FolderInput size={12}/><span>{profile.group}</span></button></div>}
      <button className="plain profile-name" onClick={onOpen}>{profile.name}</button>
      <p><strong>{profile.loader}</strong><span> · </span>{profile.source==='existing'?'Connected setup':'Offline profile'}</p>
      <footer><span>{art.series}</span><div className="profile-card-actions">{onEditIdentity&&<button className="icon-button" aria-label={'Edit offline name for '+profile.name} title="Edit offline name" onClick={event=>{event.stopPropagation();onEditIdentity();}}><Pencil size={16}/></button>}<button className={'icon-button '+(profile.favorite?'favorite':'')} aria-label={profile.favorite?'Remove favorite':'Favorite profile'} onClick={()=>actions.run(async()=>{await request('profiles:favorite',{id:profile.id,favorite:!profile.favorite});await actions.refresh();})}><Star size={17} fill={profile.favorite?'currentColor':'none'}/></button>{onRemove&&<button className="icon-button" aria-label={'Remove profile '+profile.name} title={tr("Remove profile")} onClick={onRemove}><Trash2 size={16}/></button>}{onDuplicated&&<details ref={menu} className="instance-actions" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}} onKeyDown={event=>{if(event.key==='Escape'&&menu.current?.open){menu.current.open=false;menu.current.querySelector('summary')?.focus();event.stopPropagation();}}}><summary className="icon-button" aria-label={'Instance options for '+profile.name} title="Instance options"><Ellipsis size={17}/></summary><button className="button quiet" onClick={()=>{if(menu.current)menu.current.open=false;setDuplicate(true);}}><Copy size={15}/>Duplicate instance</button></details>}</div></footer>
    </div>
    {duplicate&&onDuplicated&&<DuplicateInstanceDialog profile={profile} onClose={()=>setDuplicate(false)} onCreated={result=>{setDuplicate(false);onDuplicated(result);}}/>}
  </article>;
}
function DeleteProfileDialog({profile,onClose,onRemoved}:{profile:Profile;onClose:()=>void;onRemoved?:()=>void}){
  const [busy,setBusy]=useState(false);
  async function remove(){setBusy(true);try{const result=await actions.run(async()=>{await request('profiles:remove',{id:profile.id});await actions.refresh();return true;},'Profile removed. Minecraft files were kept.');if(result){onClose();onRemoved?.();}}finally{setBusy(false);}}
  return <Dialog title={'Remove '+profile.name+'?'} onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>{tr("Keep profile")}</Button><Button variant="danger" disabled={busy} onClick={()=>void remove()}>{busy?'Removing…':'Remove profile'}</Button></>}><p>Remove this profile from Raichi. Your worlds, mods, resource packs, settings and game files stay where they are.</p><p className="muted">The game folder below is kept, including any private profile data. Other profiles continue using their shared content.</p><p className="path-label">{profile.gameDirectory}</p></Dialog>;
}
export function OfflineIdentityDialog({profile,relatedProfiles,onClose}:{profile:Profile;relatedProfiles?:Profile[];onClose:()=>void}) {
  const {workspace}=useWorkspace();
  const current=workspace?.profiles.find(row=>row.id===profile.id)??profile;
  const [profileName,setProfileName]=useState(current.name);
  const [playerName,setPlayerName]=useState(current.launch?.playerName??'');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setProfileName(current.name);setPlayerName(current.launch?.playerName??'');},[profile.id,current.name,current.launch?.playerName]);
  async function save(){
    setBusy(true);
    const saved=await actions.run(async()=>{
      if(profileName.trim()!==current.name)await request('profiles:rename',{id:profile.id,name:profileName.trim()});
      if(playerName!==(current.launch?.playerName??''))await Promise.all((relatedProfiles?.length?relatedProfiles:[current]).map(row=>request('launch:settings',{profileId:row.id,settings:{memoryMb:row.launch?.memoryMb??4096,minMemoryMb:row.launch?.minMemoryMb??512,width:row.launch?.width??0,height:row.launch?.height??0,javaPath:row.launch?.javaPath??'',loaderVersion:row.launch?.loaderVersion??'',playerName,jvmArguments:row.launch?.jvmArguments??[]},client:row.client})));
      await actions.refresh();
      return true;
    },'Offline profile updated');
    setBusy(false);
    if(saved)onClose();
  }
  return <Dialog title={tr("Edit offline identity")} onClose={()=>{if(!busy)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>{tr("Cancel")}</Button><Button variant="primary" disabled={busy||!profileName.trim()||!/^[A-Za-z0-9_]{3,16}$/.test(playerName)} onClick={()=>void save()}>{busy?'Saving…':'Save identity'}</Button></>}>
    <p className="muted">Change the profile label and the local Minecraft name used when this profile launches.</p>
    <label className="field-label">Profile label<input autoFocus value={profileName} onChange={event=>setProfileName(event.target.value)} maxLength={80}/></label>
    <label className="field-label">{tr("Offline player name")}<input value={playerName} onChange={event=>setPlayerName(event.target.value)} maxLength={16} autoComplete="off"/></label>
    <p className="muted small">Use 3–16 letters, numbers, or underscores. This local name is for offline sessions; it does not change a Microsoft account name.</p>
  </Dialog>;
}
export function Profiles({onOpen}:{onOpen:(profile:Profile)=>void}) {
  const [importModpack,setImportModpack]=useState(false);
  const [importProfile,setImportProfile]=useState(false);
  const {workspace,loading}=useWorkspace();const [query,setQuery]=useState('');const [view,setView]=useState<'grid'|'list'>('grid');const [create,setCreate]=useState(false);const [identity,setIdentity]=useState<Profile>();const [remove,setRemove]=useState<Profile>();const [filter,setFilter]=useState('all');const [sort,setSort]=useState('recent');
  const {catalog,setCatalog,error:groupsError,retry:retryGroups}=useProfileGroups(workspace?.revision);
  const groupLayout=useProfileGroupLayout(catalog,workspace?.runtime.home??workspace?.preferences.linkedDirectory??'');
  const [groupId,setGroupId]=useState('all');const [manageGroups,setManageGroups]=useState(false);const [selection,setSelection]=useState<string[]>([]);const [moving,setMoving]=useState<string[]>();
  useEffect(()=>{if(catalog&&groupId!=='all'&&!catalog.groups.some(group=>group.id===groupId))setGroupId('all');},[catalog,groupId]);
  useEffect(()=>setSelection(previous=>previous.filter(id=>workspace?.profiles.some(profile=>profile.id===id))),[workspace?.revision]);
  const rows=workspace?.profiles.filter(p=>!p.playstyle&&(filter!=='favorites'||p.favorite)&&(groupId==='all'||catalog?.memberships[p.id]===groupId)&&`${p.name} ${p.version} ${p.loader} ${p.group}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='favorites'?Number(b.favorite)-Number(a.favorite):String(b.lastPlayed??'').localeCompare(String(a.lastPlayed??'')))??[];
  const selectedVisible=rows.filter(profile=>selection.includes(profile.id));
  const movingProfiles=workspace?.profiles.filter(profile=>moving?.includes(profile.id))??[];
  function toggleSelection(id:string){setSelection(previous=>previous.includes(id)?previous.filter(value=>value!==id):[...previous,id]);}
  function selectVisible(){setSelection(previous=>selectedVisible.length===rows.length?previous.filter(id=>!rows.some(profile=>profile.id===id)):[...new Set([...previous,...rows.map(profile=>profile.id)])]);}
  const card=(p:Profile,dragHandle?:ReactNode)=><ProfileCard key={p.id} profile={p} dragHandle={dragHandle} list={view==='list'} selected={selection.includes(p.id)} onSelect={catalog?()=>toggleSelection(p.id):undefined} onMoveGroup={()=>setMoving([p.id])} onEditIdentity={()=>setIdentity(p)} onRemove={()=>setRemove(p)} onOpen={()=>onOpen(p)} onDuplicated={onOpen}/>;
  return <><PageHeading eyebrow="YOUR LIBRARY" title={tr("Profiles")} description="Keep every Minecraft setup exactly how you like it." actions={<><Button onClick={()=>setImportModpack(true)}><Package size={17}/>{tr("Import modpack")}</Button><Button onClick={()=>setImportProfile(true)}><Archive size={17}/>{tr("Import profile")}</Button><Button variant="primary" onClick={()=>setCreate(true)}><Plus size={18}/>{tr("Create profile")}</Button></>}/><div className="toolbar"><div className="segmented"><button aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>{tr("All profiles")}</button><button aria-pressed={filter==='favorites'} onClick={()=>setFilter('favorites')}><Star size={14}/>{tr("Favorites")}</button></div><SearchField value={query} onChange={setQuery} placeholder="Search profiles, versions or loaders…"/><select aria-label={tr("Sort profiles")} value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">{tr("Recently played")}</option><option value="name">{tr("Name")}</option><option value="favorites">{tr("Favorites first")}</option></select><div className="segmented icon-segment"><button aria-pressed={view==='grid'} aria-label={tr("Grid view")} onClick={()=>setView('grid')}><Grid2X2 size={17}/></button><button aria-pressed={view==='list'} aria-label={tr("List view")} onClick={()=>setView('list')}><List size={17}/></button></div></div>
    <ProfileGroupFilter catalog={catalog} value={groupId} onChange={setGroupId} onManage={()=>setManageGroups(true)} layoutControl={<Button className="profile-group-layout-button" aria-pressed={groupLayout.layout.grouped} disabled={!catalog||!groupLayout.scope} onClick={()=>groupLayout.setGrouped(!groupLayout.layout.grouped)}><Layers size={16}/>Group sections</Button>}/>{groupsError&&<div className="profile-group-error profile-groups-status" role="alert"><span>{groupsError}</span><Button onClick={retryGroups}>Retry groups</Button></div>}{groupLayout.storageError&&<p className="profile-group-error" role="alert">{groupLayout.storageError}</p>}
    {catalog&&(rows.length>0||selection.length>0)&&<div className="profile-group-selection"><div><Button variant="quiet" disabled={!rows.length} onClick={selectVisible}>{rows.length>0&&selectedVisible.length===rows.length?'Deselect visible':'Select visible'}</Button><span>{selection.length} selected{selection.length>selectedVisible.length?' · '+(selection.length-selectedVisible.length)+' outside this view':''}</span></div>{selection.length>0&&<div><Button onClick={()=>setSelection([])}>Clear selection</Button><Button onClick={()=>setMoving([...selection])}><FolderInput size={15}/>Move to group</Button></div>}</div>}
    <p className="section-count">{rows.length} {rows.length===1?'profile':'profiles'}</p>{loading?<Spinner/>:catalog&&groupLayout.layout.grouped?<ProfileGroupedLibrary catalog={catalog} profiles={rows} allProfiles={workspace?.profiles??[]} selection={selection} scope={groupLayout.scope} layout={groupLayout.layout} onToggle={groupLayout.toggle} onChanged={setCatalog} onMoved={ids=>setSelection(previous=>previous.filter(id=>!ids.includes(id)))} onMoveProfiles={setMoving} onRefresh={()=>{retryGroups();void actions.refresh();}} renderCard={card} list={view==='list'} groupId={groupId} searching={Boolean(query.trim())} filtered={Boolean(query.trim())||filter!=='all'}/>:rows.length?<div className={`profile-grid profile-library-grid ${view==='list'?'list-view':''}`}>{rows.map(p=>card(p))}</div>:<Empty icon={<Boxes size={38}/>} title={groupId!=='all'?'No profiles in this view':'Make room for your next world'} description={query?'No profiles match your search.':groupId!=='all'?'Move profiles into this group from All groups, or change the current filters.':'Create a profile to get started.'} action={groupId!=='all'?<Button onClick={()=>{setGroupId('all');setFilter('all');setQuery('');}}>Show all profiles</Button>:<Button onClick={()=>setCreate(true)}><Plus size={16}/>{tr("Create profile")}</Button>}/>} {manageGroups&&catalog&&<ProfileGroupsDialog catalog={catalog} onChanged={setCatalog} onClose={()=>setManageGroups(false)}/>} {moving&&catalog&&movingProfiles.length>0&&<MoveProfilesDialog profiles={movingProfiles} catalog={catalog} onChanged={result=>{setCatalog(result);setSelection([]);}} onClose={()=>setMoving(undefined)}/>} {importModpack&&<ModpackImportDialog onClose={()=>setImportModpack(false)} onImported={profile=>{setImportModpack(false);onOpen(profile);}}/>} {importProfile&&<ImportProfileDialog onClose={()=>setImportProfile(false)} onImported={profile=>{setImportProfile(false);onOpen(profile);}}/>}{create&&<CreateProfile onClose={()=>setCreate(false)} onCreated={p=>{setCreate(false);onOpen(p);}}/>}{identity&&<OfflineIdentityDialog profile={identity} onClose={()=>setIdentity(undefined)}/ >}{remove&&<DeleteProfileDialog profile={remove} onClose={()=>setRemove(undefined)}/>}</>;
}
const tabs:{id:ContentKind|'settings';label:string;icon:typeof Package}[]=[{id:'mods',label:'Mods',icon:Package},{id:'resourcepacks',label:'Resource packs',icon:Layers},{id:'shaderpacks',label:'Shaders',icon:Image},{id:'saves',label:'Worlds',icon:Compass},{id:'schematics',label:'Schematics',icon:Boxes},{id:'config',label:'Configuration',icon:File},{id:'settings',label:'Settings',icon:Settings2}];
function ProfileIdentitySettings({profile}:{profile:Profile}){
  const {workspace}=useWorkspace();const current=workspace?.profiles.find(row=>row.id===profile.id)??profile;const [name,setName]=useState(current.name);const [playerName,setPlayerName]=useState(current.launch?.playerName??'');const [busy,setBusy]=useState(false);
  useEffect(()=>{setName(current.name);setPlayerName(current.launch?.playerName??'');},[profile.id,current.name,current.launch?.playerName]);
  async function save(){setBusy(true);await actions.run(async()=>{if(name.trim()!==current.name)await request('profiles:rename',{id:profile.id,name:name.trim()});if(playerName!==(current.launch?.playerName??''))await request('launch:settings',{profileId:profile.id,settings:{memoryMb:current.launch?.memoryMb??4096,minMemoryMb:current.launch?.minMemoryMb??512,width:current.launch?.width??0,height:current.launch?.height??0,javaPath:current.launch?.javaPath??'',loaderVersion:current.launch?.loaderVersion??'',playerName,jvmArguments:current.launch?.jvmArguments??[]},client:current.client});await actions.refresh();},'Profile identity saved');setBusy(false);}
  return <section className="panel profile-identity-settings"><div className="section-heading"><div><h2>{tr("Offline profile identity")}</h2><p className="muted">Edit this profile label and its local player name. Each profile keeps its own name.</p></div><Button variant="primary" disabled={busy||!name.trim()||!/^[A-Za-z0-9_]{3,16}$/.test(playerName)} onClick={() => void save()}>{busy?'Saving…':'Save identity'}</Button></div><div className="field-pair"><label className="field-label">{tr("Profile name")}<input value={name} onChange={event=>setName(event.target.value)} maxLength={80}/></label><label className="field-label">{tr("Offline player name")}<input value={playerName} onChange={event=>setPlayerName(event.target.value)} maxLength={16}/></label></div><p className="muted small">Local name format: 3–16 letters, numbers or underscores. Local-only play; this does not sign in to a Microsoft account.</p></section>;
}
export function ProfileDetails({profile,onBack}:{profile:Profile;onBack:()=>void}) {
  const {workspace}=useWorkspace(),profiles=workspace?.profiles??[profile];
  const root=setupRoot(profile,profiles),setup=activeSetup(root,profiles);
  const [tab,setTab]=useState<ContentKind|'settings'>('mods');
  return <ProfileSetupDetails key={setup.id} profile={setup} root={root} hasVariants={profiles.some(row=>row.playstyle?.parentId===root.id)} tab={tab} setTab={setTab} onBack={onBack}/>;
}

function ProfileSetupDetails({profile,root,hasVariants,tab,setTab,onBack}:{profile:Profile;root:Profile;hasVariants:boolean;tab:ContentKind|'settings';setTab:(tab:ContentKind|'settings')=>void;onBack:()=>void}) {
  const [packOrder,setPackOrder]=useState(false);
  const [exportModpack,setExportModpack]=useState(false);
  const [dataPackWorld,setDataPackWorld]=useState<Entry>();
  const [exportWorld,setExportWorld]=useState<Entry>();
  const [playWorld,setPlayWorld]=useState<Entry>();
  const [createWorld,setCreateWorld]=useState(false);
  const [removeWorld,setRemoveWorld]=useState<Entry>();
  const [worldRecovery,setWorldRecovery]=useState(false);
  const [checkUpdates,setCheckUpdates]=useState(false);
  const [exportProfile,setExportProfile]=useState(false);
  const [dropActive,setDropActive]=useState(false);
  const [query,setQuery]=useState('');
  const [rows,setRows]=useState<Entry[]>([]);
  const [contentIcons,setContentIcons]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  const [pending,setPending]=useState<string>();
  const [batchBusy,setBatchBusy]=useState(false);
  const [importBusy,setImportBusy]=useState(false);
  const [contentNotice,setContentNotice]=useState('');
  const [showBackups,setShowBackups]=useState(false);
  const [backupBusy,setBackupBusy]=useState<string>();
  const [backupError,setBackupError]=useState('');
  const [backupRetry,setBackupRetry]=useState<Entry>();
  const backupLock=useRef(false);
  const [deleteProfile,setDeleteProfile]=useState(false);
  const [switchVersion,setSwitchVersion]=useState(false);
  const [editIdentity,setEditIdentity]=useState(false);
  const {workspace}=useWorkspace();
  useEffect(()=>window.raichi?.onWorkspaceChanged(()=>setRevision(v=>v+1)),[]);
  useEffect(()=>{setQuery('');setContentNotice('');},[profile.id,tab]);
  useEffect(()=>{setShowBackups(false);setBackupError('');setBackupRetry(undefined);},[profile.id]);
  useEffect(()=>{
    let canceled=false;
    setError('');
    if(tab==='settings'){setLoading(false);return;}
    setLoading(true);
    setContentIcons({});
    request('content:list',{profileId:profile.id,kind:tab})
      .then(value=>{if(!canceled){setRows(value);setLoading(false);if(['mods','resourcepacks','shaderpacks'].includes(tab))void request('content:icons',{profileId:profile.id,kind:tab}).then(icons=>{if(!canceled)setContentIcons(icons);}).catch(()=>{});}})
      .catch(e=>{if(!canceled){setError(e.message);setLoading(false);}});
    return()=>{canceled=true;};
  },[profile.id,tab,revision,workspace?.revision]);
  const filtered=rows.filter(e=>e.name.toLowerCase().includes(query.toLowerCase()));
  const enabledMods=rows.filter(entry=>!entry.directory&&/^.+\.jar$/i.test(entry.id));
  const disabledMods=rows.filter(entry=>!entry.directory&&/^.+\.jar\.disabled$/i.test(entry.id));
  const usesLinkedDirectory=!!workspace&&profile.gameDirectory.replace(/[\\/]+$/,'').toLowerCase()===workspace.preferences.linkedDirectory.replace(/[\\/]+$/,'').toLowerCase();
  const contentScope=profile.privateContent?'Profile':'Shared';
  async function prepareProfileMods():Promise<boolean>{return true;}
  async function toggle(entry:Entry){
    if(pending===entry.id)return;
    setPending(entry.id);
    try{
      if(!await prepareProfileMods())return;
      await actions.run(()=>request('content:toggle',{profileId:profile.id,id:entry.id,enabled:!entry.enabled}),entry.enabled?'Mod disabled for next launch':'Mod enabled for next launch');
      setRevision(v=>v+1);
    }finally{setPending(undefined);}
  }
  async function toggleAllMods(){
    if(batchBusy||enabledMods.length+disabledMods.length===0)return;
    const turnOn=disabledMods.length>0;
    setBatchBusy(true);
    try{
      if(!await prepareProfileMods())return;
      if(turnOn){
        const result=await actions.run(()=>request('content:enableAllMods',{profileId:profile.id}));
        if(result){setRevision(v=>v+1);const message=result.enabled+' mods enabled · '+result.skipped+' identical saved copies kept off';actions.toast(message);setContentNotice(message+(result.conflicts.length?'. '+result.conflicts.join(' '):''));}
      }else{
        const result=await actions.run(()=>request('content:disableAllMods',{profileId:profile.id}));
        if(result){setRevision(v=>v+1);actions.toast(result.disabled+' shared mods disabled');}
      }
    }finally{setBatchBusy(false);}
  }
  async function importContent(mode:'files'|'folders'='files'){
    if(tab==='settings'||importBusy||backupLock.current)return;setImportBusy(true);
    try{const result=await actions.run(()=>request('content:import',{profileId:profile.id,kind:tab,mode}));if(result){setRevision(v=>v+1);actions.toast(result.imported+' imported · '+result.skipped+' skipped');setContentNotice(result.warnings?.join(' ')??'');}}
    finally{setImportBusy(false);}
  }
  const acceptsDroppedFiles=tab!=='settings'&&['mods','resourcepacks','shaderpacks','schematics','saves','config'].includes(tab);
  function handleFileDrag(event:DragEvent<HTMLElement>){if(!Array.from(event.dataTransfer.types).includes('Files'))return;event.preventDefault();event.dataTransfer.dropEffect=acceptsDroppedFiles?'copy':'none';if(acceptsDroppedFiles)setDropActive(true);}
  function handleFileDragLeave(event:DragEvent<HTMLElement>){if(event.relatedTarget instanceof Node&&event.currentTarget.contains(event.relatedTarget))return;setDropActive(false);}
  async function handleFileDrop(event:DragEvent<HTMLElement>){if(!Array.from(event.dataTransfer.types).includes('Files'))return;event.preventDefault();event.stopPropagation();setDropActive(false);if(!acceptsDroppedFiles||importBusy)return;const files=Array.from(event.dataTransfer.files);if(!files.length)return;setImportBusy(true);setContentNotice('');try{const result=await window.raichi?.importDroppedFiles(profile.id,tab as ContentKind,files);if(!result)throw new Error('Open Raichi to import these files.');if(!result.ok)throw new Error(result.error.message);const value=result.value;setRevision(revision=>revision+1);const message=value.imported+' imported · '+value.skipped+' skipped';actions.toast(message);setContentNotice(value.warnings?.join(' ')??message);}catch(reason){const message=reason instanceof Error?reason.message:'The dropped files could not be imported.';setContentNotice(message);actions.toast(message);}finally{setImportBusy(false);}}
  async function backupWorld(entry:Entry){
    if(!entry.directory||backupLock.current||importBusy)return;
    backupLock.current=true;setBackupBusy(entry.id);setBackupError('');setBackupRetry(undefined);
    try{
      const backup=await request('worldBackups:create',{profileId:profile.id,worldId:entry.id});
      const message='Backup saved for '+backup.name+'. Open Backups to restore a copy.';
      actions.toast(message);setContentNotice(message);
    }catch(reason){setBackupError(reason instanceof Error?reason.message:'The world backup could not be created.');setBackupRetry(entry);}
    finally{backupLock.current=false;setBackupBusy(undefined);}
  }
  return <>
    <Button variant="quiet" onClick={onBack}><ArrowLeft size={17}/>{tr("All versions")}</Button>
    <div className="profile-detail-hero" data-version-art={versionArtworkFor(profile.version).key}>
      <VersionArtworkImage version={profile.version} className="profile-detail-artwork" alt=""/><ArtworkImage choice={profile.artwork} className="profile-detail-artwork"/><div className="profile-emblem"><Layers size={40}/></div>
      <div><span className="eyebrow">{profile.loader.toUpperCase()} · {profile.version}</span><h1>{root.name}</h1><p>{profile.gameDirectory}</p></div>
      <div className="profile-detail-actions"><Button onClick={()=>setEditIdentity(true)}><Pencil size={15}/>Edit offline name</Button><Button onClick={()=>setSwitchVersion(true)}>{hasVariants?<Plus size={16}/>:<RefreshCw size={16}/>} {hasVariants?'New version profile':'Switch version'}</Button><PlaystyleMenu root={root}/><LaunchControl profile={profile}/></div>
    </div>
    <nav className="tabs" aria-label="Profile sections">{tabs.map(t=><button key={t.id} aria-current={tab===t.id?'page':undefined} onClick={()=>setTab(t.id)}><t.icon size={16}/>{t.label}</button>)}</nav>
    <section className={`tab-page${dropActive?' is-file-drop-active':''}`} key={tab} onDragEnter={handleFileDrag} onDragOver={handleFileDrag} onDragLeave={handleFileDragLeave} onDrop={event=>void handleFileDrop(event)}>
      {dropActive&&<div className="content-drop-overlay" role="status"><Upload size={25}/><strong>Drop files to add to {tabs.find(row=>row.id===tab)?.label}</strong><span>Raichi checks file types and keeps existing files unchanged.</span></div>}
      {tab==='settings'?<>
        <PageHeading title={tr("Profile settings")} description="Edit the local identity and manage this profile’s game folder."/>
        <ProfileIdentitySettings profile={profile}/><ProfileArtworkSettings profile={profile}/>
        <div className="panel">
          <ProfileFolderSettings profile={profile}/><InstanceKeybindSettings profile={profile}/><ContentTransferSettings profile={profile}/>
          <div className="setting-row"><div><strong>Portable profile</strong><p className="muted small">Save your version and loader, with only the content files you select.</p></div><Button onClick={()=>setExportProfile(true)}><Upload size={16}/>Export profile</Button></div>
          <div className="setting-row"><div><strong>Modrinth modpack</strong><p className="muted small">Export a .mrpack with only the local files you select.</p></div><Button onClick={()=>setExportModpack(true)}><Package size={16}/>Export Modrinth pack</Button></div>
          <div className="setting-row"><div><strong>{tr("Remove profile")}</strong><p className="muted small">Remove this launcher entry while keeping its game folder and shared content.</p></div><Button variant="danger" onClick={()=>setDeleteProfile(true)}><Trash2 size={16}/>{tr("Remove profile")}</Button></div>
        </div>
        {!!profile.importNotes?.length&&<section className="panel"><h3>Imported settings adjustments</h3><p className="muted small">The previous launcher’s files were preserved. These adjustments keep imported settings within the current launcher’s supported bounds.</p>{profile.importNotes.map((note,index)=><p className="muted small" key={index}>{note}</p>)}</section>}
        <RaichiClientControl profile={profile}/>
        <ProfileLaunchSettings profile={profile}/>
        <CustomComponentSettings profile={profile}/>
      </>:<>
        <div className="toolbar">
          <SearchField value={query} onChange={setQuery} placeholder={'Search '+tabs.find(t=>t.id===tab)?.label.toLowerCase()+'…'}/>
          <span className="section-count">{filtered.length} items</span><div className="spacer"/>
          <Button variant="quiet" aria-label="Refresh content" onClick={()=>setRevision(v=>v+1)}><RefreshCw size={18}/></Button>
          {['mods','resourcepacks','shaderpacks'].includes(tab)&&<Button disabled={importBusy||batchBusy||pending!==undefined} onClick={()=>setCheckUpdates(true)}><RefreshCw size={16}/>Check updates</Button>}
          {tab==='resourcepacks'&&<Button disabled={importBusy} onClick={()=>setPackOrder(true)}><Layers size={16}/>Pack order</Button>}
          {tab==='saves'&&<Button disabled={backupBusy!==undefined||importBusy} onClick={()=>setCreateWorld(true)}><Plus size={17}/>Create world</Button>}{tab==='saves'&&<Button disabled={backupBusy!==undefined||importBusy} onClick={()=>setWorldRecovery(true)}><Archive size={17}/>World recovery</Button>}{tab==='saves'&&<Button disabled={backupBusy!==undefined||importBusy} onClick={()=>setShowBackups(true)}><Archive size={17}/>Backups</Button>}
          {tab==='mods'&&<div className="mods-bulk-switch" data-state={enabledMods.length===0?'off':disabledMods.length===0?'on':'mixed'}>
            <span className="mods-bulk-icon"><Package size={17}/></span>
            <span className="mods-bulk-copy"><strong>{contentScope} mods</strong><small>{enabledMods.length} active · {disabledMods.length} off in this Minecraft folder</small></span>
            <button className="mods-master-toggle" type="button" role="switch" aria-checked={enabledMods.length>0&&disabledMods.length===0} aria-label={disabledMods.length?'Enable all '+contentScope.toLowerCase()+' mods':'Disable all '+contentScope.toLowerCase()+' mods'} title={enabledMods.length+disabledMods.length===0?'Add mods to the shared Minecraft folder first':disabledMods.length?'Enable every mod in the shared Minecraft folder':'Disable every mod in the shared Minecraft folder'} disabled={batchBusy||enabledMods.length+disabledMods.length===0} onClick={()=>void toggleAllMods()}><span><Check size={12}/></span></button>
            <span className="mods-bulk-action">{batchBusy?'Working…':enabledMods.length+disabledMods.length===0?'Add mods':disabledMods.length?'Enable all':'Disable all'}</span>
          </div>}
          <Button onClick={()=>actions.run(async()=>{if(tab==='mods'&&!await prepareProfileMods())return;await request('content:open',{profileId:profile.id,kind:tab});})}><FolderOpen size={17}/>Open folder</Button>
          {tab==='saves'&&<Button disabled={importBusy||backupBusy!==undefined} onClick={()=>void importContent('folders')}><FolderOpen size={17}/>Import folders</Button>}
          {['mods','resourcepacks','shaderpacks','schematics','saves','config'].includes(tab)&&<Button variant="primary" disabled={importBusy||backupBusy!==undefined} onClick={()=>void importContent()}><Upload size={17}/>{importBusy?'Importing…':tab==='saves'?'Import world files':'Import files'}</Button>}<span className="content-drop-hint">or drop files here</span>
        </div>
        <div className="inline-info"><Check size={16}/><span>{profile.privateContent?'This profile keeps its content in its own game folder.':tab==='mods'?'This profile uses the shared .minecraft mods folder. Other linked profiles see changes here.':tab==='saves'?'Import Java world ZIPs, whole world folders, a worlds dump, or a level.dat file with its world folder. Originals are kept and existing worlds are never overwritten.':'This profile uses the shared .minecraft '+tab+' folder.'}</span></div>
        {tab==='mods'&&!profile.privateContent&&<Button variant="quiet" onClick={()=>setTab('settings')}><FolderOpen size={16}/>Separate in profile settings</Button>}
        {contentNotice&&<p className="inline-info" role="status">{contentNotice}</p>}
        {tab==='saves'&&backupError&&<div className="inline-info" role="alert"><span>{backupError}</span>{backupRetry&&<Button disabled={backupBusy!==undefined||importBusy} onClick={()=>void backupWorld(backupRetry)}>Retry backup</Button>}</div>}
        {loading?<Spinner label="Reading your Minecraft folder…"/>:error?<Empty title="This folder could not be read" description={error} action={<Button onClick={()=>setRevision(v=>v+1)}>{tr("Retry")}</Button>}/>:!filtered.length?<Empty icon={<Package size={38}/>} title="Nothing here yet" description={query?'Try another search.':'Add files to '+profile.gameDirectory+'\\'+tab+' to see them here.'}/>:<div className="content-list">{filtered.map(entry=><article key={entry.id} className="content-row"><ContentArtwork entry={entry} kind={tab} remote={contentIcons[entry.id]}/><div className="content-name"><strong>{entry.name.replace(/\.disabled$/,'')}</strong><p>{entry.directory?'Folder':(entry.size/1024/1024).toFixed(2)+' MB'} <span>·</span> {new Date(entry.modified).toLocaleDateString()}{entry.copies&&entry.copies>1?' · '+entry.copies+' identical copies kept':''}</p></div>{tab==='mods'&&/\.jar(?:\.disabled)?$/i.test(entry.id)?<button className="toggle" type="button" role="switch" aria-label={(entry.enabled?'Disable ':'Enable ')+entry.name} aria-checked={entry.enabled} disabled={pending!==undefined||batchBusy||importBusy} onClick={()=>void toggle(entry)}><span/></button>:tab==='saves'&&entry.directory?<div className="world-content-actions"><Button aria-label={'Play world '+entry.name} disabled={backupBusy!==undefined||importBusy} onClick={()=>setPlayWorld(entry)}><Play size={16}/>Play</Button><Button aria-label={'Export world '+entry.name} disabled={backupBusy!==undefined||importBusy} onClick={()=>setExportWorld(entry)}><Download size={16}/>Export</Button><Button aria-label={'Manage data packs for '+entry.name} disabled={backupBusy!==undefined||importBusy} onClick={()=>setDataPackWorld(entry)}><Boxes size={16}/>Data packs</Button><Button aria-label={'Back up world '+entry.name} disabled={backupBusy!==undefined||importBusy} onClick={()=>void backupWorld(entry)}><Archive size={16}/>{backupBusy===entry.id?'Saving…':'Backup'}</Button><Button className="world-removal-button" aria-label={'Remove world '+entry.name} title="Move world to recovery" disabled={backupBusy!==undefined||importBusy} onClick={()=>setRemoveWorld(entry)}><Trash2 size={16}/></Button></div>:<span className="status">{entry.directory?'Folder':'File'}</span>}</article>)}</div>}
      </>}
    </section>
    {editIdentity&&<OfflineIdentityDialog profile={profile} onClose={()=>setEditIdentity(false)}/>}
    {exportProfile&&<ExportProfileDialog profile={profile} onClose={()=>setExportProfile(false)}/>}
    {packOrder&&<ResourcePackOrderDialog profile={profile} onClose={()=>setPackOrder(false)} onSaved={()=>setRevision(value=>value+1)}/>}
    {exportModpack&&<ExportModpackDialog profile={profile} onClose={()=>setExportModpack(false)}/>}
    {checkUpdates&&<CurrentContentUpdatesDialog profile={profile} onClose={()=>setCheckUpdates(false)} onUpdated={()=>setRevision(value=>value+1)}/>}
    {dataPackWorld&&<WorldDataPacksDialog profileId={profile.id} worldId={dataPackWorld.id} worldName={dataPackWorld.name} onClose={()=>setDataPackWorld(undefined)}/>}
    {exportWorld&&<WorldExportDialog profileId={profile.id} worldId={exportWorld.id} worldName={exportWorld.name} onClose={()=>setExportWorld(undefined)}/>}
    {playWorld&&<WorldQuickPlayDialog profile={profile} worldId={playWorld.id} worldName={playWorld.name} onClose={()=>setPlayWorld(undefined)}/>}
    {createWorld&&<WorldCreationDialog profile={profile} onClose={()=>setCreateWorld(false)} onStarted={()=>{setCreateWorld(false);setRevision(value=>value+1);}}/>}
    {removeWorld&&<RemovalReviewDialog profileId={profile.id} worldId={removeWorld.id} worldName={removeWorld.name} onClose={()=>setRemoveWorld(undefined)} onChanged={result=>{setRevision(value=>value+1);setContentNotice(result.message);}} onRecovery={()=>{setRemoveWorld(undefined);setWorldRecovery(true);}}/>}
    {worldRecovery&&<RecoveryDialog profileId={profile.id} onClose={()=>setWorldRecovery(false)} onChanged={result=>{setRevision(value=>value+1);setContentNotice(result.message);}}/>}
    {deleteProfile&&<DeleteProfileDialog profile={profile} onClose={()=>setDeleteProfile(false)} onRemoved={onBack}/>}
    {switchVersion&&(hasVariants?<CreateProfile initialVersion={root.version} initialLoader={root.loader} onClose={()=>setSwitchVersion(false)} onCreated={row=>{setSwitchVersion(false);actions.select(row);window.location.hash=`profiles/${row.id}`;}}/>:<VersionSwitchDialog profile={profile} onClose={()=>setSwitchVersion(false)}/>)}
    {showBackups&&<WorldBackupsDialog profileId={profile.id} onClose={()=>setShowBackups(false)} onRestored={result=>{setRevision(value=>value+1);setContentNotice([result.imported?'Restored '+result.imported+' world '+(result.imported===1?'copy':'copies')+(result.names?.length?': '+result.names.join(', '):'')+'.':'No world copies were restored.',...result.warnings].join(' '));}}/>}
  </>;
}

function ProfileArtworkSettings({profile}:{profile:Profile}){const[open,setOpen]=useState(false);return <div className="panel"><div className="setting-row"><div><strong>{tr("Profile artwork")}</strong><p>Choose an image and adjust its focal point for this profile.</p></div><Button onClick={()=>setOpen(true)}>{tr("Choose artwork")}</Button></div>{open&&<ArtworkPicker target={{profileId:profile.id}} choice={profile.artwork} onClose={()=>setOpen(false)}/>}</div>;}
