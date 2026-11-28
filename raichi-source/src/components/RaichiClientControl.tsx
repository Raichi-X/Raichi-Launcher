import { useState } from 'react';
import { Gamepad2, Sparkles } from 'lucide-react';
import { Button, Toggle } from './ui';
import { actions, request, useWorkspace } from '../state/workspace';
import type { Profile } from '../shared/contracts';
import { clientBuildFor, clientBuildMessage } from '../shared/client-builds';

/** A visible, version-aware switch for the exact native client bundled in this launcher. */
export function RaichiClientControl({profile,onSetup}:{profile?:Profile;onSetup?:()=>void}){
  const {workspace}=useWorkspace();
  const current=profile?workspace?.profiles.find(row=>row.id===profile.id)??profile:undefined;
  const build=current?clientBuildFor(current):undefined;
  const [busy,setBusy]=useState(false);

  async function setEnabled(enabled:boolean){
    if(!current||!build||busy)return;
    setBusy(true);
    try{
      await actions.run(async()=>{
        await request('launch:client',{profileId:current.id,enabled});
        await actions.refresh();
      },enabled?'Raichi Client enabled for this profile.':'Raichi Client disabled for this profile.');
    }finally{setBusy(false);}
  }

  return <section className="raichi-client-access" data-enabled={Boolean(current?.client)}>
    <div className="raichi-client-mark"><Gamepad2 size={21}/></div>
    <div className="raichi-client-copy">
      <span className="eyebrow">IN-GAME CLIENT</span>
      <strong>Raichi Client</strong>
      {current?build?<p>{build.clientVersion} · Minecraft {build.minecraft} · {build.loader}<br/>{current.client?'Raichi adds the client automatically when this profile launches.':'The client is off for this profile.'}</p>:<p>{clientBuildMessage(current)}</p>:<p>The HUD and client features are added automatically to compatible Java profiles.</p>}
    </div>
    {current&&build?<Toggle label="Enable Raichi Client" description={busy?'Saving profile…':'Adds the client to the next launch.'} value={Boolean(current.client)} onChange={value=>void setEnabled(value)} disabled={busy}/>:onSetup?<Button variant="primary" onClick={onSetup}><Sparkles size={16}/>{current?'Create compatible profile':'Set up Raichi Client'}</Button>:<span className="status">Unavailable for this profile</span>}
  </section>;
}
