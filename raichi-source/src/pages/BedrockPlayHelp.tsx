import {useRef,useState} from 'react';
import {ExternalLink,ShieldCheck} from 'lucide-react';
import type {BedrockHelpTopic} from '../shared/contracts';
import {request} from '../state/workspace';
import {Button,Dialog,DialogDismiss} from '../components/ui';
import '../styles/bedrock-launch-help.css';

export function BedrockLicenseDialog({onClose}:{onClose:()=>void}){
  const active=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function open(topic:BedrockHelpTopic|'store'){
    if(active.current)return;
    active.current=true;setBusy(true);setError('');
    try{if(topic==='store')await request('bedrock:store',undefined);else await request('bedrock:help',topic);}
    catch(reason){setError(reason instanceof Error?reason.message:'The official page could not be opened. Try again.');}
    finally{active.current=false;setBusy(false);}
  }
  return <Dialog title="Windows sign-in & license" onClose={onClose} footer={<DialogDismiss>Done</DialogDismiss>}>
    <div className="bedrock-launch-help">
      <div className="bedrock-license-heading"><ShieldCheck size={25}/><div><h3>Minecraft for Windows verifies access</h3><p>Raichi opens the installed game directly. Minecraft uses the Microsoft account and license available on this PC.</p></div></div>
      <h3>If Minecraft shows “Unlock full game”</h3>
      <ol>
        <li>Check that Microsoft Store is signed into the account that owns Minecraft for Windows.</li>
        <li>If you play through Game Pass, check that your active plan includes Minecraft for Windows.</li>
        <li>For offline play, open the full game while online first, then follow Xbox’s offline setup guide.</li>
      </ol>
      <div className="bedrock-help-actions"><Button disabled={busy} onClick={()=>void open('store')}>Open Microsoft Store</Button><Button disabled={busy} onClick={()=>void open('trial')}><ExternalLink size={16}/>Official trial help</Button><Button disabled={busy} onClick={()=>void open('offline')}><ExternalLink size={16}/>Offline setup guide</Button></div>
      {error&&<p className="bedrock-help-error" role="alert">{error}</p>}
    </div>
  </Dialog>;
}
