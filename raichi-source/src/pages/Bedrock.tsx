import {useEffect,useRef,useState} from 'react';
import {Box,Play,RefreshCw,FolderOpen,Download,Globe2,Plus,Trash2,Pencil,Package,ShieldCheck,Monitor,ArrowUpRight,Layers,Store,Shirt,CircleHelp} from 'lucide-react';
import type {BedrockStatus,BedrockEntry,BedrockSkin,BedrockKind,BedrockServer,BedrockServerList} from '../shared/contracts';
import {actions,request,useWorkspace} from '../state/workspace';
import {Button,Dialog,Empty,PageHeading,Pending,SearchField,Spinner} from '../components/ui';
import {PlayerPreview} from '../components/PlayerPreview';
import {WorldScene,worldPresets,type WorldPreset} from '../components/WorldScene';
import {EditionSwitcher} from '../components/EditionSwitcher';
import {BedrockLicenseDialog} from './BedrockPlayHelp';

export type BedrockTab='Home'|'Worlds'|'Add-ons'|'Skins'|'Servers'|'Settings';
const kinds:{id:BedrockKind;label:string}[]=[{id:'worlds',label:'Worlds'},{id:'resourcepacks',label:'Resource packs'},{id:'behaviorpacks',label:'Behavior packs'},{id:'skinpacks',label:'Skin packs'}];
type LocalEntry=BedrockEntry&{rootId:string;rootLabel:string};
type LocalSkin=BedrockSkin&{rootId:string;rootLabel:string};
let lastBedrockStatus:BedrockStatus|undefined;
let lastBedrockServers:BedrockServerList={revision:0,rows:[]};
let bedrockStatusLoadedAt=0;
const localLibraryCache=new Map<string,{entries:LocalEntry[];skins:LocalSkin[];icons:Record<string,string>}>();

/** A front view made only from this local skin's actual texture. */
function BedrockSkinPreview({skin}:{skin:BedrockSkin}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{if(!skin.preview||!canvas.current)return;let current=true;const image=new Image();image.onload=()=>{const ctx=canvas.current?.getContext('2d');if(!current||!ctx)return;ctx.clearRect(0,0,96,160);ctx.imageSmoothingEnabled=false;const unit=image.width/64;
    if(image.width<64||image.width>1024||![image.width,image.width/2].includes(image.height)||skin.model==='custom'){const size=Math.min(128/image.width,128/image.height);ctx.drawImage(image,(96-image.width*size)/2,(160-image.height*size)/2,image.width*size,image.height*size);return;}
    const modern=image.height===image.width,arm=skin.model==='slim'?3:4;
    const part=(sx:number,sy:number,w:number,h:number,x:number,y:number)=>ctx.drawImage(image,sx*unit,sy*unit,w*unit,h*unit,16+x*4,16+y*4,w*4,h*4);
    part(8,8,8,8,4,0);part(20,20,8,12,4,8);part(44,20,arm,12,4-arm,8);part(modern?36:44,modern?52:20,arm,12,12,8);part(4,20,4,12,4,20);part(modern?20:4,modern?52:20,4,12,8,20);part(40,8,8,8,4,0);
    if(modern){part(20,36,8,12,4,8);part(44,36,arm,12,4-arm,8);part(52,52,arm,12,12,8);part(4,36,4,12,4,20);part(4,52,4,12,8,20);}
  };image.src=skin.preview;return()=>{current=false;};},[skin.preview,skin.model]);
  return skin.preview?<canvas ref={canvas} width={96} height={160} role="img" aria-label={`${skin.name} local texture preview`}/>:<Shirt size={44}/>;
}

