import {CompanionOverlay} from './components/CompanionOverlay';
import {publicTestFeatures} from './shared/public-test-features';
import{translateUi as tr}from'./state/locale';
import { useEffect, useRef, useState } from 'react';
import { Home as HomeIcon, Layers, Compass, Globe2, Shirt, Camera, ShoppingBag, Terminal, Settings2, Search, Minus, Square, X, ChevronDown, ChevronRight, Command, UserRound, Download, Bell, ArrowRight, ShieldCheck, Sparkles, Cloud, Gamepad2, Package } from 'lucide-react';
import type { Section, Profile } from './shared/contracts';
import { actions, request, useWorkspace } from './state/workspace';
import { Button, Dialog, Empty, Pending, PageHeading, SearchField, Spinner } from './components/ui';
import {Store} from './pages/Store';
import { Home } from './pages/Home';
import { Bedrock } from './pages/Bedrock';
import { ProfileDetails } from './pages/Profiles';
import { VersionLibrary } from './pages/VersionLibrary';
import { Accounts } from './pages/Accounts';
import { Discover } from './pages/Discover';
import { Settings } from './pages/Settings';
import { Mission } from './pages/Mission';
import { Screenshots } from './pages/Screenshots';
import { Skins } from './pages/Skins';
import { Servers } from './pages/Servers';
import { Downloads } from './pages/Downloads';
import {MusicPlayer} from './components/MusicPlayer';
import {Music2} from 'lucide-react';
import {ActivityInbox,useLocalActivity} from './components/ActivityInbox';
import {useLauncherLocale} from './state/locale';
import {useLauncherTypography} from './components/TypographySettings';
import {LauncherNotifications} from './components/LauncherNotifications';
import {EditionTransition} from './components/EditionTransition';
import {LauncherGuide} from './components/LauncherGuide';

