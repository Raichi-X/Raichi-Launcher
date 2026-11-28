import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Cloud, CloudUpload, KeyRound, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import type { OnlineSetup as Setup, SkinNetworkDeploymentStatus } from '../shared/contracts';
import { actions, request } from '../state/workspace';
import { Button, Spinner } from '../components/ui';

export function OnlineSetup() {
  const [setup, setSetup] = useState<Setup>();
  const [id, setId] = useState('');
  const [skinOrigin, setSkinOrigin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingSkin, setSavingSkin] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [deploymentStarted, setDeploymentStarted] = useState(false);
  const [deploymentStatus, setDeploymentStatus] = useState<SkinNetworkDeploymentStatus>();
  const load = async () => {
    try { const [value,status] = await Promise.all([request('setup:get', undefined),request('setup:skinNetworkProgress',undefined)]); setSetup(value); setId(value.microsoftClientId); setSkinOrigin(value.skinNetworkOrigin); setDeploymentStatus(status); setDeploymentStarted(status.state==='running'); setDeploying(false); setError(''); }
    catch (error) { setError(error instanceof Error ? error.message : 'Setup could not be read.'); }
  };
  useEffect(() => { let live = true; Promise.all([request('setup:get', undefined),request('setup:skinNetworkProgress',undefined)]).then(([value,status]) => { if (live) { setSetup(value); setId(value.microsoftClientId); setSkinOrigin(value.skinNetworkOrigin); setDeploymentStatus(status); if(status.state==='running')setDeploymentStarted(true); } }).catch(error => { if (live) setError(error instanceof Error ? error.message : 'Setup could not be read.'); }); return () => { live = false; }; }, []);
  useEffect(() => {
    if (!deploymentStarted) return;
    let live = true;
    let timer = 0;
    const poll = async () => {
      try {
        const status = await request('setup:skinNetworkProgress', undefined);
        if (!live) return;
        setDeploymentStatus(status);
        if (status.state === 'complete' || status.state === 'error') {
          window.clearInterval(timer);
          setDeploymentStarted(false);
          setDeploying(false);
          if (status.state === 'complete') {
            const latest = await request('setup:get', undefined);
            if (live) { setSetup(latest); setSkinOrigin(latest.skinNetworkOrigin); actions.toast('Raichi skin network is ready'); }
          }
        }
      } catch (error) {
        if (!live) return;
        const message = error instanceof Error ? error.message : 'Could not read skin-network setup progress.';
        setDeploymentStatus({state:'error',step:'Progress unavailable',message,updatedAt:Date.now()});
        setDeploymentStarted(false);
        setDeploying(false);
        setError(message);
        window.clearInterval(timer);
      }
    };
    timer = window.setInterval(() => void poll(), 1200);
    void poll();
    return () => { live = false; window.clearInterval(timer); };
  }, [deploymentStarted]);
  const help = (guide: 'registration' | 'registrationHelp' | 'publicClientHelp') => actions.run(() => request('setup:openHelp', guide));
  const save = async () => {
    setSaving(true); setError('');
    try { const value = await request('setup:clientId', { clientId: id }); setSetup(value); setId(value.microsoftClientId); actions.toast(value.microsoftClientId ? 'Public application ID saved' : 'Local application ID cleared'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Setup could not be saved.'); }
    finally { setSaving(false); }
  };
  const saveSkinOrigin = async () => {
    setSavingSkin(true); setError('');
    try { const value = await request('setup:skinNetworkOrigin', { origin: skinOrigin }); setSetup(value); setSkinOrigin(value.skinNetworkOrigin); actions.toast(value.skinNetworkOrigin ? 'Skin network address saved' : 'Skin network address cleared'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Skin network address could not be saved.'); }
    finally { setSavingSkin(false); }
  };
  const deploySkinNetwork = async () => {
    setDeploying(true); setError('');
    try { setDeploymentStatus({state:'running',step:'Starting setup',message:'Opening the visible setup window…',updatedAt:Date.now()}); await request('setup:deploySkinNetwork', undefined); setDeploymentStarted(true); actions.toast('Skin network setup started'); }
    catch (error) { const message=error instanceof Error ? error.message : 'Free skin-network setup could not be opened.'; setError(message); setDeploymentStarted(false); setDeploymentStatus({state:'error',step:'Could not start setup',message,updatedAt:Date.now()}); }
    finally { setDeploying(false); }
  };
  if (!setup) return error ? <div className="panel"><p role="alert">{error}</p><Button onClick={load}>Retry</Button></div> : <Spinner label="Reading online setup…"/>;
  return <div className="online-setup">
    <section className="panel setup-card">
      <header><span className="setup-symbol"><KeyRound size={22}/></span><div><h3>Microsoft sign-in</h3><p>Connect Raichi’s own application registration.</p></div><span className="status">{setup.signIn === 'id-configured' ? 'ID configured' : 'Needs setup'}</span></header>
      <ol className="setup-steps">
        <li><span>1</span><div><strong>Register Raichi Launcher</strong><p>Open Microsoft’s app registrations and create a registration that supports personal Microsoft accounts.</p><Button variant="quiet" onClick={() => help('registration')}>Open Microsoft setup <ArrowUpRight size={15}/></Button></div></li>
        <li><span>2</span><div><strong>Enable public client sign-in</strong><p>For device-code sign-in, enable public client flows in Authentication. Copy the Application (client) ID from Overview.</p><Button variant="quiet" onClick={() => help('publicClientHelp')}>Microsoft’s desktop guide <ArrowUpRight size={15}/></Button></div></li>
        <li><span>{setup.microsoftClientId ? <Check size={14}/> : '3'}</span><div><strong>Save the public application ID</strong><p>Use the public ID only. Passwords, verification codes and client secrets do not belong here.</p></div></li>
      </ol>
      <form onSubmit={event => { event.preventDefault(); if (!saving) void save(); }} className="setup-id-form">
        <label className="field-label">Application (client) ID<input aria-label="Application (client) ID" value={id} onChange={event => setId(event.target.value)} placeholder="Paste the public ID from Overview" spellCheck={false} maxLength={80} disabled={!setup.editable || saving}/></label>
        <Button type="submit" variant="primary" disabled={!setup.editable || saving || id.trim().toLowerCase() === setup.microsoftClientId}><Save size={16}/>{saving ? 'Saving…' : 'Save ID'}</Button>
      </form>
      {error && <p className="setup-error" role="alert">{error}</p>}
      {setup.warnings.map(warning => <p key={warning} className="setup-error" role="alert">{warning}</p>)}
      <div className="inline-info"><ShieldCheck size={17}/><span>{setup.editable ? 'This preview saves the public ID locally. A release build bundles it for every player.' : 'This build’s public ID comes from its release configuration.'} Live Microsoft/Minecraft sign-in is still being connected and has not been verified.</span></div>
    </section>
    <section className="panel setup-card">
      <header><span className="setup-symbol"><Cloud size={22}/></span><div><h3>Raichi services</h3><p>Accounts, social features, store and skin network.</p></div><span className="status">{setup.services === 'origin-configured' ? 'Origin configured' : 'Not configured'}</span></header>
      <p>{setup.serviceOrigin || 'No Raichi service is configured in this build.'}</p>
      <p className="muted">These features need a deployed Raichi service. Its address is included in the release configuration; it cannot be changed by ordinary launcher preferences.</p>
      <p className="muted">An application ID or web address alone does not create a working account system, store or social service.</p>
    </section>
    <section className="panel setup-card">
      <header><span className="setup-symbol"><ShieldCheck size={22}/></span><div><h3>Cross-player skin visibility</h3><p>Share skins automatically between Raichi clients.</p></div><span className="status">{setup.skinNetworkOrigin ? 'Address configured' : 'Network needed'}</span></header>
      <p className="muted">The launcher owner deploys one free Cloudflare Worker and the packaged Raichi build carries its public address; players then only apply a skin in Raichi. The worker setup is currently waiting for this Cloudflare account’s free workers.dev subdomain registration. Players do not need Cloudflare accounts.</p>
      <p className="muted">The bundled Raichi skin receiver currently supports Minecraft 1.21.11 Fabric only. Players on that Raichi build and the same shared address can see each other’s Raichi skins on servers that allow those player names. Vanilla, Bedrock, other loaders and unmodified third-party clients do not receive Raichi-only offline skins. A server or compatible client must provide its own skin support for those players. Server-signed skins take priority. Offline names are public and are not verified identities, so only publish a skin you are comfortable sharing.</p>
      <label className="field-label">Skin network HTTPS address<input aria-label="Skin network HTTPS address" value={skinOrigin} onChange={event => setSkinOrigin(event.target.value)} placeholder="https://your-worker.workers.dev" spellCheck={false} maxLength={250} disabled={!setup.skinNetworkEditable || savingSkin}/></label>
      <div className="launch-action-row">
        <Button variant="primary" disabled={!setup.skinNetworkEditable || savingSkin || skinOrigin.trim() === setup.skinNetworkOrigin} onClick={() => void saveSkinOrigin()}><Save size={15}/>{savingSkin ? 'Saving…' : 'Save address'}</Button>
        <Button variant="quiet" disabled={deploying || deploymentStatus?.state==='running'} onClick={() => void deploySkinNetwork()}><CloudUpload size={16}/>{deploying || deploymentStatus?.state==='running' ? 'Setting up…' : 'Set up free network'}</Button>
        <Button variant="quiet" onClick={() => void load()}><RefreshCw size={15}/>Refresh status</Button>
      </div>
      {deploymentStatus && deploymentStatus.state!=='idle' && <div className={deploymentStatus.state==='error'?'setup-error':'inline-info'} role={deploymentStatus.state==='error'?'alert':'status'} aria-live="polite"><CloudUpload size={17}/><span><strong>{deploymentStatus.step}:</strong> {deploymentStatus.message}{deploymentStatus.origin && <> Address: <code>{deploymentStatus.origin}</code></>}{deploymentStatus.state==='error'&&/workers\.dev subdomain/i.test(deploymentStatus.message)&&<small className="setup-next-step">In the Cloudflare dashboard, go back from the selected Worker to the account-level Workers &amp; Pages Overview. Click Change beside Your subdomain, choose an available workers.dev name and save it. Then return here and click Set up free network again. You do not need to create a custom domain or choose Upgrade; players do not need Cloudflare accounts.</small>}</span></div>}
      {deploymentStarted && <div className="inline-info"><ShieldCheck size={17}/><span>Finish any Cloudflare sign-in in the browser window. This page updates as setup runs; the PowerShell window stays open with its detailed log.</span></div>}
      {setup.skinNetworkOrigin && <p className="muted">This address is saved for this installation. The next packaged release will include it by default, so players will not need to open Online setup. Compatible CustomSkinLoader clients can also add <code>{setup.skinNetworkOrigin}/extra-list.json</code>.</p>}
      <p className="muted">The one-time setup uses Cloudflare’s free Worker and D1 tiers. It opens a visible PowerShell window and a Cloudflare sign-in page; it does not select a paid service or request a payment method. Stop if the provider asks you to upgrade.</p>
      {error && <p className="setup-error" role="alert">{error}</p>}
    </section>
  </div>;
}
