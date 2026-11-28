import{translateUi as tr}from'../state/locale';
import {ArrowUpRight,Plus,Layers,Boxes,SlidersHorizontal,Shirt,MonitorPlay,Gauge} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {useWorkspace,actions,request} from '../state/workspace';
import {useAppliedSkin} from '../state/applied-skin';
import {Button,Empty,PageHeading} from '../components/ui';
import {ArtworkImage,ArtworkPicker} from '../components/ArtworkPicker';
import {PlayerPreview} from '../components/PlayerPreview';
import {defaultPlayer} from '../shared/default-player';
import {publicTestFeatures} from '../shared/public-test-features';
import {clientBuilds} from '../shared/client-builds';
import {RaichiClientControl} from '../components/RaichiClientControl';
import {WorldScene,worldPresets,type WorldPreset} from '../components/WorldScene';
import {EditionSwitcher} from '../components/EditionSwitcher';
import {CreateProfile,ProfileCard} from './Profiles';
import {LaunchControl,useSessions} from './Launch';
import {PlaystyleMenu} from '../components/Playstyles';
import {PerformanceDialog} from '../components/PerformanceCheck';
import {activeSetup,setupRoot} from '../shared/playstyles';
import type {Profile,Section,Preferences} from '../shared/contracts';

export function Home({onNavigate,onOpen,onSwitchEdition,miniCompanion=false}:{miniCompanion?:boolean;onNavigate:(section:Section)=>void;onOpen:(profile:Profile)=>void;onSwitchEdition:(section:'home'|'bedrock')=>void}){
  const {workspace,selected}=useWorkspace(),profiles=workspace?.profiles??[];
  const chosen=profiles.find(p=>p.id===selected),root=chosen?setupRoot(chosen,profiles):undefined;
  const profile=root?activeSetup(root,profiles):undefined,preferences=workspace?.preferences;
  const sessions=useSessions();
  const projectorReady=Boolean(profile&&sessions.some(session=>session.profileId===profile.id&&session.state==='running'&&session.pid));
  const [create,setCreate]=useState(false),[customize,setCustomize]=useState(false);
  const [scrolling,setScrolling]=useState(false);
  const [clientPreset,setClientPreset]=useState(false);const bundledClient=clientBuilds[0];
  const [artworkOpen,setArtworkOpen]=useState(false);
  const [performanceProfile,setPerformanceProfile]=useState<Profile>();
  const personalizeRef=useRef<HTMLElement>(null);
  const applied=useAppliedSkin(profile),skin=applied.skin;
  useEffect(()=>{let timer:ReturnType<typeof setTimeout>|undefined;const onScroll=()=>{setScrolling(true);if(timer)clearTimeout(timer);timer=setTimeout(()=>setScrolling(false),180);};window.addEventListener('scroll',onScroll,{passive:true});return()=>{window.removeEventListener('scroll',onScroll);if(timer)clearTimeout(timer);};},[]);
  useEffect(()=>{if(customize)requestAnimationFrame(()=>personalizeRef.current?.scrollIntoView({behavior:preferences?.reducedMotion?'auto':'smooth',block:'nearest'}));},[customize,preferences?.reducedMotion]);
  const scene:WorldPreset=worldPresets.some(row=>row.id===preferences?.homeScene)?preferences!.homeScene as WorldPreset:preferences?.homeScene==='obsidian'||preferences?.homeScene==='dusk'?'nether':'meadow';
  const recent=profiles.filter(profile=>!profile.playstyle).sort((a,b)=>String(activeSetup(b,profiles).lastPlayed??b.lastPlayed??'').localeCompare(String(activeSetup(a,profiles).lastPlayed??a.lastPlayed??''))).slice(0,4);
  const update=(fields:Partial<Preferences>)=>actions.run(async()=>{await request('preferences:set',fields);await actions.refresh();});
  return <>
    <div className="edition-home-heading"><PageHeading title={tr("Welcome to Raichi")} actions={<><EditionSwitcher value="home" onChange={onSwitchEdition}/><Button aria-expanded={customize} aria-controls="home-personalize" onClick={()=>setCustomize(value=>!value)}><SlidersHorizontal size={16}/>{customize?'Close personalization':'Personalize'}</Button></>}/></div>
    <section className={`launchpad-hero raichi-home-hero edition-home-hero raichi-java-home scene-${scene} ${preferences?.homePlayer===false?'player-hidden':''}`} aria-label="Minecraft Java launch setup">
      <WorldScene scene={scene} className="home-world-scene" label="Minecraft title panorama" still/>
      <ArtworkImage choice={preferences?.homeArtwork} className="home-custom-artwork"/><div className="home-hero-vignette"/>
      <div className="hero-copy home-hero-copy">
        <div className="home-hero-kicker">Java Edition</div>
        <h2>{profile?`Minecraft ${profile.version}`:'Start playing Minecraft'}</h2>
        <p className="home-game-caption">{profile?<>{profile.loader}{profile.launch?.playerName&&<> <span aria-hidden="true">·</span> {profile.launch.playerName}</>}</>:'Create a profile to choose a version and loader.'}</p>
        {profile&&root?<>
          <div className="home-setup-controls">
            <label className="home-setup-profile"><span>Profile</span><select aria-label={tr("Home profile")} value={root.id} onChange={e=>{const next=profiles.find(p=>p.id===e.target.value);if(next)actions.select(next);}}>{profiles.filter(row=>!row.playstyle).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
            <PlaystyleMenu key={root.id} root={root}/>
          </div>
          <div className="hero-actions home-play-actions"><LaunchControl key={profile.id} profile={profile} compact/><Button variant="quiet" onClick={()=>onOpen(root)}><Layers size={16}/>{tr("Open profile")}</Button></div>
        </>:<div className="hero-actions home-play-actions"><Button variant="primary" onClick={()=>setCreate(true)}><Plus size={18}/>{tr("Create profile")}</Button></div>}
      </div>
      {preferences?.homePlayer!==false&&<div className="hero-player home-hero-player" data-home-companion-anchor><div className="hero-player-halo"/>{!publicTestFeatures.localAi&&<><PlayerPreview variant="home" skin={skin} animation={preferences?.homePose??'float'} rotating={preferences?.homeRotation??false} layers paused={scrolling} allowScriptedGreetings={false}/><div className="hero-player-label"><span>{skin?.name??defaultPlayer.name}</span></div></>}</div>}
    </section>
    {customize&&<section ref={personalizeRef} id="home-personalize" className="home-personalize panel" aria-label={tr("Customize home")}><Button onClick={()=>setArtworkOpen(true)}>{tr("Home artwork")}</Button><label className="field-label">{tr("Scene")}<select value={scene} onChange={e=>update({homeScene:e.target.value as Preferences['homeScene']})}>{worldPresets.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label><div className="field-label">{tr("Character")}<span>{applied.skin?.name??(applied.refreshing?tr("Checking applied skin…"):defaultPlayer.name)}</span><small>{tr("Apply a skin in Skin Studio to update every character preview.")}</small></div><label className="field-label">{tr("Pose")}<select value={preferences?.homePose??'float'} onChange={e=>update({homePose:e.target.value as Preferences['homePose']})}><option value="float">{tr("Floating")}</option><option value="idle">{tr("Idle")}</option><option value="walk">{tr("Walking")}</option><option value="none">{tr("Still")}</option></select></label><label className="home-check"><input type="checkbox" checked={preferences?.homePlayer??true} onChange={e=>update({homePlayer:e.target.checked})}/>{tr("Show player")}</label><label className="home-check"><input type="checkbox" checked={preferences?.homeRotation??false} onChange={e=>update({homeRotation:e.target.checked})}/>{tr("Auto rotate")}</label><label className="home-check"><input type="checkbox" checked={preferences?.homeLife??true} onChange={e=>update({homeLife:e.target.checked})}/>{tr("Idle actions")}</label>{publicTestFeatures.localAi&&<label className="home-check"><input type="checkbox" checked={preferences?.homeGreetings??true} onChange={e=>update({homeGreetings:e.target.checked})}/>{tr("Character greetings")}</label>}{publicTestFeatures.localAi&&<label className="home-check"><input type="checkbox" checked={preferences?.homeVoice??false} onChange={e=>update({homeVoice:e.target.checked})}/>{tr("Local voice, when available")}</label>}<Button variant="quiet" onClick={()=>onNavigate('skins')}>{tr("Skin library")}<ArrowUpRight size={15}/></Button></section>}
    <section className="home-play-library" aria-label={tr("Recently played")}>
      <div className="section-heading home-section-heading"><h2>{tr("Recently played")}</h2><Button variant="quiet" onClick={()=>onNavigate('profiles')}>{tr("All profiles")}<ArrowUpRight size={16}/></Button></div>
      {recent.length?<div className="profile-grid home-recent-grid">{recent.map(p=><ProfileCard key={p.id} profile={p} onOpen={()=>onOpen(p)}/>)}</div>:<Empty title="No recent profiles" description="Your Java profiles appear here."/>}
    </section>
    <div className="home-launch-extras">
      <RaichiClientControl profile={profile} onSetup={()=>{setClientPreset(true);setCreate(true);}}/>
      <div className="home-quicklinks home-tool-links">
        <button disabled={!profile} onClick={()=>profile&&setPerformanceProfile(profile)}><Gauge size={21}/><div><strong>Performance</strong><span>Review your game setup</span></div><ArrowUpRight size={17}/></button>
        <button onClick={()=>onNavigate('skins')}><Shirt size={21}/><div><strong>Skin Studio</strong></div><ArrowUpRight size={17}/></button>
        <button onClick={()=>onNavigate('discover')}><Boxes size={21}/><div><strong>{tr("Explore mods & packs")}</strong></div><ArrowUpRight size={17}/></button>
        <button className="home-projector-link" disabled={!projectorReady} onClick={()=>profile&&actions.run(()=>request('externalTools:openProjector',{profileId:profile.id}))}><MonitorPlay size={21}/><div><strong>Game Projector</strong><span>{projectorReady?'Open your speedrun screen':'Start Minecraft to mirror your game'}</span></div><ArrowUpRight size={17}/></button>
      </div>
    </div>
    {artworkOpen&&<ArtworkPicker target={{}} choice={preferences?.homeArtwork} onClose={()=>setArtworkOpen(false)}/>}
    {performanceProfile&&<PerformanceDialog key={performanceProfile.id} profile={performanceProfile} onClose={()=>setPerformanceProfile(undefined)}/>}
    {create&&<CreateProfile initialVersion={clientPreset?bundledClient?.minecraft:undefined} initialLoader={clientPreset?bundledClient?.loader:undefined} includeClient={clientPreset} onClose={()=>{setCreate(false);setClientPreset(false);}} onCreated={p=>{setCreate(false);setClientPreset(false);actions.select(p);onOpen(p);}}/>}
  </>;
}
