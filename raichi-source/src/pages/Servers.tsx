import { useEffect,useRef,useState } from 'react';
import { Plus,Globe2,Star,RefreshCw,Pencil,Trash2,ArrowUp,ArrowDown,Signal,Check } from 'lucide-react';
import { Button,Dialog,Empty,PageHeading,SearchField,Spinner } from '../components/ui';
import { actions,request,useWorkspace } from '../state/workspace';
import type { SavedServer,ServerList,ServerMutation,ServerStatus } from '../shared/contracts';

export function Servers(){
  const {workspace,selected}=useWorkspace();
  const [profileId,setProfileId]=useState(selected??'');
  const [loaded,setLoaded]=useState<{profileId:string;value:ServerList;forceRefresh:boolean}>();const [loading,setLoading]=useState(true);const [error,setError]=useState('');
  const list=loaded?.profileId===profileId?loaded.value:undefined;
  const [query,setQuery]=useState('');const [tab,setTab]=useState<'saved'|'favorites'>('saved');const [reload,setReload]=useState({sequence:0,forceRefresh:false});
  const [statuses,setStatuses]=useState<Record<string,ServerStatus>>({});const [checks,setChecks]=useState<string[]>([]);
  const [statusProfile,setStatusProfile]=useState('');
  const currentProfile=useRef(profileId);currentProfile.current=profileId;
  const statusGeneration=useRef(0),statusOwner=useRef(''),pendingChecks=useRef(new Set<string>());
  const [edit,setEdit]=useState<SavedServer|'new'>();const [name,setName]=useState('');const [address,setAddress]=useState('');const [remove,setRemove]=useState<SavedServer>();const [busy,setBusy]=useState(false);
  useEffect(()=>{if(!profileId&&selected)setProfileId(selected);},[selected,profileId]);
  useEffect(()=>{setEdit(undefined);setRemove(undefined);},[profileId]);
  function refreshList(forceRefresh=false){setReload(current=>({sequence:current.sequence+1,forceRefresh}));}
  useEffect(()=>window.raichi?.onWorkspaceChanged(()=>refreshList()),[]);
  useEffect(()=>{let canceled=false;if(!profileId){setLoading(false);return;}setError('');if(!list)setLoading(true);request('servers:list',{profileId}).then(value=>{if(!canceled){setLoaded({profileId,value,forceRefresh:reload.forceRefresh});setLoading(false);}}).catch(e=>{if(!canceled){setError(e.message);setLoading(false);}});return()=>{canceled=true;};},[profileId,reload]);
  type StatusScope={profileId:string;revision:string;generation:number};
  const currentScope=(scope:StatusScope)=>currentProfile.current===scope.profileId&&statusOwner.current===scope.profileId&&statusGeneration.current===scope.generation;
  async function fetchStatus(row:SavedServer,scope:StatusScope,forceRefresh:boolean,quiet=false){
    if(!currentScope(scope)||pendingChecks.current.has(row.address)||pendingChecks.current.size>=4)return;
    pendingChecks.current.add(row.address);setChecks([...pendingChecks.current]);
    try{const status=await request('servers:status',{profileId:scope.profileId,index:row.index,revision:scope.revision,forceRefresh});if(currentScope(scope))setStatuses(current=>({...current,[row.address]:status}));}
    catch(reason){if(currentScope(scope)&&!quiet)actions.toast(reason instanceof Error?reason.message:'This server could not be checked.');}
    finally{if(currentScope(scope)){pendingChecks.current.delete(row.address);setChecks([...pendingChecks.current]);}}
  }
  useEffect(()=>{
    const generation=++statusGeneration.current;
    statusOwner.current=profileId;pendingChecks.current=new Set();setStatusProfile(profileId);setChecks([]);setStatuses({});
    if(!profileId||!list?.rows.length)return;
    let canceled=false;
    const pending=list.rows.slice(0,8);
    const scope={profileId,revision:list.revision,generation};
    const run=async()=>{
      for(let offset=0;offset<pending.length&&!canceled;offset+=2){
        const batch=pending.slice(offset,offset+2);
        await Promise.all(batch.map(row=>fetchStatus(row,scope,loaded?.forceRefresh??false,true)));
      }
    };
    void run();
    return()=>{canceled=true;if(statusGeneration.current===generation)statusGeneration.current++;};
  },[profileId,loaded]);
  const profile=workspace?.profiles.find(p=>p.id===profileId);
  const rows=list?.rows.filter(row=>(tab!=='favorites'||row.favorite)&&`${row.name} ${row.address}`.toLowerCase().includes(query.toLowerCase()))??[];
  function begin(row?:SavedServer){setEdit(row??'new');setName(row?.name??'');setAddress(row?.address??'');}
  async function change(input:Omit<Extract<ServerMutation,{action:'add'}>,'profileId'|'revision'>|Omit<Extract<ServerMutation,{action:'edit'}>,'profileId'|'revision'>|Omit<Extract<ServerMutation,{action:'remove'}>,'profileId'|'revision'>|Omit<Extract<ServerMutation,{action:'move'}>,'profileId'|'revision'>){
    if(!list)return;const owner=profileId;setBusy(true);const result=await actions.run(()=>request('servers:change',{...input,profileId:owner,revision:list.revision} as ServerMutation),'Server list saved');setBusy(false);if(currentProfile.current!==owner)return false;if(result){setLoaded({profileId:owner,value:result,forceRefresh:false});setEdit(undefined);setRemove(undefined);return true;}refreshList();return false;
  }
  async function favorite(row:SavedServer){if(!list)return;const owner=profileId;const result=await actions.run(()=>request('servers:favorite',{profileId:owner,index:row.index,revision:list.revision,favorite:!row.favorite}));if(currentProfile.current!==owner)return;if(result)setLoaded({profileId:owner,value:result,forceRefresh:false});else refreshList();}
  async function check(row:SavedServer){if(!list)return;await fetchStatus(row,{profileId,revision:list.revision,generation:statusGeneration.current},true);}
  const visibleStatuses=statusProfile===profileId?statuses:{},visibleChecks=statusProfile===profileId?checks:[];
  return <><PageHeading eyebrow="PLAY TOGETHER" title="Servers" description="The same saved servers you see in Minecraft." actions={<Button variant="primary" disabled={!profile||busy} onClick={()=>begin()}><Plus size={18}/>Add server</Button>}/>
    <div className="toolbar server-toolbar"><div className="segmented">{(['saved','favorites'] as const).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t==='saved'?'Saved servers':<><Star size={14}/>Favorites</>}</button>)}</div><div className="spacer"/><select aria-label="Server list profile" value={profileId} onChange={e=>{setProfileId(e.target.value);setLoaded(undefined);setLoading(true);refreshList();}}>{workspace?.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><Button variant="quiet" aria-label="Refresh server list" onClick={()=>refreshList(true)}><RefreshCw size={18}/></Button></div>
    {!profile?<Empty icon={<Globe2 size={36}/>} title="Choose a Minecraft profile" description="Create a profile to open its saved server list."/>:<>
      <div className="server-search"><SearchField value={query} onChange={setQuery} placeholder="Search servers by name or address…"/><span className="section-count">{rows.length} servers</span></div>
      <div className="inline-info"><Check size={16}/>This profile uses {profile.gameDirectory===workspace?.preferences.linkedDirectory?'your shared .minecraft folder':'its own game folder'}. Server edits create a backup and keep additional Minecraft/mod fields.</div>
      {loading?<Spinner label="Reading Minecraft’s server list…"/>:error?<Empty title="Your server list could not open" description={error} action={<Button onClick={()=>refreshList(true)}>Retry</Button>}/>:!rows.length?<Empty icon={<Globe2 size={38}/>} title={query?'No matching servers':tab==='favorites'?'Your favorite places':'Your next adventure starts here'} description={query?'Try a different name or address.':tab==='favorites'?'Star a saved server to keep it here.':'Add a server you want to play on.'} action={tab!=='favorites'&&!query?<Button onClick={()=>begin()}><Plus size={16}/><span>Add server</span></Button>:undefined}/>:<div className="server-list">{rows.map(row=>{const status=visibleStatuses[row.address],checking=visibleChecks.includes(row.address);return <article className="server-card" key={`${profileId}-${row.index}-${row.address}`}><div className={`server-symbol ${status?status.online?'is-online':'is-offline':''}`}>{status?.favicon?<img src={status.favicon} alt=""/>:<Globe2 size={25}/>}<span className="server-presence-dot"/></div><div className="server-description"><h3>{row.name}</h3><p className="server-address"><span>IP</span><code>{row.address}</code></p>{status&&<small className={status.online?'online':'offline'}>{status.online?`${status.players??'—'} / ${status.maxPlayers??'—'} players${status.latency!==undefined?` · ${status.latency} ms`:''}${status.version?` · ${status.version}`:''}`:status.error??'Offline'}</small>}{checking&&!status&&<small className="server-checking">Checking live server status…</small>}{status?.motd&&<p className="server-motd">{status.motd}</p>}</div><div className="server-actions"><Button className="server-refresh-button" variant="quiet" aria-label={`Refresh status for ${row.name}`} title="Refresh status" data-tooltip="Refresh status" onClick={()=>check(row)} disabled={checking||visibleChecks.length>=4}><Signal size={16}/>{checking?'Checking…':'Refresh status'}</Button><button className={`icon-button ${row.favorite?'favorite':''}`} aria-label={row.favorite?`Remove ${row.name} from favorites`:`Favorite ${row.name}`} title={row.favorite?'Remove favorite':'Add to favorites'} onClick={()=>favorite(row)}><Star size={17} fill={row.favorite?'currentColor':'none'}/></button><button className="icon-button" aria-label={`Edit ${row.name}`} title="Edit server" onClick={()=>begin(row)}><Pencil size={16}/></button><button className="icon-button" disabled={busy||row.index===0} aria-label={`Move ${row.name} up`} title="Move up" onClick={()=>change({action:'move',index:row.index,direction:'up'})}><ArrowUp size={16}/></button><button className="icon-button" disabled={busy||row.index===(list?.rows.length??0)-1} aria-label={`Move ${row.name} down`} title="Move down" onClick={()=>change({action:'move',index:row.index,direction:'down'})}><ArrowDown size={16}/></button><button className="icon-button" aria-label={`Remove ${row.name}`} title="Remove server" onClick={()=>setRemove(row)}><Trash2 size={16}/></button></div></article>;})}</div>}
      <p className="muted small server-launch-note">Direct server launch will be enabled when the new Minecraft launch pipeline is connected.</p>
    </>}
    {edit&&<Dialog title={edit==='new'?'Add server':'Edit server'} onClose={()=>setEdit(undefined)} footer={<><Button onClick={()=>setEdit(undefined)}>Cancel</Button><Button variant="primary" disabled={busy||!name.trim()||!address.trim()} onClick={()=>change(edit==='new'?{action:'add',name,address}:{action:'edit',index:edit.index,name,address})}>{busy?'Saving…':'Save server'}</Button></>}><label className="field-label">Server name<input autoFocus value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="My favorite server"/></label><label className="field-label">Address<input value={address} onChange={e=>setAddress(e.target.value)} maxLength={255} placeholder="play.example.com or host:25565"/></label><p className="muted small">Minecraft’s existing server icon and other fields are preserved when editing an entry.</p></Dialog>}
    {remove&&<Dialog title="Remove saved server" onClose={()=>setRemove(undefined)} footer={<><Button onClick={()=>setRemove(undefined)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={()=>change({action:'remove',index:remove.index})}>Remove server</Button></>}><p>Remove <strong>{remove.name}</strong> from this profile’s Minecraft server list?</p><p className="muted small">A copy of the previous server list will be saved in Raichi’s backups.</p></Dialog>}
  </>;
}
