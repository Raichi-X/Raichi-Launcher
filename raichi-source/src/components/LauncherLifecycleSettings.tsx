import{translateUi as tr}from'../state/locale';
import {useEffect,useRef,useState} from 'react';
import {Monitor,RefreshCw} from 'lucide-react';
import {actions,request} from '../state/workspace';
import type {Preferences} from '../shared/contracts';
import type {LauncherLifecycleStatus,LoginStartupMode} from '../shared/launcher-lifecycle';
import {Button,Toggle} from './ui';
export function LauncherLifecycleSettings({preferences}:{preferences:Preferences}){
 const [status,setStatus]=useState<LauncherLifecycleStatus>(),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');const mounted=useRef(false),generation=useRef(0);
 async function load(){const current=++generation.current;setLoading(true);try{const next=await request('window:lifecycleStatus',undefined);if(mounted.current&&current===generation.current){setStatus(next);setError('');}}catch(cause){if(mounted.current&&current===generation.current)setError(cause instanceof Error?cause.message:'Window preferences are unavailable.');}finally{if(mounted.current&&current===generation.current)setLoading(false);}}
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;generation.current++;};},[]);
 async function save(fields:Partial<Pick<Preferences,'showTrayIcon'|'closeToTray'|'minimizeToTray'>>,startup?:LoginStartupMode){if(busy)return;setBusy(true);setError('');try{if(startup!==undefined)await request('window:setLoginStartup',{mode:startup});else await request('preferences:set',fields);await actions.refresh();await load();}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:'This window preference could not be saved.');}finally{if(mounted.current)setBusy(false);}}
 const disabled=busy||loading||!status?.trayAvailable;
 return <section className="panel launcher-lifecycle-settings" aria-label={tr("Background and startup")}><div className="section-heading"><div><h3><Monitor size={18}/>{tr("Background and startup")}</h3><p className="muted small">Choose how Raichi stays available. These options start switched off.</p></div><Button variant="quiet" aria-label={tr("Refresh window preferences")} disabled={busy||loading} onClick={()=>void load()}><RefreshCw size={16}/></Button></div>
  <Toggle label={tr("Show system tray icon")} description="Keep Show Raichi and Quit Raichi in the Windows system tray." value={preferences.showTrayIcon} disabled={disabled} onChange={value=>void save(value?{showTrayIcon:true}:{showTrayIcon:false,closeToTray:false,minimizeToTray:false})}/>
  <Toggle label={tr("Close to system tray")} description="The Close button hides the launcher. Use Quit Raichi in its tray menu to exit." value={preferences.closeToTray} disabled={disabled||!status?.trayActive} onChange={value=>void save({closeToTray:value})}/>
  <Toggle label={tr("Minimize to system tray")} description="Hide instead of using a taskbar button when you minimize Raichi yourself. The game-window preference above stays separate." value={preferences.minimizeToTray} disabled={disabled||!status?.trayActive} onChange={value=>void save({minimizeToTray:value})}/>
  {status&&<p className="muted small" role="status">{status.trayMessage}</p>}
  <div className="setting-row"><div><strong>{tr("When you sign in to Windows")}</strong><p>{status?.login.message??'Checking startup availability…'}</p></div><select aria-label={tr("Windows login startup")} disabled={busy||loading||!status?.login.available} value={preferences.loginStartup} onChange={event=>void save({},event.target.value as LoginStartupMode)}><option value="off">{tr("Do not start automatically")}</option><option value="open">{tr("Open launcher")}</option><option value="minimized">{tr("Start minimized")}</option></select></div>
  <div className="inline-info">Reopening Raichi reveals its existing window. Quit exits the launcher; an already running Minecraft session stays running.</div>
  {error&&<div className="inline-info" role="alert"><span>{error}</span><Button disabled={busy||loading} onClick={()=>void load()}>{tr("Reload window preferences")}</Button></div>}
 </section>;
}
