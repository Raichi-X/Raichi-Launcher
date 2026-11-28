import {useRef,useState} from 'react';
import {Download,ExternalLink,FileCheck2,MonitorPlay} from 'lucide-react';
import {actions,request} from '../state/workspace';
import {Button} from './ui';

export function ExternalToolSupport({profileId,running=false}:{profileId:string;running?:boolean}){
 const [busy,setBusy]=useState(false),[result,setResult]=useState(''),[error,setError]=useState('');
 const [opening,setOpening]=useState(false);
 const openingRef=useRef(false);
 async function openProjector(){
  if(openingRef.current)return;
  openingRef.current=true;setOpening(true);setError('');
  try{await request('externalTools:openProjector',{profileId});}
  catch(reason){setError(reason instanceof Error?reason.message:'Game Projector could not open.');}
  finally{openingRef.current=false;setOpening(false);}
 }
 async function verify(download=false){
  setBusy(true);setResult('');setError('');
  try{
   const match=await request(download?'externalTools:downloadToolscreen':'externalTools:verifyToolscreen',undefined);
   if(match)setResult(download?`Saved the verified Toolscreen ${match.version} installer.`:`${match.fileName} matches the official Toolscreen ${match.version} download.`);
  }catch(reason){setError(reason instanceof Error?reason.message:'The installer could not be checked.');}finally{setBusy(false);}
 }
 async function release(){try{await request('externalTools:toolScreenRelease',undefined);}catch{setError('The release page could not open.');}}
 return <section className="panel" aria-label="Speedrun screen tools"><div className="section-heading"><div><h3>Speedrun screen tools</h3><p className="muted">Full view, crosshair zoom and your saved framing in Raichi’s Game Projector.</p></div><Button disabled={!running||opening} onClick={()=>void openProjector()}><MonitorPlay size={16}/>{opening?'Opening…':'Open Game Projector'}</Button></div>
  <p className="muted small">{running?'Switch Minecraft to windowed mode with F11, then start mirroring. The projector can fill your second display.':'Start Minecraft with this profile to open its projector.'} Framing and the capture limit save separately for each profile.</p>
  <details className="launch-advanced"><summary>External Toolscreen installer</summary><div className="launch-advanced-body"><section><h3>Toolscreen 1.5.2</h3><p className="muted">Verify or download the official installer. Toolscreen’s setup currently supports Prism, MultiMC and MCSRLauncher instance layouts.</p>
  <div className="launch-action-row"><Button onClick={()=>void verify(true)} disabled={busy}><Download size={16}/>Download verified installer</Button><Button onClick={()=>void verify()} disabled={busy}><FileCheck2 size={16}/>Verify existing file</Button><Button variant="quiet" onClick={()=>void release()}><ExternalLink size={15}/>Official release</Button></div>
  {busy&&<p role="status">Checking Toolscreen installer…</p>}
  {result&&<p role="status">{result}</p>}</section></div></details>
  {error&&<p role="alert" className="setup-error">{error}</p>}
 </section>;
}