const navigation:{id:Section;label:string;icon:typeof HomeIcon}[]=[{id:'home',label:'Java Home',icon:HomeIcon},{id:'profiles',label:'Profiles',icon:Layers},{id:'accounts',label:'Accounts',icon:UserRound},{id:'discover',label:'Discover',icon:Compass},{id:'servers',label:'Servers',icon:Globe2},{id:'skins',label:'Skin Studio',icon:Shirt},{id:'screenshots',label:'Screenshots',icon:Camera},{id:'store',label:'Store',icon:ShoppingBag},{id:'mission',label:'Mission Control',icon:Terminal},{id:'settings',label:'Settings',icon:Settings2}];
type BedrockTab='Home'|'Worlds'|'Add-ons'|'Skins'|'Servers'|'Settings';
const bedrockNavigation:{id:BedrockTab;label:string;icon:typeof HomeIcon}[]=[{id:'Home',label:'Home',icon:HomeIcon},{id:'Worlds',label:'Worlds',icon:Layers},{id:'Add-ons',label:'Add-ons',icon:Package},{id:'Skins',label:'Skins',icon:Shirt},{id:'Servers',label:'Servers',icon:Globe2},{id:'Settings',label:'Settings',icon:Settings2}];
function Palette({onNavigate,onOpen}:{onNavigate:(section:Section)=>void;onOpen:(p:Profile)=>void}){
  const {workspace}=useWorkspace();const [query,setQuery]=useState('');const [index,setIndex]=useState(0);
  const rows=[...navigation.map(n=>({id:n.id,label:tr(n.label),caption:tr('Go to page'),icon:n.icon,run:()=>onNavigate(n.id)})),...(workspace?.profiles??[]).filter(p=>!p.playstyle).map(p=>({id:p.id,label:p.name,caption:`${p.version} · ${p.loader}`,icon:Layers,run:()=>onOpen(p)}))].filter(r=>`${r.label} ${r.caption}`.toLowerCase().includes(query.toLowerCase())).slice(0,20);
  const choose=(i:number)=>{rows[i]?.run();actions.palette(false);};
  return <Dialog title={tr("Find anything")} onClose={()=>actions.palette(false)}><div onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setIndex(i=>Math.min(rows.length-1,i+1));}if(e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,i-1));}if(e.key==='Enter'){e.preventDefault();choose(index);}}}><label className="search-field palette-search"><Search size={20}/><input autoFocus value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}} placeholder={tr("Search profiles, pages and settings…")} aria-label={tr("Command search")}/></label><div className="palette-results">{rows.map((r,i)=><button key={r.id} className={i===index?'selected':''} onMouseEnter={()=>setIndex(i)} onClick={()=>choose(i)}><r.icon size={19}/><div><strong>{r.label}</strong><small>{r.caption}</small></div><ArrowRight size={16}/></button>)}{!rows.length&&<Empty title={tr("No matches")} description={tr("Try a page, profile or Minecraft version.")}/>}</div><footer className="palette-footer"><span>↑ ↓ Navigate</span><span>↵ Open</span><span>Esc Close</span></footer></div></Dialog>;
}
export function App(){
  useLauncherTypography();useLauncherLocale();
  const [miniCompanion,setMiniCompanion]=useState(false);
  const [musicOpen,setMusicOpen]=useState(false);const activity=useLocalActivity();
  const state=useWorkspace();const [section,setSection]=useState<Section>('home');const [bedrockTab,setBedrockTab]=useState<BedrockTab>('Home');const [detail,setDetail]=useState<string>();const [popover,setPopover]=useState<'downloads'|'accounts'|'notifications'>();const initialized=useRef(false);const [projectId,setProjectId]=useState<string>();const [availableVersions,setAvailableVersions]=useState<{release?:string;snapshot?:string}>();const lastCatalogCheck=useRef(0);const [navTooltip,setNavTooltip]=useState<{label:string;left:number;top:number}>();
  const [requestedVersion,setRequestedVersion]=useState('');
  const [guideDismissed,setGuideDismissed]=useState(false);
  const [editionTransition,setEditionTransition]=useState<{target:'home'|'bedrock';sequence:number}>();
  const navigationSequence=useRef(0),requestedSection=useRef<Section>('home');
  const preferences=state.workspace?.preferences;
  const latestPreferences=useRef(preferences);latestPreferences.current=preferences;
  const profile=state.workspace?.profiles.find(p=>p.id===state.selected);const detailProfile=state.workspace?.profiles.find(p=>p.id===detail);
  const stopEdition=()=>setEditionTransition(undefined);
  const motionAllowed=()=>!latestPreferences.current?.reducedMotion&&latestPreferences.current?.animations!==false&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const commitNavigation=(page:Section)=>{requestedSection.current=page;setProjectId(undefined);setSection(page);setDetail(undefined);setPopover(undefined);window.location.hash=page;};
  const navigate=(page:Section)=>{navigationSequence.current++;stopEdition();commitNavigation(page);};
  const dismissGuide=()=>{
    setGuideDismissed(true);
    void actions.run(()=>request('preferences:set',{welcomeTutorial:'complete'}));
  };
  const switchEdition=(target:'home'|'bedrock')=>{
    if(requestedSection.current===target)return;
    const sequence=++navigationSequence.current;
    setEditionTransition(motionAllowed()?{target,sequence}:undefined);
    setNavTooltip(undefined);
    if(target==='bedrock')setBedrockTab('Home');
    commitNavigation(target);
  };
  useEffect(()=>{const query=window.matchMedia('(prefers-reduced-motion: reduce)'),changed=()=>{if(!motionAllowed())stopEdition();};changed();query.addEventListener('change',changed);return()=>query.removeEventListener('change',changed);},[preferences?.reducedMotion,preferences?.animations]);
  const open=(p:Profile)=>{navigationSequence.current++;stopEdition();requestedSection.current='profiles';actions.select(p);setDetail(p.id);setSection('profiles');setPopover(undefined);window.location.hash=`profiles/${p.id}`;};
  useEffect(()=>{const route=()=>{const [page,id]=window.location.hash.slice(1).split('/');if((page==='bedrock'||navigation.some(row=>row.id===page))&&page!==requestedSection.current){navigationSequence.current++;stopEdition();requestedSection.current=page as Section;}if(page==='bedrock'){setSection('bedrock');if(bedrockNavigation.some(row=>row.id.toLowerCase()===id?.toLowerCase()))setBedrockTab(bedrockNavigation.find(row=>row.id.toLowerCase()===id?.toLowerCase())!.id);else setBedrockTab('Home');}else if(navigation.some(n=>n.id===page)){setSection(page as Section);setDetail(page==='profiles'?id:undefined);}};route();window.addEventListener('hashchange',route);return()=>window.removeEventListener('hashchange',route);},[]);
  useEffect(()=>{void actions.refresh();const unsubscribe=window.raichi?.onWorkspaceChanged(()=>void actions.refresh());const handler=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();actions.palette(true);}};window.addEventListener('keydown',handler);return()=>{unsubscribe?.();window.removeEventListener('keydown',handler);};},[]);
  useEffect(()=>{if(state.workspace&&!initialized.current){initialized.current=true;if(!window.location.hash){const page=state.workspace.preferences.startPage==='client'?'home':state.workspace.preferences.startPage;requestedSection.current=page;setSection(page);}}},[state.workspace]);
  useEffect(()=>{
    if(!preferences?.autoCheckMinecraftUpdates){setAvailableVersions(undefined);return;}
    let active=true,checking=false,retryAt=0;
    const check=async()=>{
      if(checking||document.visibilityState==='hidden'||Date.now()<retryAt||Date.now()-lastCatalogCheck.current<6*60*60*1000)return;
      checking=true;
      try{
        const catalog=await request('catalog:refresh',undefined);
        if(!active)return;
        if(catalog.cached){retryAt=Date.now()+5*60*1000;return;}
        lastCatalogCheck.current=Date.now();
        window.dispatchEvent(new Event('raichi:catalog-updated'));
        const releaseKey='raichi.dismissed-minecraft-release',snapshotKey='raichi.dismissed-minecraft-snapshot';
        let previousRelease='',previousSnapshot='';try{previousRelease=window.localStorage.getItem(releaseKey)??'';previousSnapshot=window.localStorage.getItem(snapshotKey)??'';}catch{}
        const updates={release:previousRelease!==catalog.latest.release?catalog.latest.release:undefined,snapshot:previousSnapshot!==catalog.latest.snapshot&&catalog.latest.snapshot!==catalog.latest.release?catalog.latest.snapshot:undefined};
        setAvailableVersions(updates.release||updates.snapshot?updates:undefined);
      }catch{retryAt=Date.now()+5*60*1000;}finally{checking=false;}
    };
    void check();
    const timer=window.setInterval(()=>void check(),60*1000);
    window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
    return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
  },[preferences?.autoCheckMinecraftUpdates]);
  const dismissVersions=()=>{try{if(availableVersions?.release)window.localStorage.setItem('raichi.dismissed-minecraft-release',availableVersions.release);if(availableVersions?.snapshot)window.localStorage.setItem('raichi.dismissed-minecraft-snapshot',availableVersions.snapshot);}catch{}setAvailableVersions(undefined);};
  const openLatest=(version:string)=>{setRequestedVersion(version);dismissVersions();navigate('profiles');};
  useEffect(()=>{const show=()=>setPopover('downloads');window.addEventListener('raichi:open-downloads',show);return()=>window.removeEventListener('raichi:open-downloads',show);},[]);
  const p=state.workspace?.preferences;
  function content(){

    if(state.loading)return <Spinner label={tr("Opening your workspace…")}/>;
    if(state.error)return <Empty icon={<ShieldCheck size={36}/>} title={tr("Your workspace could not open")} description={state.error} action={<Button onClick={()=>actions.refresh()}>{tr("Retry")}</Button>}/>;
    if(detailProfile)return <ProfileDetails key={detailProfile.id} profile={detailProfile} onBack={()=>navigate('profiles')}/>;
    if(section==='home')return <Home onNavigate={navigate} onOpen={open} onSwitchEdition={switchEdition} miniCompanion={miniCompanion}/>;
    if(section==='profiles')return <VersionLibrary onOpen={open} initialVersion={requestedVersion} onInitialVersionHandled={()=>setRequestedVersion('')}/>;
    if(section==='accounts')return <Accounts/>;
    if(section==='bedrock')return <Bedrock activeTab={bedrockTab} onTabChange={tab=>{setBedrockTab(tab);window.location.hash=`bedrock/${encodeURIComponent(tab.toLowerCase())}`;}} onSwitchEdition={switchEdition}/>;
    if(section==='discover')return <Discover initialProject={projectId} onProjectClose={()=>setProjectId(undefined)}/>;
    if(section==='settings')return <Settings/>;
    if(section==='mission')return <Mission/>;
    if(section==='screenshots')return <Screenshots/>;
    if(section==='skins')return <Skins/>;
    if(section==='servers')return <Servers/>;
    return <Store/>;
  }
  return (
    <div className={`app-shell ${section==='bedrock'?'edition-bedrock':''} ${p?.density==='compact'?'compact':'comfortable'} ${p?.animations===false||p?.reducedMotion?'reduce-motion':''}`}>
      <header className="topbar">
        <div className="brand brand-logo-only" aria-label="Raichi"><span className="brand-mark" aria-hidden="true">R</span></div>
        <div className="breadcrumbs"><span>{section==='bedrock'?`Bedrock · ${tr(bedrockTab)}`:detailProfile?tr('Profiles'):tr(navigation.find(n=>n.id===section)?.label??'')}</span>{detailProfile&&<><ChevronRight size={13}/><strong>{detailProfile.name}</strong></>}</div>
        <div className="topbar-tools">
          <button className="icon-button" aria-label="Local companion" data-tooltip="Local companion" onClick={()=>window.dispatchEvent(new Event('raichi:open-companion'))}><Sparkles size={18}/></button>
          <button className="icon-button" aria-label={tr("Music")} data-tooltip="Music" onClick={()=>setMusicOpen(true)}><Music2 size={18}/></button>
          <button className="icon-button" aria-label={tr("Downloads")} data-tooltip="Downloads" onClick={()=>setPopover('downloads')}><Download size={18}/></button>
          <button className="icon-button" aria-label={tr("Notifications")} data-tooltip="Notifications" onClick={()=>setPopover('notifications')}><Bell size={18}/>{activity.unread>0&&<span className="notification-count" aria-hidden="true">{activity.unread>99?'99+':activity.unread}</span>}</button>
          <button className="account-button" aria-label="Open accounts" data-tooltip="Accounts" onClick={()=>setPopover('accounts')}><UserRound size={17}/><ChevronDown size={13}/></button>
        </div>
        <div className="window-controls">{(['minimize','maximize','close'] as const).map((id,i)=><button key={id} aria-label={tr(id)} onClick={()=>actions.run(()=>request('window:control',id))}>{i===0?<Minus size={16}/>:i===1?<Square size={13}/>:<X size={17}/>}</button>)}</div>
      </header>
      {availableVersions&&<div className="version-update-banner" role="status"><Sparkles size={18}/><span><strong>Fresh from Minecraft</strong>{availableVersions.release&&` Release ${availableVersions.release}.`}{availableVersions.snapshot&&` Snapshot ${availableVersions.snapshot}.`} Open a version to set up a profile; game files install when you launch.</span>{availableVersions.release&&<Button variant="quiet" onClick={()=>openLatest(availableVersions.release!)}>Release {availableVersions.release}<ArrowRight size={15}/></Button>}{availableVersions.snapshot&&<Button variant="quiet" onClick={()=>openLatest(availableVersions.snapshot!)}>Latest snapshot<ArrowRight size={15}/></Button>}<button className="icon-button" aria-label="Dismiss version notice" onClick={dismissVersions}><X size={16}/></button></div>}
      <div className="shell-body">
        <nav className={`page-navigation ${section==='bedrock'?'bedrock-navigation':''}`} aria-label={section==='bedrock'?'Bedrock navigation':'Java navigation'}>{(section==='bedrock'?bedrockNavigation:navigation).map(n=><button className="page-nav-button" key={n.id} aria-label={tr(n.label)} aria-describedby={navTooltip?.label===n.label?'nav-hover-label':undefined} aria-current={section==='bedrock'?bedrockTab===n.id?'page':undefined:section===n.id?'page':undefined} onMouseEnter={event=>{const rect=event.currentTarget.getBoundingClientRect();setNavTooltip({label:n.label,left:document.documentElement.dir==='rtl'?rect.left-12:rect.right+12,top:rect.top+rect.height/2});}} onMouseLeave={()=>setNavTooltip(undefined)} onFocus={event=>{const rect=event.currentTarget.getBoundingClientRect();setNavTooltip({label:n.label,left:document.documentElement.dir==='rtl'?rect.left-12:rect.right+12,top:rect.top+rect.height/2});}} onBlur={()=>setNavTooltip(undefined)} onClick={()=>section==='bedrock'?(setBedrockTab(n.id as BedrockTab),window.location.hash=`bedrock/${encodeURIComponent(n.id.toLowerCase())}`):navigate(n.id as Section)}><n.icon size={21}/><span>{tr(n.label)}</span></button>)}</nav>
        <main className={`viewport ${section==='home'||section==='bedrock'?'edition-viewport':''}`}><div className="page" key={`${section}-${detail??''}`}>{content()}</div></main>
        {editionTransition&&<EditionTransition key={editionTransition.sequence} target={editionTransition.target} onEnd={()=>setEditionTransition(current=>current?.sequence===editionTransition.sequence?undefined:current)}/>}
      </div>
      {state.toast&&<div role="status" className="toast" data-notification-position={p?.notificationPolicy?.position??'bottom-center'} key={state.toast.id}><ShieldCheck size={18}/>{state.toast.message}</div>}
      {navTooltip&&<div id="nav-hover-label" className="nav-hover-label" role="tooltip" style={{left:navTooltip.left,top:navTooltip.top}}>{tr(navTooltip.label)}</div>}
      {state.palette&&<Palette onNavigate={navigate} onOpen={open}/>}
      <MusicPlayer open={musicOpen} onClose={()=>setMusicOpen(false)}/>
      <LauncherNotifications onOpen={open}/>
      {publicTestFeatures.localAi&&<CompanionOverlay onMiniModeChange={setMiniCompanion} page={detailProfile?'profile-details':section}/>}
      {!guideDismissed&&p?.welcomeTutorial==='pending'&&section==='home'&&!state.loading&&<LauncherGuide onClose={dismissGuide}/>}
      {popover&&<Dialog title={tr(popover==='downloads'?'Downloads':popover==='accounts'?'Accounts':'Notifications')} onClose={()=>setPopover(undefined)}>
        {popover==='downloads'?<Downloads onProject={id=>{navigate('discover');setProjectId(id);}}/>:popover==='accounts'?<div className="account-menu"><article className="account-overview-card panel"><div className="account-overview-icon online"><Cloud size={20}/></div><div><span className="eyebrow">MICROSOFT · ONLINE</span><h2>Sign-in not connected</h2><p>This preview does not have an active Microsoft sign-in session.</p></div></article><article className="account-menu-active"><div className="account-overview-icon local"><Gamepad2 size={19}/></div><div><span className="eyebrow">CURRENT LOCAL PLAYER</span><strong>{profile?.launch?.playerName||'No profile selected'}</strong><small>{profile?`${profile.name} · Minecraft ${profile.version} · ${profile.loader}`:'Choose a profile to set a local player name.'}</small></div></article><Button variant="primary" onClick={()=>navigate('accounts')}>Manage accounts</Button></div>:<ActivityInbox activity={activity} profiles={state.workspace?.profiles??[]} onOpen={open}/>}
      </Dialog>}
    </div>
  );
}
