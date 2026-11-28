import { useEffect, useRef, useState } from 'react';
import { Blocks, Check, ChevronRight, File, Package } from 'lucide-react';
import { actions, request } from '../state/workspace';
import { Button, Dialog, SearchField, Spinner } from './ui';
import type { Entry, ModVersionPlan, MinecraftVersion, Profile, VersionCatalog } from '../shared/contracts';

type Props = {
  profile: Profile;
  onClose: () => void;
  /** When true, review the selected profile's shared mods before launching it. */
  preflight?: boolean;
  onContinue?: () => Promise<void>;
};

export function VersionSwitchDialog({ profile, onClose, preflight = false, onContinue }: Props) {
  const [catalog, setCatalog] = useState<VersionCatalog>();
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState(profile.version);
  const [plan, setPlan] = useState<ModVersionPlan>();
  const [packs, setPacks] = useState<Entry[]>([]);
  const [shaders, setShaders] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [launching,setLaunching]=useState(false);
  const [error, setError] = useState('');
  const reviewGeneration=useRef(0),applying=useRef(false),continuing=useRef<Promise<void>|undefined>(undefined);
  const continueRef=useRef(onContinue);continueRef.current=onContinue;

  async function continueLaunch(){
    if(continuing.current)return continuing.current;
    const next=continueRef.current;if(!next)return;
    setLaunching(true);
    const operation=Promise.resolve().then(next);continuing.current=operation;
    try{await operation;}finally{continuing.current=undefined;setLaunching(false);}
  }

  async function review(target = version) {
    const generation=++reviewGeneration.current;
    setBusy(true);
    setError('');
    setPlan(undefined);
    setPacks([]);setShaders([]);
    try {
      // Pack artwork is supplemental. Its loading or failure must never hold
      // up an empty mod review or prevent Minecraft from starting.
      void request('content:list',{profileId:profile.id,kind:'resourcepacks'}).then(rows=>{if(generation===reviewGeneration.current)setPacks(rows.filter(row=>!row.directory));}).catch(()=>{});
      void request('content:list',{profileId:profile.id,kind:'shaderpacks'}).then(rows=>{if(generation===reviewGeneration.current)setShaders(rows.filter(row=>!row.directory));}).catch(()=>{});
      const nextPlan=await request('content:versionPlan', { profileId: profile.id, version: target });
      if(generation!==reviewGeneration.current)return;
      setPlan(nextPlan);
      if(preflight&&continueRef.current&&isNoChangePlan(nextPlan))await continueLaunch();
    } catch (reason) {
      if(generation===reviewGeneration.current)setError(reason instanceof Error ? reason.message : 'Compatibility review failed.');
    } finally {
      if(generation===reviewGeneration.current)setBusy(false);
    }
  }

  function isNoChangePlan(value:ModVersionPlan){
    return value.totalBytes===0&&value.unavailable.length===0&&value.unrecognized.length===0&&value.compatible.every(row=>row.alreadyCurrent&&!row.wasDisabled);
  }

  useEffect(() => {
    if (!preflight) {
      let current = true;
      request('catalog:versions', undefined)
        .then(value => { if (current) setCatalog(value); })
        .catch(reason => { if (current) setError(reason instanceof Error ? reason.message : 'Version catalog unavailable.'); });
      return () => { current = false; };
    }
    void review(profile.version);
    return () => { reviewGeneration.current++; };
  }, [preflight, profile.id, profile.version, profile.loader]);

  const versions = catalog?.versions.filter(row => row.id.toLowerCase().includes(query.toLowerCase())) ?? [];

  async function apply(strategy: 'update' | 'disable-all') {
    if (!plan||applying.current||continuing.current) return;
    applying.current=true;
    setBusy(true);
    setError('');
    try {
      const result = await request('content:versionApply', { planId: plan.id, profileId: profile.id, strategy });
      setPlan(undefined);
      await actions.refresh();
      actions.toast(`${result.updated} compatible mods updated · ${result.disabled} kept disabled`);
      if (preflight && continueRef.current) await continueLaunch();
      else onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The mod changes could not be applied.');
    } finally {
      setBusy(false);
      applying.current=false;
    }
  }

  async function playAsIs(){
    if(!continueRef.current||continuing.current||applying.current)return;
    setError('');
    try{await continueLaunch();}
    catch(reason){setError(reason instanceof Error?reason.message:'Minecraft could not launch with the current files.');}
  }

  const title = preflight ? 'Prepare mods for this launch' : 'Switch Minecraft version';
  const footer = plan
    ? preflight
      ? <><Button disabled={busy||launching} onClick={onClose}>Cancel launch</Button><Button disabled={busy||launching} onClick={()=>void playAsIs()}>{launching?'Launching…':'Play with current files'}</Button><Button variant="primary" disabled={busy||launching} onClick={() => void apply('update')}>{busy ? 'Preparing…' : 'Apply compatible mods & play'}</Button></>
      : <><Button disabled={busy} onClick={() => setPlan(undefined)}>Choose another version</Button><Button disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={() => void apply('disable-all')}>Disable all mods</Button><Button variant="primary" disabled={busy} onClick={() => void apply('update')}>{busy ? 'Updating…' : 'Update compatible mods & switch'}</Button></>
    : preflight
      ? <><Button disabled={launching} onClick={onClose}>Cancel launch</Button><Button disabled={launching} onClick={()=>void playAsIs()}>{launching?'Launching…':'Launch without mod review'}</Button><Button variant="primary" disabled={busy || !error || launching} onClick={() => void review(profile.version)}>{busy ? 'Reviewing…' : 'Retry compatibility check'}</Button></>
      : <><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || version === profile.version} onClick={() => void review()}>{busy ? 'Reviewing…' : 'Review version & mods'}</Button></>;

  return <Dialog title={title} busy={busy||launching} onClose={onClose} footer={footer}>
    {!plan ? preflight
      ? <><p className="muted">Before launching Minecraft {profile.version} · {profile.loader}, Raichi is checking the mods in your shared Minecraft folder. This only changes the mod files after you choose an option.</p>{busy ? <Spinner label="Checking shared mods…"/> : null}</>
      : <><p className="muted">Choose a Minecraft version. Raichi checks shared mods and lists the resource packs and shaders that will stay in place.</p><SearchField value={query} onChange={setQuery} placeholder="Search Minecraft versions…"/>{catalog ? <div className="version-switch-list">{versions.slice(0, 100).map((row: MinecraftVersion) => <button key={row.id} aria-pressed={version === row.id} onClick={() => setVersion(row.id)}><Blocks size={18}/><span><strong>{row.id}</strong><small>{row.type.replace('_', ' ')} · {new Date(row.released).toLocaleDateString()}</small></span><span>{row.id === catalog.latest.release ? 'LATEST' : ''}</span></button>)}</div> : <Spinner label="Loading Minecraft versions…"/>}</>
      : <>
        <div className="version-switch-summary">{preflight ? <><strong>Minecraft {plan.toVersion} · {plan.loader}</strong><span>{plan.compatible.length} compatible · {plan.unavailable.length} unavailable · {plan.unrecognized.length} unverified</span></> : <><strong>{plan.fromVersion}<ChevronRight size={15}/>{plan.toVersion}</strong><span>{plan.loader.toUpperCase()} · {plan.compatible.length} compatible · {plan.unavailable.length} unavailable</span></>}<small>{(plan.totalBytes / 1048576).toFixed(1)} MB to download</small></div>
        <p className="muted">Compatible mod releases are checked for this version and loader. Unavailable or unidentified mods are switched off and kept in the same folder for later; they are never removed. Resource packs and shaders are listed below and stay enabled in their existing folders. Their compatibility can vary by game version and renderer, so Raichi flags them for your review instead of guessing or replacing them.</p>
        {plan.compatible.length > 0 && <section className="migration-group"><h3>Compatible mods</h3>{plan.compatible.map(row => <div key={`${row.projectId}:${row.fromFile}`}><Check size={15}/><span><strong>{row.title}</strong><small>{row.fromFile} → {row.toFile} · {row.version}{row.wasDisabled ? ' · saved copy currently disabled' : row.alreadyCurrent ? ' · already current' : ''}</small></span></div>)}</section>}
        {plan.unavailable.length > 0 && <section className="migration-group unavailable"><h3>Unavailable · will be disabled</h3>{plan.unavailable.map(row => <div key={row.file}><Package size={15}/><span><strong>{row.title}</strong><small>{row.file} · {row.reason}</small></span></div>)}</section>}
        {plan.unrecognized.length > 0 && <section className="migration-group unresolved"><h3>Unverified files · will be disabled</h3>{plan.unrecognized.map(file => <div key={file}><File size={15}/><span><strong>{file}</strong><small>Not listed by the compatibility provider. Preserved with a .disabled suffix.</small></span></div>)}</section>}
        {!plan.compatible.length && !plan.unavailable.length && !plan.unrecognized.length && <div className="inline-info">No mod JARs need a compatibility change.</div>}
        <section className="migration-assets" aria-label="Resource packs and shaders in the shared folder">
          <div className="migration-assets-heading"><strong>Resource packs · {packs.length}</strong><span>Left in place</span></div>
          {packs.length?<ul>{packs.map(row=><li key={row.id}><span>{row.name}</span><small>{row.enabled?'Enabled':'Disabled'}</small></li>)}</ul>:<p>No resource packs found.</p>}
          <div className="migration-assets-heading"><strong>Shaders · {shaders.length}</strong><span>Left in place</span></div>
          {shaders.length?<ul>{shaders.map(row=><li key={row.id}><span>{row.name}</span><small>{row.enabled?'Enabled':'Disabled'}</small></li>)}</ul>:<p>No shader packs found.</p>}
          {(packs.length>0||shaders.length>0)&&<p className="migration-assets-note">These files are preserved and are not switched off or replaced automatically. Compatibility depends on the pack and rendering mod; review them in Minecraft after the version change.</p>}
        </section>
      </>}
    {error && <p className="setup-error" role="alert">{error}</p>}
  </Dialog>;
}
