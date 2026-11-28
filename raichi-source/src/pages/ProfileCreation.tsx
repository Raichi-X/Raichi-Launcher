import{translateUi as tr}from'../state/locale';
import { useEffect,useState } from 'react';
import { Check,ChevronLeft,ChevronRight,Layers,Boxes,Leaf,Flame,Blocks } from 'lucide-react';
import { Button,Dialog,Toggle } from '../components/ui';
import {ProfileVersionPicker} from '../components/ProfileVersionPicker';
import { actions,request,useWorkspace,workspaceSnapshot } from '../state/workspace';
import type {Profile,VersionCatalog,VersionLoaderCheck} from '../shared/contracts';
import {clientBuildFor,clientBuilds} from '../shared/client-builds';
import {ContentTransferDialog,TransferCategories} from '../components/ContentTransferDialog';
import type {TransferKind} from '../shared/content-transfer';
import {defaultPlayerIdentity} from '../shared/player-identity';
import {versionKindFor} from '../shared/version-art';
const loaders=[{id:'vanilla',title:'Vanilla',description:'Original Minecraft, without a mod loader.',icon:Blocks},{id:'fabric',title:'Fabric',description:'A light foundation for your Fabric mods.',icon:Leaf},{id:'forge',title:'Forge',description:'Classic Forge modding and modpacks.',icon:Flame},{id:'neoforge',title:'NeoForge',description:'The modern NeoForge mod ecosystem.',icon:Boxes},{id:'quilt',title:'Quilt',description:'A Quilt setup for compatible mods.',icon:Layers}];
export function CreateProfile({onClose,onCreated,initialVersion,initialLoader,includeClient=false}:{onClose:()=>void;onCreated:(profile:Profile)=>void;initialVersion?:string;initialLoader?:string;includeClient?:boolean}){
  const {workspace,selected}=useWorkspace();const existingPlayerName=defaultPlayerIdentity(workspace,selected);const [step,setStep]=useState(0),[name,setName]=useState(includeClient?'Raichi Client':''),[playerName,setPlayerName]=useState(existingPlayerName),[playerNameEdited,setPlayerNameEdited]=useState(false),[version,setVersion]=useState(initialVersion??''),[loaderChoice,setLoaderChoice]=useState(initialLoader),[withClient,setWithClient]=useState(true),[separate,setSeparate]=useState(true);
  const versionClientBuild=clientBuilds.find(build=>build.minecraft===version);
  const loader=loaderChoice??versionClientBuild?.loader??'vanilla';
  const selectedClientBuild=clientBuildFor({version,loader});
  const suggestedClientBuild=versionClientBuild??clientBuilds[0];
  const[bringContent,setBringContent]=useState(false),[sourceId,setSourceId]=useState(workspace?.profiles[0]?.id??''),[transferKinds,setTransferKinds]=useState<TransferKind[]>(['mods','resourcepacks','shaderpacks']),[createdProfile,setCreatedProfile]=useState<Profile>();
  const [controls,setControls]=useState<'shared'|'independent'|'copy'>('shared');
  const [settingsSourceId,setSettingsSourceId]=useState(selected??workspace?.profiles[0]?.id??'');
  const [copySettings,setCopySettings]=useState(true);
  useEffect(()=>{if(!playerNameEdited)setPlayerName(existingPlayerName);},[existingPlayerName,playerNameEdited]);
  const [catalog,setCatalog]=useState<VersionCatalog>(),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0),[query,setQuery]=useState(''),[category,setCategory]=useState<string>(initialVersion?versionKindFor(initialVersion):'release'),[busy,setBusy]=useState(false),[support,setSupport]=useState<VersionLoaderCheck>(),[supportLoading,setSupportLoading]=useState(false),[supportError,setSupportError]=useState('');
  useEffect(()=>{let canceled=false;setLoading(true);setError('');request(retry?'catalog:refresh':'catalog:versions',undefined).then(data=>{if(!canceled){setCatalog(data);setVersion(v=>v&&data.versions.some(row=>row.id===v)?v:data.latest.release);setLoading(false);}}).catch(e=>{if(!canceled){setError(e.message);setLoading(false);}});return()=>{canceled=true;};},[retry]);
  useEffect(()=>{if(step!==2||!version)return;let canceled=false;setSupport(undefined);setSupportError('');setSupportLoading(true);request('versions:checkSupport',{version,loader}).then(value=>{if(!canceled)setSupport(value);}).catch(reason=>{if(!canceled)setSupportError(reason instanceof Error?reason.message:'Support could not be checked.');}).finally(()=>{if(!canceled)setSupportLoading(false);});return()=>{canceled=true;};},[step,version,loader]);
  const settingsSource=workspace?.profiles.find(profile=>profile.id===settingsSourceId);
  const copyingControls=separate&&controls==='copy';
  const sameSettingsTarget=settingsSource?.version===version&&settingsSource.loader===loader;
  const valid=step===0?!!name.trim()&&/^[A-Za-z0-9_]{3,16}$/.test(playerName):step===1?!!catalog?.versions.some(v=>v.id===version):!!loader&&support?.loaderStatus!=='no-compatible-build'&&(!copyingControls||!!settingsSource);
  async function create(){
    setBusy(true);
    const result=await actions.run(async()=>{
      const created=await request('profiles:create',{
        name,playerName,version,loader,shared:!separate,
        ...(separate&&controls==='independent'?{controls:'independent' as const}:{}),
        ...(copyingControls&&settingsSource
          ?{controls:'independent' as const,inherit:{profileId:settingsSource.id,kind:copySettings?'settings' as const:'controls' as const}}
          :separate?{settings:copySettings?(settingsSource?{profileId:settingsSource.id}:{}):false as const}:{}),
      });
      if(withClient)return created;
      try{return await request('launch:client',{profileId:created.id,enabled:false});}
      catch(reason){actions.toast(`Profile created, but the client setting could not be saved: ${reason instanceof Error?reason.message:'Open this profile’s Launch settings to retry.'}`);return created;}
    });
    if(result){
      await actions.refresh();
      const profile=workspaceSnapshot()?.profiles.find(row=>row.id===result.id)??result;
      actions.select(profile);
      if(separate&&bringContent&&sourceId&&transferKinds.length)setCreatedProfile(profile);
      else onCreated(profile);
    }
    setBusy(false);
  }
  if(createdProfile)return <ContentTransferDialog profile={createdProfile} initialSourceId={sourceId} initialKinds={transferKinds} onClose={()=>onCreated(createdProfile)}/>;
  return <Dialog title={tr("Create an offline profile")} onClose={onClose} footer={<><span className="wizard-footer-summary">{step>0?`${name} · ${version||'Choose a version'}`:separate?'A separate folder for this profile’s mods, settings, packs and worlds.':'Use your linked Minecraft folder, or create a separate setup.'}</span>{step>0&&<Button disabled={busy} onClick={()=>setStep(s=>s-1)}><ChevronLeft size={16}/>{tr("Back")}</Button>}<Button variant="primary" disabled={!valid||busy} onClick={()=>step<2?setStep(s=>s+1):create()}>{tr(busy?'Creating…':step===2?'Create offline profile':'Continue')}{step<2&&<ChevronRight size={16}/>}</Button></>}>
    <nav className="wizard-steps" aria-label={tr("Profile creation steps")}>{['Your setup','Minecraft version','Mod loader'].map((label,i)=><div key={label} aria-current={step===i?'step':undefined} className={step>i?'complete':''}><span>{step>i?<Check size={13}/>:i+1}</span><strong>{tr(label)}</strong></div>)}</nav>
    <section className="wizard-page" key={step}>
      {step===2&&<section className="wizard-bring-content" aria-label="Keybinds and settings">
        <label className="field-label">Keybinds for this profile<select value={separate?controls:'shared'} disabled={!separate} onChange={event=>setControls(event.target.value as typeof controls)}>
          <option value="shared">Use my shared keybinds (recommended)</option>
          {!!workspace?.profiles.length&&<option value="copy">Copy keybinds from a profile once</option>}
          <option value="independent">Start with Minecraft defaults</option>
        </select></label>
        <p className="muted small">{!separate?'Profiles using the same Minecraft folder share its controls. Choose a separate folder to use different keybinds.':controls==='shared'?'Carry your saved keybinds into this version. Changes you save in game sync back to your shared keybinds.':'This profile will keep its own keybinds.'}</p>
        {separate&&<Toggle label="Import my saved game settings" description={sameSettingsTarget?'Copy your Minecraft preferences and mod configuration into this new profile.':'Carry compatible video, audio, mouse, chat and accessibility preferences into this version.'} value={copySettings} onChange={setCopySettings}/>}
        {separate&&(copySettings||copyingControls)&&!!workspace?.profiles.length&&<>
          <label className="field-label">Settings source<select aria-label="Settings source" value={settingsSourceId} onChange={event=>setSettingsSourceId(event.target.value)}>
            {workspace?.profiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name} · {profile.version} · {profile.loader}</option>)}
          </select></label>
          {copySettings&&<p className="muted small">{sameSettingsTarget?'Game preferences and mod settings are copied once.':'Compatible game preferences carry over. Mod configuration copies when the Minecraft version and loader match.'} You can customize this profile after creating it.</p>}
        </>}
      </section>}
      {step===0?<><h3>{tr("A place for your next adventure")}</h3><p className="muted">Each new setup starts in its own folder for this Minecraft version and loader. Your existing profiles and content stay in place.</p><label className="field-label">{tr("Profile name")}<input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={tr("Survival with friends")} maxLength={80}/></label><label className="field-label">{tr("Local player name")}<input value={playerName} onChange={e=>{setPlayerNameEdited(true);setPlayerName(e.target.value);}} placeholder={tr("3–16 letters, numbers or underscores")} maxLength={16}/></label><div className="inline-info"><Check size={16}/><span>The player name is grouped as one account in Accounts, even when it has profiles for several versions or loaders.</span></div><details className="wizard-advanced-folder"><summary>Advanced folder options</summary><Toggle label="Use linked Minecraft folder" description="Reuse the linked library’s mods, controls, packs and worlds. Other profiles using this folder will share those files." value={!separate} onChange={value=>setSeparate(!value)}/></details><div className="wizard-bring-content">{separate&&!!workspace?.profiles.length&&<><Toggle label="Bring compatible content" description="Choose an existing profile; review matching mods, resource packs and shaders after this profile is created." value={bringContent} onChange={setBringContent}/>{bringContent&&<><label className="field-label">Bring from<select aria-label="Bring from" value={sourceId} onChange={event=>setSourceId(event.target.value)}>{workspace.profiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name} · {profile.version} · {profile.loader}</option>)}</select></label><TransferCategories value={transferKinds} onChange={setTransferKinds}/></>}</>}</div><div className="wizard-folder"><span>{separate?"Separate profile folder · saved settings carried forward":"Linked Minecraft folder · use your existing library"}</span><p>{separate?"Raichi creates a version / loader / profile folder. Choose saved settings and compatible content to bring into this setup.":workspace?.preferences.linkedDirectory}</p></div></>:step===1?<ProfileVersionPicker catalog={catalog} loading={loading} error={error} query={query} onQuery={setQuery} category={category} onCategory={setCategory} selected={version} onSelect={setVersion} onRefresh={()=>setRetry(r=>r+1)}/>:<><h3>{tr("Choose the foundation")}</h3><p className="muted">Mods must match this loader and Minecraft {version}.</p><div className="loader-picker">{loaders.map(item=><button key={item.id} aria-pressed={loader===item.id} onClick={()=>setLoaderChoice(item.id)}><item.icon size={24}/><div><strong>{item.title}</strong><small>{item.description}</small></div>{loader===item.id&&<Check size={16}/>}</button>)}</div><section className="raichi-client-choice" data-available={Boolean(selectedClientBuild)}><div className="raichi-client-mark"><Layers size={20}/></div><div className="raichi-client-copy"><strong>Raichi in-game client</strong>{selectedClientBuild?<p>{withClient?"Raichi adds the client when you launch.":"This profile will launch with the client off."}</p>:<p>{versionClientBuild?`A verified client is available for Minecraft ${version} with ${loaders.find(item=>item.id===versionClientBuild.loader)?.title??versionClientBuild.loader}.`:`A verified client build is pending for Minecraft ${version}. You can still create and play this profile.`}</p>}</div>{selectedClientBuild?<Toggle label="Include Raichi in-game client" description="Add the HUD and client features to this profile automatically." value={withClient} onChange={setWithClient}/>:suggestedClientBuild&&<Button onClick={()=>{setVersion(suggestedClientBuild.minecraft);setLoaderChoice(suggestedClientBuild.loader);}}>{versionClientBuild?'Use verified loader':'Use supported setup'}</Button>}</section><section className="inline-info" role="status" aria-live="polite"><div><strong>{loader.toUpperCase()} · Minecraft {version}</strong>{supportLoading?<p>Checking official loader metadata and local game files…</p>:supportError?<p>{supportError} You can still create the profile, but do not treat this combination as verified.</p>:support?<><p>{support.loaderMessage}</p><p>{support.gameFilesMessage}</p><p>{support.clientMessage}</p><p className="muted small">Requires Java {support.javaMajor}. Catalog presence alone does not mean the game files are installed.</p></>:<p>Choose a version and loader to check this combination.</p>}</div></section></>}
    </section>
  </Dialog>;
}
