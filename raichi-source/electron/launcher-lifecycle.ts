import {launcherLifecyclePreferences,type LauncherLifecyclePreferences} from '../src/shared/launcher-lifecycle';
interface LauncherWindow {isDestroyed():boolean;isVisible():boolean;isMinimized():boolean;setSkipTaskbar(value:boolean):void;hide():void;show():void;showInactive():void;restore():void;minimize():void;focus():void}
export interface LauncherTray {isDestroyed():boolean;destroy():void;notify?:(title:string,message:string,onClick:()=>void)=>void}
interface Options {window:LauncherWindow;available:boolean;createTray:(actions:{show:()=>void;quit:()=>void})=>LauncherTray;quit:()=>void;manualBackground:()=>void;gameOwnsMinimize:()=>boolean;closedToTray?:()=>void}
/** Owns only explicit tray hides; the independent game policy retains its own visibility ownership. */
export class LauncherLifecycle {
 private tray?:LauncherTray;private preferences=launcherLifecyclePreferences(undefined);private hidden=false;private quitting=false;private error='';
 constructor(private options:Options){}
 get active(){return Boolean(this.tray&&!this.tray.isDestroyed());}
 get notificationsAvailable(){return this.active&&Boolean(this.tray?.notify);}
 get status(){return{trayAvailable:this.options.available,trayActive:this.active,trayMessage:this.error||(!this.options.available?'System tray controls currently require Windows.':this.active?'Raichi is available from the Windows system tray.':'Tray icon is off. Closing Raichi exits the launcher normally.')};}
 apply(value:unknown){const next=launcherLifecyclePreferences(value);if(next.showTrayIcon&&!this.active){if(!this.options.available)throw Error('System tray controls currently require Windows.');let candidate:LauncherTray|undefined;try{candidate=this.options.createTray({show:()=>this.show(),quit:()=>this.quit()});if(candidate.isDestroyed())throw Error('The tray icon is unavailable.');this.tray=candidate;this.error='';}catch{candidate?.destroy();this.error='The tray icon could not be created. Raichi will stay accessible in its window.';throw Error(this.error);}}
  this.preferences=next;if(!next.showTrayIcon){if(this.hidden&&!this.quitting)this.show();this.tray?.destroy();this.tray=undefined;this.error='';}
 }
 private hide(){if(this.quitting||!this.active||this.options.window.isDestroyed())return false;this.options.manualBackground();this.hidden=true;this.options.window.setSkipTaskbar(true);this.options.window.hide();return true;}
 closeRequested(event:{preventDefault():void},gameActive=false){
  if(this.quitting)return;
  if(this.preferences.closeToTray&&this.hide()){event.preventDefault();this.options.closedToTray?.();return;}
  if(gameActive){event.preventDefault();this.options.manualBackground();this.options.window.minimize();}
 }
 notify(title:string,message:string,onClick:()=>void){if(this.quitting||!this.active||!this.tray?.notify)return false;try{this.tray.notify(title.slice(0,80),message.slice(0,240),onClick);return true;}catch{return false;}}
 minimized(){if(!this.quitting&&this.preferences.minimizeToTray&&!this.options.gameOwnsMinimize())this.hide();}
 show(){if(this.options.window.isDestroyed())return;this.hidden=false;this.options.window.setSkipTaskbar(false);if(this.options.window.isMinimized())this.options.window.restore();this.options.window.show();this.options.window.focus();}
 /** The login marker is honored only after a persisted opt-in by the exact packaged executable. */
 startMinimized(){if(this.options.window.isDestroyed())return;if(this.preferences.minimizeToTray&&this.hide())return;this.options.window.setSkipTaskbar(false);this.options.window.showInactive();this.options.window.minimize();}
 quit(){this.quitting=true;this.options.quit();}
 beginQuit(){this.quitting=true;}
 close(){this.quitting=true;this.tray?.destroy();this.tray=undefined;}
}
export function backgroundPreferenceFields(value:unknown):Pick<LauncherLifecyclePreferences,'showTrayIcon'|'closeToTray'|'minimizeToTray'>{const{showTrayIcon,closeToTray,minimizeToTray}=launcherLifecyclePreferences(value);return{showTrayIcon,closeToTray,minimizeToTray};}