export function Bedrock({activeTab:tab,onTabChange,onSwitchEdition}:{activeTab:BedrockTab;onTabChange:(tab:BedrockTab)=>void;onSwitchEdition:(section:'home'|'bedrock')=>void}){
  const {workspace}=useWorkspace();
  const preferences=workspace?.preferences;
  const [licenseHelp,setLicenseHelp]=useState(false);
  const starting=useRef(false);
  const [status,setStatus]=useState<BedrockStatus>(()=>lastBedrockStatus??{installed:false,message:'Checking Minecraft for Windows…',checked:'',roots:[],previousTarget:'Windows',savedServers:0,legacySettingsPresent:false,queryFailed:true});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const refreshTimer=useRef<number|undefined>(undefined);
  const initialKind:BedrockKind=tab==='Skins'?'skinpacks':tab==='Add-ons'?'resourcepacks':'worlds';
  const initialLibrary=localLibraryCache.get(`${tab}|all|${initialKind}`);
  const [root,setRoot]=useState('all'),[kind,setKind]=useState<BedrockKind>(initialKind),[entries,setEntries]=useState<LocalEntry[]>(initialLibrary?.entries??[]),[skinEntries,setSkinEntries]=useState<LocalSkin[]>(initialLibrary?.skins??[]),[icons,setIcons]=useState<Record<string,string>>(initialLibrary?.icons??{}),[loading,setLoading]=useState(false),[query,setQuery]=useState(''),[contentError,setContentError]=useState('');
  const [servers,setServers]=useState<BedrockServerList>(()=>lastBedrockServers),[edit,setEdit]=useState<BedrockServer|'new'>(),[name,setName]=useState(''),[host,setHost]=useState(''),[port,setPort]=useState('19132'),[saving,setSaving]=useState(false);

  async function refresh(){
    window.clearTimeout(refreshTimer.current);
    setBusy(true);setError('');
    const windows=request('bedrock:status',undefined).then(value=>{
      if(!value.queryFailed)bedrockStatusLoadedAt=Date.now();
      lastBedrockStatus=value;setStatus(value);setError(value.queryFailed?value.message:'');setRoot(current=>current==='all'||value.roots.some(r=>r.id===current)?current:'all');
    },reason=>{
      const message=reason instanceof Error?reason.message:'Windows Bedrock could not be checked.';
      setError(message);setStatus(previous=>({...previous,message,queryFailed:true}));
    }).finally(()=>setBusy(false));
    const saved=request('bedrock:servers',undefined).then(value=>{lastBedrockServers=value;setServers(value);},()=>actions.toast('Saved Bedrock servers could not be loaded.'));
    await Promise.allSettled([windows,saved]);
  }
  useEffect(()=>{
    // Let the edition page paint before running Windows package discovery.
    if(Date.now()-bedrockStatusLoadedAt>=60_000)refreshTimer.current=window.setTimeout(()=>void refresh(),420);
    return()=>window.clearTimeout(refreshTimer.current);
  },[]);
  useEffect(()=>{if(tab==='Add-ons'&&(kind==='worlds'||kind==='skinpacks'))setKind('resourcepacks');if(tab==='Worlds'&&kind!=='worlds')setKind('worlds');if(tab==='Skins'&&kind!=='skinpacks')setKind('skinpacks');},[tab,kind]);
  useEffect(()=>{let current=true;setContentError('');if(!['Worlds','Add-ons','Skins'].includes(tab))return;const cacheKey=`${tab}|${root}|${kind}`,cached=localLibraryCache.get(cacheKey);setEntries(cached?.entries??[]);setSkinEntries(cached?.skins??[]);setIcons(cached?.icons??{});const selected=status.roots.filter(item=>root==='all'||item.id===root);if(!selected.length){setLoading(false);return;}setLoading(!cached);
    const next:{entries:LocalEntry[];skins:LocalSkin[];icons:Record<string,string>}={entries:[],skins:[],icons:{}};
    void Promise.all(selected.map(async location=>{try{const [found,foundSkins]=await Promise.all([request('bedrock:entries',{rootId:location.id,kind}),tab==='Skins'?request('bedrock:skins',{rootId:location.id}):Promise.resolve([])]);if(!current)return;next.entries.push(...found.map(item=>({...item,rootId:location.id,rootLabel:location.label})));next.skins.push(...foundSkins.map(item=>({...item,rootId:location.id,rootLabel:location.label})));
      if(tab!=='Skins')for(let start=0;start<found.length&&current;start+=100){const images=await request('bedrock:icons',{rootId:location.id,kind,ids:found.slice(start,start+100).map(item=>item.id)});Object.assign(next.icons,Object.fromEntries(Object.entries(images).map(([id,image])=>[location.id+'|'+id,image])));}
    }catch(reason){if(current)setContentError(previous=>[previous,reason instanceof Error?reason.message:'This content folder could not be read.'].filter(Boolean).join(' '));}})).finally(()=>{if(current){localLibraryCache.set(cacheKey,next);setEntries(next.entries);setSkinEntries(next.skins);setIcons(next.icons);setLoading(false);}});return()=>{current=false;};},[root,kind,tab,status.checked]);
  useEffect(()=>setQuery(''),[root,kind,tab]);
  const available=Boolean(status?.installed);
  const windowsActionLabel=available?'Play Bedrock':status.queryFailed?'Check installation':'Get Minecraft for Windows';
  async function launchWindows(){
    if(starting.current)return;
    starting.current=true;setBusy(true);
    try{
      const result=await actions.run(()=>request('bedrock:launch',{mode:'local'}));
      if(result)actions.toast(result.message);
    }finally{starting.current=false;setBusy(false);}
  }
  function openWindows(){if(available)void launchWindows();else if(status.queryFailed)void refresh();else void actions.run(()=>request('bedrock:store',undefined));}
  const scene:WorldPreset=worldPresets.some(row=>row.id===preferences?.homeScene)?preferences!.homeScene as WorldPreset:preferences?.homeScene==='obsidian'||preferences?.homeScene==='dusk'?'nether':'meadow';
  const visibleKinds=tab==='Add-ons'?kinds.filter(item=>item.id==='resourcepacks'||item.id==='behaviorpacks'):[];
  async function linkFolder(){setBusy(true);try{const value=await request('bedrock:linkFolder',undefined);if(value){lastBedrockStatus=value;setStatus(value);setRoot('all');actions.toast('Bedrock folder linked. Your original game files stay in place.');}}catch(reason){actions.toast(reason instanceof Error?reason.message:'This folder could not be linked.');}finally{setBusy(false);}}
  function openEditor(row:BedrockServer|'new'){setEdit(row);setName(row==='new'?'':row.name);setHost(row==='new'?'':row.address);setPort(row==='new'?'19132':String(row.port));}
  async function saveServer(){setSaving(true);const result=await actions.run(()=>request('bedrock:serverChange',edit==='new'?{action:'add',revision:servers.revision,name,address:host,port:Number(port)}:{action:'edit',id:edit!.id,revision:servers.revision,name,address:host,port:Number(port)}),'Bedrock server saved');if(result){lastBedrockServers=result;setServers(result);setEdit(undefined);}setSaving(false);}
  const rows=entries.filter(r=>`${r.name} ${r.folder}`.toLowerCase().includes(query.toLowerCase()));
  const skins=skinEntries.filter(item=>`${item.name} ${item.packName} ${item.texture}`.toLowerCase().includes(query.toLowerCase()));

  const heading=<PageHeading eyebrow="MINECRAFT FOR WINDOWS" title={tab==='Home'?'Bedrock Home':tab} description={tab==='Home'?'Your Bedrock worlds, add-ons and servers in a dedicated workspace.':`Manage your Bedrock ${tab.toLowerCase()} in the same dedicated workspace.`} actions={<><EditionSwitcher value="bedrock" onChange={onSwitchEdition}/><Button onClick={()=>refresh()} disabled={busy}><RefreshCw size={16} className={busy?'spin':''}/>Refresh</Button></>}/>;
  return <>{tab==='Home'?<div className="edition-home-heading">{heading}</div>:heading}
    {error&&<div className="bedrock-inline-error"><div><strong>Windows Bedrock status needs attention</strong><p>{error} Your saved worlds and servers remain in their Bedrock folders.</p></div><Button onClick={()=>refresh()} disabled={busy}>Retry</Button></div>}
    {!status&&!error?<Spinner label="Checking Minecraft for Windows…"/>:<>
      {tab==='Home'&&<>
        <section className={`launchpad-hero raichi-home-hero edition-home-hero bedrock-home-hero scene-${scene}`}>
          <WorldScene scene={scene} className="home-world-scene" label="Minecraft Bedrock title panorama" still/>
          <div className="home-hero-vignette"/>
          <div className="hero-copy home-hero-copy"><div className="home-hero-kicker"><span className="home-live-dot"/>MINECRAFT · BEDROCK EDITION</div>
            <h2>Minecraft for Windows.</h2><p>Open Bedrock directly from Raichi and browse your worlds and add-ons here.</p>
            <div className="home-profile-badges"><span><strong>{available?status?.version||'Installed':status.queryFailed?'Unchecked':'Not detected'}</strong><small>WINDOWS APP</small></span><span><strong>{status?.roots.length??0}</strong><small>DATA LOCATIONS</small></span><span><strong>{servers.rows.length}</strong><small>SAVED SERVERS</small></span></div>
            <div className="hero-actions"><Button variant="primary" disabled={busy} onClick={openWindows}><Play size={17}/>{windowsActionLabel}</Button><Button onClick={()=>onTabChange('Worlds')}><Layers size={17}/>Open worlds</Button></div>
          </div>
          <div className="hero-player home-hero-player"><div className="hero-player-halo"/><PlayerPreview variant="home" animation={preferences?.homePose??'float'} rotating={preferences?.homeRotation??false} layers allowScriptedGreetings={false}/><div className="hero-player-label"><span>Minecraft for Windows avatar</span></div></div>
        </section>
        <div className="bedrock-license-action"><span>Minecraft for Windows checks your account and offline access.</span><Button variant="quiet" onClick={()=>setLicenseHelp(true)}><CircleHelp size={17}/>Sign-in &amp; license help</Button></div>
        <div className="bedrock-avatar-note"><Monitor size={17}/><span>The active Bedrock avatar is managed by Minecraft for Windows and your Microsoft/Xbox profile. This launcher cannot read that selected avatar from the local Bedrock files yet; the Java Skin Studio selection is deliberately not shown as if it were your Bedrock skin.</span></div>
        <div className="feature-grid"><button className="panel bedrock-shortcut" onClick={()=>onTabChange('Worlds')}><FolderOpen size={24}/><h3>Your worlds</h3><p>Browse Windows Bedrock worlds in their actual game folders.</p><ArrowUpRight size={18}/></button><button className="panel bedrock-shortcut" onClick={()=>onTabChange('Add-ons')}><Package size={24}/><h3>Resource &amp; behavior packs</h3><p>Keep Bedrock add-ons in their own edition folders.</p><ArrowUpRight size={18}/></button><button className="panel bedrock-shortcut" onClick={()=>onTabChange('Servers')}><Globe2 size={24}/><h3>Your servers</h3><p>{servers.rows.length} saved servers. Join or send a server to Minecraft.</p><ArrowUpRight size={18}/></button><button className="panel bedrock-shortcut" onClick={()=>onTabChange('Settings')}><Store size={24}/><h3>Game updates</h3><p>Microsoft Store manages the installed Windows game and its updates.</p><ArrowUpRight size={18}/></button></div>
      </>}
      {(['Worlds','Add-ons','Skins'] as BedrockTab[]).includes(tab)&&<>
        <div className="bedrock-content-toolbar"><label>Read from<select aria-label="Bedrock data folder" value={root} onChange={e=>setRoot(e.target.value)}><option value="all">All Bedrock folders</option>{status.roots.map(location=><option key={location.id} value={location.id}>{location.label} · {location.generation}</option>)}</select></label><Button onClick={()=>linkFolder()} disabled={busy}><FolderOpen size={16}/>Link Bedrock folder</Button><Button disabled={root==='all'||!status.roots.some(item=>item.id===root)} onClick={()=>actions.run(()=>request('bedrock:openRoot',{rootId:root}))}><FolderOpen size={16}/>Open data folder</Button><Button disabled={!available} onClick={()=>actions.run(()=>request('bedrock:import',undefined))}><Plus size={16}/>Import</Button></div>
        <div className="bedrock-local-source-note"><ShieldCheck size={16}/><span>Reading your actual Bedrock folders. Files stay in place and are never changed by this library.</span></div>
        {visibleKinds.length>0&&<div className="bedrock-tabs">{visibleKinds.map(item=><button key={item.id} aria-current={kind===item.id?'page':undefined} onClick={()=>setKind(item.id)}>{item.label}</button>)}</div>}
        <SearchField value={query} onChange={setQuery} placeholder={`Search ${tab==='Skins'?'local skins':kinds.find(item=>item.id===kind)?.label.toLowerCase()}…`}/>
        {contentError&&<div className="bedrock-inline-error" role="status"><p>{contentError}</p><Button onClick={()=>refresh()}>Try again</Button></div>}
        {loading?<Spinner label="Reading local Bedrock content and thumbnails…"/>:!status.roots.length?<Empty title="Link your Bedrock folder" description="Choose Minecraft Bedrock, its Users/account folder, or com.mojang. Current Windows and legacy package folders are also detected automatically."/>:tab==='Skins'?<>
          <div className="bedrock-skin-library-note"><Shirt size={20}/><div><strong>Your local classic skin library</strong><p>{skinEntries.length} skin textures found in {entries.length} local packs and imported-skin folders. This lists readable files, not your selected Dressing Room character or Marketplace ownership.</p></div></div>
          {!skins.length?<Empty title={query?'No matching local skins':'No readable local skins found'} description="Classic skin packs need skins.json and their PNG textures. Character Creator and protected Marketplace content remain managed inside Minecraft."/>:<div className="bedrock-skin-grid">{skins.map(skin=><article className="panel bedrock-skin-card" key={skin.rootId+'|'+skin.id}><div className="bedrock-skin-preview"><BedrockSkinPreview skin={skin}/></div><div className="bedrock-skin-copy"><h3>{skin.name}</h3><p>{skin.packName}</p><small>{skin.model==='custom'?'Original texture':skin.model==='slim'?'Slim model':'Classic model'} · local file</small><code title={skin.texture}>{skin.texture}</code>{skin.issue&&<p className="bedrock-content-unreadable">{skin.issue}</p>}<span className="bedrock-source-label">{skin.rootLabel}</span></div>{skin.packId&&<Button variant="quiet" onClick={()=>actions.run(()=>request('bedrock:open',{rootId:skin.rootId,kind:'skinpacks',id:skin.packId}))}><FolderOpen size={16}/>Open pack</Button>}</article>)}</div>}
        </>:!rows.length?<Empty title={query?'No matching content':contentError?'This folder could not be read':'No local content in these folders'} description={contentError?'Check Windows folder permissions or link another Bedrock location.':'Choose another data folder or link the folder used by Minecraft. Development packs are included when present.'}/>:<div className="bedrock-content-grid bedrock-local-content-grid">{rows.map(row=><article className={`panel bedrock-local-content-card${kind==='worlds'?' bedrock-world-card':''}`} key={row.rootId+'|'+row.id}><div className="bedrock-content-thumbnail">{icons[row.rootId+'|'+row.id]?<img src={icons[row.rootId+'|'+row.id]} alt={`${row.name} local thumbnail`} loading="lazy"/>:<div className="bedrock-thumbnail-missing">{kind==='worlds'?<Box size={30}/>:<Package size={30}/>}<span>No local thumbnail</span></div>}</div><div className="bedrock-content-copy"><h3>{row.name}</h3>{row.description&&<p>{row.description}</p>}<span className="bedrock-source-label">{row.rootLabel}{row.sourceFolder?.startsWith('development_')?' · Development':''}</span><code title={row.folder}>{row.folder}</code><small>{row.version?'Version '+row.version+' · ':''}Modified {new Date(row.modified).toLocaleDateString()}</small>{row.readable===false&&<small className="bedrock-content-unreadable">Name metadata unavailable; original folder is still listed.</small>}</div><Button variant="quiet" onClick={()=>actions.run(()=>request('bedrock:open',{rootId:row.rootId,kind,id:row.id}))}><FolderOpen size={16}/>Open folder</Button></article>)}</div>}
      </>}
      {(tab==='Home'||tab==='Settings')&&<section className="panel bedrock-folder-link"><div><FolderOpen size={24}/><div><h3>Your actual Bedrock files</h3><p>Worlds, add-ons and classic skins are read directly from {status.roots.length?`${status.roots.length} detected or linked data locations`:'your Minecraft data folder'}. You can also link a different local Bedrock folder.</p></div></div><div><Button onClick={()=>linkFolder()} disabled={busy}><FolderOpen size={16}/>Link Bedrock folder</Button><Button onClick={()=>onTabChange('Skins')}><Shirt size={16}/>Local skins</Button></div>{status.warnings?.map(warning=><p className="bedrock-content-unreadable" key={warning}>{warning}</p>)}</section>}
      {tab==='Servers'&&<><PageHeading title="Bedrock servers" description="Your previous saved Bedrock servers are imported into this workspace." actions={<Button variant="primary" onClick={()=>openEditor('new')}><Plus size={17}/>Add server</Button>}/>{!servers.rows.length?<Empty icon={<Globe2 size={36}/>} title="Your next adventure" description="Add a Bedrock host and port to join it from Raichi."/>:<div className="bedrock-server-list">{servers.rows.map(row=><article className="panel" key={row.id}><Globe2 size={25}/><div><h3>{row.name}</h3><p>{row.address}:{row.port}</p></div><Button variant="primary" disabled={!available} onClick={()=>actions.run(()=>request('bedrock:serverOpen',{id:row.id,revision:servers.revision,action:'join'}))}>Join</Button><Button disabled={!available} onClick={()=>actions.run(()=>request('bedrock:serverOpen',{id:row.id,revision:servers.revision,action:'add'}))}>Add to game</Button><Button aria-label={`Edit ${row.name}`} onClick={()=>openEditor(row)}><Pencil size={16}/></Button><Button aria-label={`Remove ${row.name}`} onClick={()=>actions.run(()=>request('bedrock:serverChange',{action:'remove',id:row.id,revision:servers.revision})).then(value=>{if(value)setServers(value);})}><Trash2 size={16}/></Button></article>)}</div>}</>}
      {tab==='Settings'&&<><div className="panel bedrock-update-settings"><Monitor size={24}/><h3>Windows &amp; previous setup</h3><p>{status?.legacySettingsPresent?'Your previous Bedrock settings were found and remain preserved.':'No previous Bedrock settings file was found.'}</p><p>Windows Bedrock uses its own game and account folders. Java profiles stay linked to .minecraft.</p></div><div className="panel bedrock-update-settings"><RefreshCw size={22}/><h3>Game updates</h3><p>Microsoft Store installs Windows Bedrock updates. Raichi can open the Store updates page and recheck the installed version, but it does not patch or silently replace the Store app.</p><Button onClick={()=>actions.run(()=>request('bedrock:updates',undefined))}><RefreshCw size={16}/>Open Microsoft Store updates</Button></div><div className="bedrock-root-list">{status?.roots.map(r=><div className="panel" key={r.id}><ShieldCheck size={18}/><strong>{r.label}</strong><span>{r.generation}</span><code>{r.path}</code></div>)}</div><Pending title="World backup and transfer" description="World backup, transfer, Windows version vault and importing worlds from another device remain planned."/></>}
    </>}
    {edit&&<Dialog title={edit==='new'?'Add Bedrock server':'Edit Bedrock server'} onClose={()=>{if(!saving)setEdit(undefined);}} footer={<><Button disabled={saving} onClick={()=>setEdit(undefined)}>Cancel</Button><Button variant="primary" disabled={saving||!name.trim()||!host.trim()||!Number.isSafeInteger(Number(port))||Number(port)<1||Number(port)>65535} onClick={()=>saveServer()}>{saving?'Saving…':'Save server'}</Button></>}><div className="bedrock-server-form"><label>Name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)} autoFocus/></label><label>Host<input value={host} maxLength={255} onChange={e=>setHost(e.target.value)} placeholder="play.example.com"/></label><label>Port<input value={port} type="number" min={1} max={65535} onChange={e=>setPort(e.target.value)}/></label></div></Dialog>}
    {licenseHelp&&<BedrockLicenseDialog onClose={()=>setLicenseHelp(false)}/>}
  </>;
}
