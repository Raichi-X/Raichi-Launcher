import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Cloud, Gamepad2, GripVertical, ImageUp, Plus, Shield, Trash2, UserRound } from 'lucide-react';
import { Button, Dialog, Empty, PageHeading, SearchField, Spinner } from '../components/ui';
import type { OnlineSetup, Profile } from '../shared/contracts';
import { actions, request, useWorkspace } from '../state/workspace';
import { CreateProfile, OfflineIdentityDialog } from './Profiles';

function orderProfiles(rows: Profile[]) {
  return [...rows].sort((a, b) => {
    const aPriority = a.priority ?? Number.MAX_SAFE_INTEGER;
    const bPriority = b.priority ?? Number.MAX_SAFE_INTEGER;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return String(b.lastPlayed ?? '').localeCompare(String(a.lastPlayed ?? ''));
  });
}

export function Accounts() {
  const { workspace, loading } = useWorkspace();
  const [setup, setSetup] = useState<OnlineSetup>();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Profile>();
  const [removing, setRemoving] = useState<Profile>();
  const [creating, setCreating] = useState(false);
  const [draggedId, setDraggedId] = useState('');
  const [avatarError, setAvatarError] = useState('');

  useEffect(() => {
    let alive = true;
    request('setup:get', undefined).then(value => { if (alive) setSetup(value); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const ordered = useMemo(() => orderProfiles(workspace?.profiles ?? []), [workspace?.profiles]);
  const identities = useMemo(() => {
    const grouped = new Map<string,Profile[]>();
    for (const profile of ordered) {
      const name=(profile.launch?.playerName??'').trim();
      const key=name?name.toLocaleLowerCase():`missing:${profile.id}`;
      grouped.set(key,[...(grouped.get(key)??[]),profile]);
    }
    return [...grouped.entries()].map(([key,rows])=>({key,name:rows[0].launch?.playerName?.trim()||'Name needed',profiles:rows}));
  },[ordered]);
  const visibleIdentities = useMemo(() => identities.filter(identity => `${identity.name} ${identity.profiles.map(profile=>`${profile.name} ${profile.version} ${profile.loader}`).join(' ')}`.toLowerCase().includes(query.toLowerCase())), [identities, query]);
  const profiles = visibleIdentities.map(identity=>identity.profiles[0]);
  const signInConfigured = setup?.signIn === 'id-configured';

  async function saveOrder(next: Profile[]) {
    try {
      await request('profiles:reorder', { ids: next.map(profile => profile.id) });
      await actions.refresh();
    } catch (cause) {
      actions.toast(cause instanceof Error ? cause.message : 'Profile order could not be saved.');
    }
  }

  function moveProfile(id: string, offset: number) {
    const next = [...identities];
    const from = next.findIndex(identity => identity.key === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= next.length) return;
    const [identity] = next.splice(from, 1);
    next.splice(to, 0, identity);
    void saveOrder(next.flatMap(identity=>identity.profiles));
  }

  async function saveAvatar(profile: Profile, file?: File) {
    if (!file) return;
    setAvatarError('');
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      setAvatarError('Choose an image file smaller than 12 MB.');
      return;
    }
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = 224;
      canvas.height = 224;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The profile picture could not be prepared.');
      const scale = Math.max(224 / image.width, 224 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      context.drawImage(image, (224 - width) / 2, (224 - height) / 2, width, height);
      image.close();
      let dataUrl = canvas.toDataURL('image/webp', 0.82);
      if (dataUrl.length > 280_000) dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const identity=identities.find(row=>row.profiles.some(item=>item.id===profile.id));
      await Promise.all((identity?.profiles??[profile]).map(item=>request('profiles:avatar', { id: item.id, dataUrl })));
      await actions.refresh();
      actions.toast('Profile picture updated');
    } catch (cause) {
      setAvatarError(cause instanceof Error ? cause.message : 'Profile picture could not be saved.');
    }
  }

  async function removeProfile() {
    if (!removing) return;
    try {
      await request('profiles:remove', { id: removing.id });
      await actions.refresh();
      setRemoving(undefined);
      actions.toast('Profile removed from Raichi. Its Minecraft files and worlds were kept.');
    } catch (cause) {
      actions.toast(cause instanceof Error ? cause.message : 'Profile could not be removed.');
    }
  }

  function dropProfile(targetId: string) {
    if (!draggedId || draggedId === targetId || query.trim()) return;
    const next = [...identities];
    const from = next.findIndex(identity => identity.key === draggedId);
    const to = next.findIndex(identity => identity.key === targetId);
    if (from < 0 || to < 0) return;
    const [identity] = next.splice(from, 1);
    next.splice(to, 0, identity);
    setDraggedId('');
    void saveOrder(next.flatMap(identity=>identity.profiles));
  }

  return <>
    <PageHeading eyebrow="PLAYER IDENTITIES" title="Accounts" description="Choose the active player, set profile priority, and personalize each offline identity." actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={17} />Add offline profile</Button>} />
    <section className="account-overview-grid">
      <article className="account-overview-card panel"><div className="account-overview-icon online"><Cloud size={20} /></div><div><span className="eyebrow">MICROSOFT · ONLINE</span><h2>{signInConfigured ? 'Sign-in is configured' : 'No online account connected'}</h2><p>{signInConfigured ? 'The Microsoft app ID is configured, but this preview does not currently expose a completed account sign-in flow.' : 'Microsoft account sign-in is not connected in this preview. Your existing Minecraft ownership and accounts are not changed.'}</p></div><span className={`account-state ${signInConfigured ? 'configured' : ''}`}><span />{signInConfigured ? 'Setup ready' : 'Not connected'}</span></article>
      <article className="account-overview-card panel"><div className="account-overview-icon local"><UserRound size={20} /></div><div><span className="eyebrow">LOCAL · OFFLINE ACCOUNTS</span><h2>{identities.length} player identity{identities.length === 1 ? '' : 'ies'}</h2><p>One account is shown per offline username. Its version and loader profiles remain grouped under that identity.</p></div><span className="account-state local-state"><Check size={13} />Available</span></article>
    </section>
    <section className="account-list-section">
      <header className="section-heading"><div><h2>Offline accounts</h2><p>Same-name versions appear as one identity. Reorder identities here; their underlying profiles and files stay intact.</p></div><span className="section-count">{profiles.length} shown</span></header>
      <div className="toolbar"><SearchField value={query} onChange={setQuery} placeholder="Search names, versions or loaders…" /></div>
      {avatarError && <div className="skin-action-error" role="status">{avatarError}</div>}
      {loading ? <Spinner label="Loading profiles…" /> : profiles.length ? <div className="account-profile-list" aria-label="Offline profiles, ordered by priority">
        {profiles.map((profile, index) => {const identity=visibleIdentities[index],versions=identity.profiles;return <article className={`account-profile-card panel ${index === 0 && !query ? 'account-profile-primary' : ''} ${draggedId === identity.key ? 'account-profile-dragging' : ''}`} key={identity.key} draggable={!query} onDragStart={event => { if (!query) { setDraggedId(identity.key); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', identity.key); } }} onDragOver={event => { if (!query) event.preventDefault(); }} onDrop={event => { event.preventDefault(); dropProfile(event.dataTransfer.getData('text/plain') || identity.key); }} onDragEnd={() => setDraggedId('')}>
          <button className="account-profile-grip icon-button" aria-label={`Move ${profile.name}; drag to reorder`} title={query ? 'Clear search to reorder profiles' : 'Drag to set profile priority'} disabled={Boolean(query)}><GripVertical size={18} /></button>
          <label className="account-profile-avatar account-avatar-upload" title="Choose profile picture"><input type="file" accept="image/*" aria-label={`Choose picture for ${profile.name}`} onChange={event => { void saveAvatar(profile, event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /><span className="account-profile-avatar-picture">{profile.avatarData ? <img src={profile.avatarData} alt="" /> : <UserRound size={20} />}</span><span className="account-avatar-edit"><ImageUp size={12} /></span></label>
          <div className="account-profile-copy"><strong>{identity.name}</strong><span>{versions.length} profile{versions.length===1?'':'s'} · {versions.map(row=>row.name).join(', ')}</span></div>
          <div className="account-profile-version"><Gamepad2 size={15} /><span>{versions.map(row=>`${row.version} ${row.loader}`).join(' · ')}</span></div>
          <div className="account-profile-actions"><div className="account-priority-actions"><button className="icon-button" aria-label={`Move ${identity.name} up`} title="Move identity up" disabled={Boolean(query) || index === 0} onClick={() => moveProfile(identity.key, -1)}><ArrowUp size={15} /></button><button className="icon-button" aria-label={`Move ${identity.name} down`} title="Move identity down" disabled={Boolean(query) || index === profiles.length - 1} onClick={() => moveProfile(identity.key, 1)}><ArrowDown size={15} /></button></div><Button variant="quiet" onClick={() => setEditing(profile)}>Edit identity</Button><Button variant={versions.some(row=>row.id === workspace?.preferences.homeProfileId) ? 'primary' : 'secondary'} onClick={() => actions.select(versions.find(row=>row.id===workspace?.preferences.homeProfileId)??profile)}>{versions.some(row=>row.id === workspace?.preferences.homeProfileId) ? 'Active' : 'Set active'}</Button><button className="icon-button account-remove-button" aria-label={`Remove profile ${profile.name} from Raichi`} title="Remove this version profile" disabled={workspace?.profiles.length === 1} onClick={() => setRemoving(profile)}><Trash2 size={16} /></button></div>
        </article>})}
      </div> : <Empty icon={<UserRound size={35} />} title={query ? 'No matching profiles' : 'No offline profiles yet'} description={query ? 'Try another player name or version.' : 'Create a local profile to set up an offline player name.'} action={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} />Add offline profile</Button>} />}
    </section>
    <div className="inline-info accounts-note"><Shield size={17} /><span>Offline names are local identities for supported offline play. They do not sign in to Microsoft or change a Microsoft account name.</span></div>
    {creating && <CreateProfile onClose={() => setCreating(false)} onCreated={() => setCreating(false)} />}
    {editing && <OfflineIdentityDialog profile={editing} relatedProfiles={identities.find(identity=>identity.profiles.some(row=>row.id===editing.id))?.profiles} onClose={() => setEditing(undefined)} />}
    {removing && <Dialog title="Remove this profile?" onClose={() => setRemoving(undefined)} footer={<><Button onClick={() => setRemoving(undefined)}>Keep profile</Button><Button variant="primary" onClick={() => void removeProfile()}><Trash2 size={15} />Remove from Raichi</Button></>}><p className="muted">“{removing.name}” will be removed from the launcher profile list. Its Minecraft folder, worlds, mods, resource packs and settings will stay on your PC.</p></Dialog>}
  </>;
}
