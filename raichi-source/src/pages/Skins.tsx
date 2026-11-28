import { useEffect, useRef, useState } from 'react';
import { Check, CloudUpload, Download, ExternalLink, Gamepad2, Globe2, Layers, Orbit, Pause, Pencil, Play, RotateCcw, ShieldCheck, Shirt, Sparkles, Star, Trash2, Upload } from 'lucide-react';
import { Button, Dialog, Empty, PageHeading, SearchField, Spinner } from '../components/ui';
import { supportsLocalSkinRenderer } from '../shared/client-builds';
import type { OnlineSkin, SavedServer, ServerList, Skin, SkinNetworkDeploymentStatus } from '../shared/contracts';
import { actions, request, useWorkspace } from '../state/workspace';
import { useAppliedSkin } from '../state/applied-skin';
import {defaultPlayer} from '../shared/default-player';
import { PlayerPreview, type PlayerPose } from '../components/PlayerPreview';
import { WorldScene, worldPresets, type WorldPreset } from '../components/WorldScene';
import {LooksDialog} from '../components/LooksDialog';

type SkinTarget = 'profile' | 'global' | 'singleplayer' | 'servers';

export function Skins() {
  const { workspace, selected: workspaceProfileId } = useWorkspace();
  const [skins, setSkins] = useState<Skin[]>([]);
  const [selected, setSelected] = useState<string>();
  const [targetProfileId, setTargetProfileId] = useState('');
  const [query, setQuery] = useState('');
  const [onlineName, setOnlineName] = useState('');
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineRows, setOnlineRows] = useState<OnlineSkin[]>([]);
  const [onlineOffset, setOnlineOffset] = useState(0);
  const [onlineCatalogBusy, setOnlineCatalogBusy] = useState(false);
  const [onlineAdding, setOnlineAdding] = useState('');
  const [sourceTab, setSourceTab] = useState<'library' | 'online'>('library');
  const [applyTab, setApplyTab] = useState<'apply' | 'sync'>('apply');
  const [syncMethod, setSyncMethod] = useState<'official' | 'raichi'>('official');
  const [officialTarget, setOfficialTarget] = useState<'java' | 'bedrock'>('java');
  const [officialBusy, setOfficialBusy] = useState(false);
  const [officialError, setOfficialError] = useState('');
  const [officialMessage, setOfficialMessage] = useState('');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [onlineMessage, setOnlineMessage] = useState('');
  const [target, setTarget] = useState<SkinTarget>('global');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applyMessage, setApplyMessage] = useState('');
  const [compatiblePrompt, setCompatiblePrompt] = useState(false);
  const [servers, setServers] = useState<SavedServer[]>([]);
  const [serverAddresses, setServerAddresses] = useState<string[]>([]);
  const [serversBusy, setServersBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [skinNetworkOrigin, setSkinNetworkOrigin] = useState('');
  const [networkStatus, setNetworkStatus] = useState<SkinNetworkDeploymentStatus>();
  const [networkStarting, setNetworkStarting] = useState(false);
  const [networkError, setNetworkError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [shareResult, setShareResult] = useState<{ok:boolean;message:string}>();
  const [animation, setAnimation] = useState<PlayerPose>('idle');
  const [previewScene, setPreviewScene] = useState<WorldPreset>('meadow');
  const [rotating, setRotating] = useState(false);
  const [layers, setLayers] = useState(true);
  const [rename, setRename] = useState(false);
  const [showLooks,setShowLooks]=useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState('');
  const reset = useRef(() => {});

  async function reload() {
    try {
      const rows = await request('skins:list', undefined);
      setSkins(rows);
      setSelected(current => rows.some(skin => skin.id === current)
        ? current
        : rows[0]?.id);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Skin library could not be read.');
    }
    setLoading(false);
  }

  useEffect(() => { void reload(); }, []);
  function selectSkin(id: string) {
    setSelected(id);
  }
  useEffect(() => setShareResult(undefined), [selected, targetProfileId, skinNetworkOrigin]);
  useEffect(() => {
    let live = true;
    Promise.all([request('setup:get', undefined), request('setup:skinNetworkProgress', undefined)])
      .then(([setup, status]) => { if (live) { setSkinNetworkOrigin(setup.skinNetworkOrigin); setNetworkStatus(status); setNetworkError(status.state === 'error' ? status.message : ''); } })
      .catch(() => { if (live) setNetworkError('Shared skin setup status could not be read.'); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (networkStatus?.state !== 'running') return;
    let live = true;
    const timer = window.setInterval(() => {
      void Promise.all([request('setup:skinNetworkProgress', undefined), request('setup:get', undefined)])
        .then(([status, setup]) => {
          if (!live) return;
          setNetworkStatus(status);
          if (setup.skinNetworkOrigin) setSkinNetworkOrigin(setup.skinNetworkOrigin);
          if (status.state === 'error') setNetworkError(status.message);
          if (status.state === 'complete') setNetworkError('');
        })
        .catch(() => { if (live) setNetworkError('The setup progress could not be refreshed.'); });
    }, 1200);
    return () => { live = false; window.clearInterval(timer); };
  }, [networkStatus?.state]);
  useEffect(() => {
    if (!workspace) return;
    setTargetProfileId(current => workspace.profiles.some(profile => profile.id === current)
      ? current
      : workspace.profiles.find(profile => profile.id === workspaceProfileId)?.id
        ?? workspace.profiles.find(profile => profile.id === workspace.preferences.homeProfileId)?.id
        ?? workspace.profiles.find(profile => profile.source === 'existing')?.id
        ?? workspace.profiles[0]?.id
        ?? '');
  }, [workspace, workspaceProfileId]);
  useEffect(() => {
    if (!targetProfileId) { setServers([]); setServerAddresses([]); return; }
    let live = true;
    setServersBusy(true);
    request('servers:list', { profileId: targetProfileId }).then((result: ServerList) => {
      if (!live) return;
      setServers(result.rows);
      setServerAddresses(current => current.filter(address => result.rows.some(row => row.address.toLowerCase() === address)));
    }).catch(() => { if (live) setServers([]); }).finally(() => { if (live) setServersBusy(false); });
    return () => { live = false; };
  }, [targetProfileId]);

  const skin = skins.find(item => item.id === selected);
  const targetProfile = workspace?.profiles.find(profile => profile.id === targetProfileId);
  const applied = useAppliedSkin(targetProfile);
  const supported = Boolean(targetProfile && supportsLocalSkinRenderer(targetProfile));
  const globalSkinProfiles = workspace?.profiles.filter(supportsLocalSkinRenderer) ?? [];
  // Keep Apply actionable for unsupported profiles when a compatible Raichi
  // profile exists: applyToGame opens the profile picker for that case.
  const canApply = target === 'global'
    ? globalSkinProfiles.length > 0
    : Boolean(targetProfile && (supported || globalSkinProfiles.length > 0));
  const committed=applied.snapshot;
  const alreadyApplied=Boolean(skin&&applied.phase==='ready'&&committed?.enabled&&committed.target===target&&committed.model===skin.model&&committed.skin?.preview===skin.preview&&(target!=='servers'||JSON.stringify([...committed.serverAddresses].sort())===JSON.stringify([...serverAddresses].sort())));
  const rows = skins.filter(item => (filter !== 'favorites' || item.favorite) && item.name.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => { setOfficialError(''); setOfficialMessage(''); }, [selected, officialTarget]);

  async function openOfficialSkinPage(exportFirst: boolean) {
    if (!skin || officialBusy) return;
    setOfficialBusy(true);
    setOfficialError('');
    setOfficialMessage('');
    let saved = false;
    try {
      if (exportFirst) {
        const result = await request('skins:exportPng', { id: skin.id });
        if (!result.saved) { setOfficialMessage('Save canceled. Choose a destination when you are ready.'); return; }
        saved = true;
      }
      await request('skins:openOfficial', { target: officialTarget });
      setOfficialMessage(`${saved ? 'Skin PNG saved. ' : ''}${officialTarget === 'java' ? 'Your Minecraft account page is open. Sign in and upload the PNG to finish applying your skin.' : 'The official guide is open. Import your PNG in Minecraft’s Dressing Room to finish applying your skin.'}`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The official skin tools could not be opened.';
      setOfficialError(`${saved ? 'Your skin PNG was saved. ' : ''}${message}${saved ? ' Use Open official page to try again without exporting another copy.' : ''}`);
    } finally { setOfficialBusy(false); }
  }

  async function shareToBedrock(action:'save'|'import'){
    if(!skin||officialBusy)return;setOfficialBusy(true);setOfficialError('');setOfficialMessage('');
    try{const result=await request('skins:exportBedrock',{id:skin.id,action});setOfficialMessage(!result.saved?'Save canceled.':result.importRequested?'Skin pack sent to Minecraft. Select it in Dressing Room → Classic Skins.':'Bedrock skin pack saved. Open it in Minecraft on Windows or a supported mobile device.');}
    catch(cause){setOfficialError(cause instanceof Error?cause.message:'The Bedrock skin pack could not be shared.');}
    finally{setOfficialBusy(false);}
  }

  async function browseOnline(value=onlineQuery,offset=0) {
    setOnlineError('');setOnlineMessage('');setOnlineCatalogBusy(true);
    try { const result=await request('skins:browseOnline',{query:value.trim(),offset});setOnlineRows(current=>offset?[...current,...result]:result);setOnlineOffset(offset); }
    catch(cause) { setOnlineError(cause instanceof Error?cause.message:'The online skin catalog could not be opened.'); }
    finally { setOnlineCatalogBusy(false); }
  }
  useEffect(()=>{if(sourceTab==='online'&&!onlineRows.length&&!onlineCatalogBusy)void browseOnline('');},[sourceTab]);

  async function addOnlineSkin(item:OnlineSkin) {
    setOnlineError('');setOnlineMessage('');setOnlineAdding(item.id);
    try {const saved=await request('skins:saveOnline',{id:item.id});setSkins(current=>current.some(row=>row.id===saved.id)?current:[saved,...current]);await selectSkin(saved.id);setFilter('all');setQuery('');setOnlineMessage(`${saved.name} was added to your library and selected.`);}
    catch(cause){setOnlineError(cause instanceof Error?cause.message:'This online skin could not be saved.');}
    finally{setOnlineAdding('');}
  }

  async function update(fields: Partial<Pick<Skin, 'model' | 'name' | 'favorite'>>) {
    if (!skin) return;
    const updated = await actions.run(() => request('skins:update', { id: skin.id, ...fields }), 'Skin saved');
    if (updated) setSkins(previous => previous.map(item => item.id === updated.id ? updated : item));
  }

  async function deleteSelectedSkin() {
    if(!skin||deleting)return;
    setDeleting(true);
    try{await request('skins:delete',{id:skin.id});const next=skins.filter(row=>row.id!==skin.id);setSkins(next);setSelected(next[0]?.id);setConfirmDelete(false);actions.toast('Skin removed from your library');}
    catch(cause){actions.toast(cause instanceof Error?cause.message:'Skin could not be removed.');}
    finally{setDeleting(false);}
  }

  async function searchOnline() {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(onlineName)) { actions.toast('Enter a Minecraft name with 3–16 letters, numbers or underscores.'); return; }
    setOnlineError('');
    setOnlineMessage('');
    setOnlineBusy(true);
    try {
      const result = await request('skins:searchOnline', { username: onlineName.trim() });
      setSkins(current => current.some(item => item.id === result.id) ? current : [result, ...current]);
      await selectSkin(result.id);
      setFilter('all');
      setQuery('');
      setOnlineMessage(`${result.name}’s public skin is in your library and selected. Choose an apply target below.`);
    } catch (cause) {
      setOnlineError(cause instanceof Error ? cause.message : 'Online skin lookup failed. Check your connection and try again.');
    } finally {
      setOnlineBusy(false);
    }
  }

  async function applyToGame(skinId: string | null, profileIdOverride?:string) {
    const applyProfile=workspace?.profiles.find(profile=>profile.id===(profileIdOverride??targetProfileId));
    if (!applyProfile) {setApplyError('Create or select a game profile before applying a skin.');return;}
    setApplyError('');
    setApplyMessage('');
    if(target==='servers'&&skinId!==null&&(!serverAddresses.length||serversBusy)){setApplyError(serversBusy?'Wait for the saved server list to finish loading.':'Select at least one saved server, then apply the skin.');return;}
    if(skinId!==null&&target!=='global'&&!supportsLocalSkinRenderer(applyProfile)){
      const compatible=workspace?.profiles.find(supportsLocalSkinRenderer);
      if(compatible){setTargetProfileId(compatible.id);setCompatiblePrompt(true);return;}
      setApplyError('The local skin renderer is not bundled for this profile yet. There is no compatible Raichi profile available to switch to.');return;
    }
    setApplying(true);
    try {
      const result = await request('skins:apply', {
        profileId: applyProfile.id,
        skinId,
        target,
        serverAddresses: target === 'servers' ? serverAddresses : [],
      });
      if(skinId!==null){
        if(target==='global'&&!supportsLocalSkinRenderer(applyProfile)){
          const compatible=globalSkinProfiles[0];
          if(compatible){
            setTargetProfileId(compatible.id);
            actions.select(compatible);
          }
        }
      }
      await applied.refresh();
      await actions.refresh();
      const scope = target === 'global' ? 'all supported Raichi profiles' : target === 'singleplayer' ? `${applyProfile.name} single-player worlds` : target === 'servers' ? `${serverAddresses.length} selected server${serverAddresses.length === 1 ? '' : 's'} in ${applyProfile.name}` : applyProfile.name;
      const updated = result.updatedProfiles ?? 1;
      const skipped = result.skippedProfiles ?? 0;
      const switchedToCompatible=target==='global'&&!supportsLocalSkinRenderer(applyProfile)?globalSkinProfiles[0]:undefined;
      setApplyMessage(result.enabled
        ? `Skin applied for ${scope}. ${updated} profile${updated === 1 ? '' : 's'} updated${skipped ? `; ${skipped} unsupported profile${skipped === 1 ? '' : 's'} skipped` : ''}. ${result.appliedLive?'The running Raichi client should refresh it within about two seconds.':'It is ready for the next game launch.'}${result.skinNetworkMessage?` ${result.skinNetworkMessage}`:''}${switchedToCompatible?` Compatible profile selected: ${switchedToCompatible.name} · Minecraft ${switchedToCompatible.version} Fabric.`:''}`
        : `Local skin override cleared for ${scope}.${result.skinNetworkMessage?` ${result.skinNetworkMessage}`:''}`);
    } catch (cause) {
      setApplyError(cause instanceof Error ? cause.message : 'The skin could not be applied. Close Minecraft and try again.');
    } finally {
      setApplying(false);
    }
  }

  async function startSkinNetworkSetup() {
    setNetworkError('');
    setNetworkStarting(true);
    try {
      await request('setup:deploySkinNetwork', undefined);
      setNetworkStatus(await request('setup:skinNetworkProgress', undefined));
      actions.toast('Setup window opened · finish Cloudflare authorization there');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Free shared-skin setup could not be opened.';
      setNetworkError(message);
      setNetworkStatus({ state: 'error', step: 'Could not start setup', message, updatedAt: Date.now() });
    } finally {
      setNetworkStarting(false);
    }
  }

  async function shareSkin(skinId:string|null) {
    if (!targetProfile || sharing || !skinNetworkOrigin) return;
    setSharing(true);
    setShareResult(undefined);
    try {
      const result = await request('skins:share', {profileId:targetProfile.id,skinId});
      setShareResult({ok:result.skinNetworkStatus==='published'||result.skinNetworkStatus==='removed',message:result.skinNetworkMessage});
    } catch (cause) {
      setShareResult({ok:false,message:cause instanceof Error?cause.message:'The shared skin could not be updated.'});
    } finally { setSharing(false); }
  }

  function toggleServer(address: string) {
    setServerAddresses(current => current.includes(address.toLowerCase())
      ? current.filter(value => value !== address.toLowerCase())
      : [...current, address.toLowerCase()]);
  }

  return <><div className="skin-studio-page">
    <PageHeading
      eyebrow="YOUR CHARACTER"
      title="Skin Studio"
      description="Find a public Minecraft skin, preview it in 3D, and choose exactly where it appears."
      actions={<><Button onClick={()=>setShowLooks(true)}><Layers size={17}/>Saved looks</Button><Button variant="primary" onClick={() => actions.run(async () => {
        const result = await request('skins:import', undefined);
        await reload();
        actions.toast(`${result.imported} skins imported · ${result.skipped} skipped`);
      })}><Upload size={17} />Import skins</Button></>}
    />
    <div className="skin-workspace">
      <section className="skin-library panel">
        <div className="section-heading"><h2>Your library</h2><span className="section-count">{skins.length} {skins.length===1?'skin':'skins'}</span></div>
        <div className="skin-source-tabs" role="tablist" aria-label="Skin source">
          <button role="tab" aria-selected={sourceTab === 'library'} onClick={() => setSourceTab('library')}><Shirt size={15} />My skins</button>
          <button role="tab" aria-selected={sourceTab === 'online'} onClick={() => setSourceTab('online')}><Globe2 size={15} />Online</button>
        </div>
        {sourceTab === 'online' && <>
          <div className="skin-online-search">
            <div className="skin-online-heading"><div><label className="field-label" htmlFor="skin-catalog-query">Browse the skin catalog</label><small>Trending skins and related tag results</small></div><Button variant="quiet" disabled={onlineCatalogBusy} onClick={()=>{setOnlineQuery('');setOnlineRows([]);void browseOnline('');}}><Sparkles size={14}/>Trending</Button></div>
            <div className="skin-online-row"><input id="skin-catalog-query" value={onlineQuery} onChange={event=>setOnlineQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){setOnlineRows([]);void browseOnline(onlineQuery,0);}}} placeholder="Search tags: purple, medieval, hoodie…" maxLength={40}/><Button disabled={onlineCatalogBusy} onClick={()=>{setOnlineRows([]);void browseOnline(onlineQuery,0);}}>{onlineCatalogBusy?'Searching…':'Search'}</Button></div>
            <small>{onlineQuery.trim()?`Related public skins for “${onlineQuery.trim()}”.`:'Popular public Minecraft skins. Choose one to save it to My skins.'} Catalog data by <a href="https://craftdex.net/data" target="_blank" rel="noreferrer">Craftdex</a>.</small>
            <div className="skin-online-player"><span>Or look up a Minecraft player</span><div className="skin-online-row"><input aria-label="Minecraft username" value={onlineName} onChange={event=>setOnlineName(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')void searchOnline();}} placeholder="Minecraft username" maxLength={16}/><Button variant="quiet" disabled={onlineBusy||!/^[A-Za-z0-9_]{3,16}$/.test(onlineName)} onClick={()=>void searchOnline()}>{onlineBusy?'Looking up…':'Find player skin'}</Button></div></div>
            {onlineError&&<p className="skin-action-error" role="alert">{onlineError}</p>}
            {onlineMessage&&<p className="skin-action-success" role="status">{onlineMessage}</p>}
          </div>
          {!onlineRows.length&&onlineCatalogBusy?<Spinner label={onlineQuery?'Searching related skins…':'Loading trending skins…'}/>:onlineRows.length?<><p className="section-count">{onlineRows.length} online skins</p><div className="skin-grid skin-online-grid" aria-label="Online skin results">{onlineRows.map(item=><button key={item.id} className="skin-card skin-online-card" disabled={onlineAdding===item.id} onClick={()=>void addOnlineSkin(item)} title={`Add ${item.name} to My skins`}>
            <div className="skin-head"><div style={{backgroundImage:`url("${item.preview}")`}}/></div><div><strong>{item.name}</strong><small>{item.model==='slim'?'Slim':'Classic'} · {item.wearers.toLocaleString()} players</small></div><span className="skin-add-indicator">{onlineAdding===item.id?'Adding…':'＋ Add'}</span>
          </button>)}</div>{onlineRows.length-onlineOffset===24&&<Button className="skin-load-more" variant="quiet" disabled={onlineCatalogBusy} onClick={()=>void browseOnline(onlineQuery,onlineRows.length)}>{onlineCatalogBusy?'Loading…':'Load more skins'}</Button>}{onlineCatalogBusy&&<Spinner label="Loading more skins…"/>}</>:<Empty icon={<Globe2 size={30}/>} title={onlineQuery?'No related skins found':'No online skins available'} description={onlineQuery?'Try a broader tag such as “purple”, “anime” or “medieval”.':'Check your connection, or search a Minecraft username above.'}/>}
        </>}
        {sourceTab === 'library' && <><div className="segmented">
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All skins</button>
          <button aria-pressed={filter === 'favorites'} onClick={() => setFilter('favorites')}><Star size={13} />Favorites</button>
        </div>
        <SearchField value={query} onChange={setQuery} placeholder="Search saved skins…" />
        {loading ? <Spinner label="Reading your skin library…" /> : error ? <Empty title="Library could not be opened" description={error} /> : rows.length ?
          <div className="skin-grid">{rows.map(item => <button key={item.id} className="skin-card" title={item.name+' · '+item.source} aria-pressed={item.id === selected} onClick={() => void selectSkin(item.id)}>
            <div className="skin-head"><div style={{ backgroundImage: `url("${item.preview}")` }} /></div>
            <div><strong>{item.name}</strong><small>{item.model === 'slim' ? 'Slim model' : 'Classic model'}</small><span className="skin-card-source">{item.source}</span></div>
            {item.favorite && <Star className="skin-favorite" size={13} fill="currentColor" />}
            {item.id === selected && <span className="skin-selected"><Check size={12} /></span>}
          </button>)}</div> :
          <Empty icon={<Shirt size={34} />} title={query ? 'No matches' : 'Start your collection'} description={query ? 'Try another skin name.' : 'Import a PNG or search a public Minecraft username in the Online tab.'} />}</>}
      </section>

      <section className="skin-character panel">
        <header className="skin-character-header"><div className="skin-character-title"><span className="eyebrow">3D CHARACTER PREVIEW</span><h2>{skin?.name ?? defaultPlayer.name}</h2></div>
          <label className="skin-scene-picker"><Orbit size={14}/><span>Scene</span><select aria-label="Preview background" value={previewScene} onChange={event=>setPreviewScene(event.target.value as WorldPreset)}>{worldPresets.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          {skin && <div className="skin-character-actions"><button className={skin.favorite ? "icon-button favorite" : "icon-button"} aria-label="Favorite skin" title="Favorite skin" onClick={() => update({ favorite: !skin.favorite })}><Star size={18} fill={skin.favorite ? "currentColor" : "none"} /></button><button className="icon-button" aria-label="Rename skin" title="Rename skin" onClick={() => { setName(skin.name); setRename(true); }}><Pencil size={17} /></button><button className="icon-button" aria-label="Remove skin from library" title="Remove from library" onClick={() => setConfirmDelete(true)}><Trash2 size={17}/></button></div>}
        </header>
        <div className="skin-preview-column"><div className="skin-preview-world"><WorldScene scene={previewScene} className="skin-world-scene" label="Minecraft title panorama behind the skin preview" reducedMotion={Boolean(workspace?.preferences.reducedMotion||workspace?.preferences.animations===false)}/><PlayerPreview skin={skin} animation={animation} rotating={rotating} layers={layers} onResetRef={value => { reset.current = value; }} /></div>
        <div className="preview-toolbar">
          <Button variant="quiet" aria-label="Reset player camera" onClick={() => reset.current()}><RotateCcw size={17} /></Button>
          <select aria-label="Player pose" value={animation} onChange={event => setAnimation(event.target.value as PlayerPose)}>
            <option value="idle">Idle</option><option value="walk">Walking</option><option value="sprint">Sprinting</option><option value="none">Still</option>
          </select>
          <button className={`icon-button ${rotating ? 'favorite' : ''}`} aria-label={rotating ? 'Stop rotation' : 'Auto rotate'} onClick={() => setRotating(value => !value)}>{rotating ? <Pause size={17} /> : <Play size={17} />}</button>
          <button className={`icon-button ${layers ? 'favorite' : ''}`} aria-label="Outer skin layers" onClick={() => setLayers(value => !value)}><Layers size={18} /></button>
        </div>
        {skin && <div className="skin-model-picker"><span>Player model</span><div className="segmented">
          <button aria-pressed={skin.model === 'classic'} onClick={() => update({ model: 'classic' })}>Classic</button>
          <button aria-pressed={skin.model === 'slim'} onClick={() => update({ model: 'slim' })}>Slim</button>
        </div></div>}
        </div>

        {skin && <div className="skin-apply">
          <div className="skin-source-tabs skin-apply-tabs" role="tablist" aria-label="Skin actions">
            <button role="tab" aria-selected={applyTab==='apply'} onClick={()=>setApplyTab('apply')}><Gamepad2 size={15}/>Apply</button>
            <button role="tab" aria-selected={applyTab==='sync'} onClick={()=>setApplyTab('sync')}><Globe2 size={15}/>Player sync</button>
          </div>
          {applyTab==='apply'&&<div className="skin-apply-content" role="tabpanel" aria-label="Apply skin"><div className="skin-apply-body">
          <div className="skin-apply-heading"><div><strong><Gamepad2 size={16} /> Apply skin</strong><p>Choose exactly where this skin should appear.</p></div></div>
          <label className="field-label">Game profile
            <select value={targetProfile?.id ?? ''} onChange={event => setTargetProfileId(event.target.value)}>
              {workspace?.profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name} · {profile.version} · {profile.loader}</option>)}
            </select>
          </label>
          <div className="skin-target-grid" role="group" aria-label="Apply skin target">
            {([['global', 'Apply globally'], ['profile', 'This profile'], ['singleplayer', 'Single-player'], ['servers', 'Selected servers']] as const).map(([value, label]) => <button key={value} aria-pressed={target === value} onClick={() => {setTarget(value);setApplyError('');setApplyMessage('');}}>{label}</button>)}
          </div>
          {target === 'global' && <p className="muted small">Applies to compatible Raichi profiles. Open Player sync to share your look with other Raichi players.</p>}
          {target === 'global' && targetProfile && !supportsLocalSkinRenderer(targetProfile) && <p className="skin-action-error" role="status">This skin will render in supported Raichi Client profiles. {globalSkinProfiles.length?'Applying it globally also selects a compatible profile for your next launch.':'Create a compatible profile to see the applied skin in-game.'}</p>}
          {target === 'servers' && <div className="skin-server-picker"><strong>Choose saved servers</strong>{serversBusy ? <Spinner label="Loading saved servers…" /> : servers.length ? servers.map((server: SavedServer) => <label key={`${server.address}-${server.index}`}><input type="checkbox" checked={serverAddresses.includes(server.address.toLowerCase())} onChange={() => toggleServer(server.address)} /><span>{server.name}<small>{server.address}</small></span></label>) : <p className="muted small">This profile has no saved servers yet. Add servers in the Servers tab first.</p>}</div>}
          {targetProfile && target!=='global' && !supported
            ? <p className="muted small">This profile does not include the local skin renderer yet. Choose a compatible profile to apply this skin.</p>
            : target==='global' && !canApply
              ? <p className="muted small">Create a compatible Raichi profile to apply a local skin.</p>
              : <p className="muted small"><ShieldCheck size={14} /> Server-signed skins keep priority.</p>}
          {applyError && <p className="skin-action-error" role="alert">{applyError}</p>}
          {applyMessage && <p className="skin-action-success" role="status">{applyMessage}</p>}
          </div><footer className="skin-apply-actions skin-apply-footer"><Button variant="quiet" disabled={!targetProfile || applying} onClick={() => void applyToGame(null)}><Trash2 size={15} />Clear override</Button><Button className="skin-bottom-apply" variant="primary" disabled={!targetProfile || applying || alreadyApplied || !canApply} onClick={() => void applyToGame(skin.id)}>{alreadyApplied?<Check size={17}/>:<Sparkles size={17} />}{applying?'Applying…':alreadyApplied?'Applied':target!=='global'&&!supported&&canApply?'Choose compatible profile':'Apply skin'}</Button></footer>
          </div>}
          {applyTab==='sync'&&<div className="skin-sync-card" role="tabpanel" aria-label="Player sync">
            <div className="skin-sync-methods segmented" role="group" aria-label="Skin sharing method">
              <button aria-pressed={syncMethod==='official'} onClick={()=>setSyncMethod('official')}>Minecraft account</button>
              <button aria-pressed={syncMethod==='raichi'} onClick={()=>setSyncMethod('raichi')}>Raichi network</button>
            </div>
            {syncMethod==='official'&&<section className="skin-official-handoff" aria-label="Official Minecraft skin tools">
              <div className="skin-official-body">
              <div className="skin-sync-heading"><div><strong>Your Minecraft skin</strong><p>Save this skin, then apply it with Minecraft’s official tools.</p></div></div>
              <div className="skin-official-editions" role="group" aria-label="Official skin edition">
                <button aria-pressed={officialTarget==='java'} disabled={officialBusy} onClick={()=>setOfficialTarget('java')}>Java Edition</button>
                <button aria-pressed={officialTarget==='bedrock'} disabled={officialBusy} onClick={()=>setOfficialTarget('bedrock')}>Bedrock Edition</button>
              </div>
              <ol className="skin-official-steps">
                <li><strong>Save your skin</strong><span>Export the selected skin as a Minecraft-ready PNG.</span></li>
                {officialTarget==='java'
                  ? <li><strong>Apply on your account</strong><span>Sign in on the official page, select the {skin.model==='slim'?'Slim':'Classic'} model, and upload the saved PNG.</span></li>
                  : <li><strong>Import in Dressing Room</strong><span>In Minecraft, open Edit Character → Classic Skins → Owned → Import. Choose your saved PNG.</span></li>}
              </ol>
              <p className="skin-official-note">{officialTarget==='java'?'Your official account skin can be shown by compatible online servers. You finish the change on Minecraft’s website.':'Custom imported skins may need importing on each device. Visibility depends on the platform and server’s skin support.'}</p>
              {officialError&&<p className="skin-action-error" role="alert">{officialError}</p>}
              {officialMessage&&<p className="skin-action-success" role="status">{officialMessage}</p>}
              </div>
              <div className="skin-official-actions">{officialTarget==='bedrock'?<><Button variant="primary" disabled={officialBusy} onClick={()=>void shareToBedrock('import')}><Gamepad2 size={15}/>{officialBusy?'Preparing…':'Import into Minecraft'}</Button><Button variant="quiet" disabled={officialBusy} onClick={()=>void shareToBedrock('save')}><Download size={14}/>Save Bedrock pack</Button></>:<><Button variant="primary" disabled={officialBusy} onClick={()=>void openOfficialSkinPage(true)}><Download size={15}/>{officialBusy?'Opening…':'Save PNG & open account'}</Button><Button variant="quiet" disabled={officialBusy} onClick={()=>void openOfficialSkinPage(false)}><ExternalLink size={14}/>Open official page</Button></>}</div>
            </section>}
            {syncMethod==='raichi'&&<>
            <div className="skin-sync-heading"><div><strong>Raichi player sync</strong><p>Publish a skin for your local Java player name.</p></div><span className={`skin-sync-state ${skinNetworkOrigin ? 'configured' : 'not-configured'}`}>{skinNetworkOrigin ? 'ADDRESS SAVED' : 'SETUP NEEDED'}</span></div>
            <p className="muted small">Players using the same shared address can see published skins through a compatible Raichi client or Java skin resolver. Minecraft account skins use the official upload above. Java and Bedrock cross-play depends on the server’s skin support.</p>
            {skinNetworkOrigin && <div className="skin-network-endpoint"><span>Shared address</span><code>{skinNetworkOrigin}</code></div>}
            {skinNetworkOrigin && <>
              <label className="field-label">Share as
                <select value={targetProfileId} disabled={sharing} onChange={event=>setTargetProfileId(event.target.value)}>
                  {workspace?.profiles.map(profile=><option key={profile.id} value={profile.id}>{profile.launch?.playerName||'Local name required'} · {profile.name}</option>)}
                </select>
              </label>
              <div className="skin-official-actions">
                <Button variant="primary" disabled={!targetProfile||sharing} onClick={()=>void shareSkin(skin.id)}><CloudUpload size={15}/>{sharing?'Updating…':'Publish selected skin'}</Button>
                <Button variant="quiet" disabled={!targetProfile||sharing} onClick={()=>void shareSkin(null)}><Trash2 size={15}/>Remove shared skin</Button>
              </div>
              {shareResult && <p className={shareResult.ok?'skin-action-success':'skin-action-error'} role={shareResult.ok?'status':'alert'}>{shareResult.message}</p>}
              <details className="muted small"><summary>Players on other Java launchers</summary><p>Add the Raichi ExtraList file to a compatible CustomSkinLoader setup.</p><code>{skinNetworkOrigin}/extra-list.json</code></details>
            </>}
            {networkStatus?.state === 'running' && <div className="skin-network-progress" role="status"><span className="spin-dot"/><div><strong>{networkStatus.step}</strong><small>{networkStatus.message}</small></div></div>}
            {networkStatus?.state === 'complete' && <p className="skin-action-success" role="status">{networkStatus.message}{networkStatus.origin ? ` ${networkStatus.origin}` : ''}</p>}
            {networkError && <div className="skin-action-error skin-network-error" role="alert"><strong>{networkError}</strong>{/cloudflare sign-in|not authenticated|wrangler login/i.test(networkError) && <small>Cloudflare dashboard sign-in alone does not authorize this PC. Click retry, then approve the Raichi setup in the visible PowerShell/browser window.</small>}{/workers\.dev subdomain/i.test(networkError)&&<small>One-time owner step: in Cloudflare Dashboard open Workers &amp; Pages and register the free workers.dev subdomain for this account, then retry. Players will not need Cloudflare accounts.</small>}</div>}
            {!skinNetworkOrigin && <Button className="skin-network-setup-action" variant="primary" disabled={networkStarting || networkStatus?.state === 'running'} onClick={() => void startSkinNetworkSetup()}><CloudUpload size={15}/>{networkStarting || networkStatus?.state === 'running' ? 'Setting up…' : networkStatus?.state === 'error' ? 'Retry shared-skin setup' : 'Set up free shared network'}</Button>}
            </>}
          </div>}
        </div>}
        {!skin && <div className="inline-info">{defaultPlayer.name} · original placeholder. Import or search for a skin to change your look.</div>}
      </section>
    </div></div>
    {compatiblePrompt&&workspace&&<Dialog title="Choose a compatible profile" onClose={()=>setCompatiblePrompt(false)} footer={<Button onClick={()=>setCompatiblePrompt(false)}>Cancel</Button>}>
      <p className="muted">Choose a profile with Raichi’s local skin renderer. Use Player sync to publish a skin to the shared network.</p>
      {workspace.profiles.filter(supportsLocalSkinRenderer).map(profile=><div className="skin-compatible-choice" key={profile.id}><div><strong>{profile.name}</strong><small>Minecraft {profile.version} · {profile.loader}</small></div><Button variant="primary" disabled={applying} onClick={async()=>{setCompatiblePrompt(false);setTargetProfileId(profile.id);await applyToGame(skin?.id??null,profile.id);}}>Apply here</Button></div>)}
    </Dialog>}
    {showLooks&&<LooksDialog skin={skin} profiles={workspace?.profiles??[]} selectedProfileId={targetProfile?.id??workspaceProfileId??''} onClose={()=>setShowLooks(false)}/>}
    {rename && skin && <Dialog title="Rename skin" onClose={() => setRename(false)} footer={<>
      <Button onClick={() => setRename(false)}>Cancel</Button>
      <Button variant="primary" disabled={!name.trim()} onClick={async () => { await update({ name }); setRename(false); }}>Save name</Button>
    </>}>
      <label className="field-label">Name<input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={100} /></label>
    </Dialog>}
    {confirmDelete&&skin&&<Dialog title="Remove this skin?" onClose={()=>{if(!deleting)setConfirmDelete(false);}} footer={<><Button disabled={deleting} onClick={()=>setConfirmDelete(false)}>Keep skin</Button><Button variant="danger" disabled={deleting} onClick={()=>void deleteSelectedSkin()}><Trash2 size={15}/>{deleting?'Removing…':'Remove from library'}</Button></>}><p>Remove <strong>{skin.name}</strong> from My skins?</p><p className="muted small">This removes the saved library entry only. A skin already applied to a Minecraft profile remains in that profile.</p></Dialog>}
  </>;
}
