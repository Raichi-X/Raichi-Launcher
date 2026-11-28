import type {WindowPolicyPreferences,GameWindowBehavior} from '../src/shared/window-policy';
interface LauncherWindow {
  isDestroyed():boolean;isVisible():boolean;isMinimized():boolean;isMaximized():boolean;
  setSkipTaskbar(value:boolean):void;hide():void;minimize():void;restore():void;maximize():void;show():void;showInactive():void;focus():void;
}
/** Only restores a window changed by this policy, never a previously minimized/hidden one. */
export class GameWindowPolicy {
  private applied?:{mode:GameWindowBehavior;maximized:boolean};
  private mode?:GameWindowBehavior;
  private done=false;
  private changing=false;
  constructor(private window:LauncherWindow){}
  get handled(){return this.done;}
  get ownsMinimize(){return this.applied?.mode==='minimize';}
  launchAccepted(){if(!this.applied)this.done=false;}
  /** A manual tray hide supersedes an automatic game-window change. */
  backgrounded(){if(this.applied){this.applied=undefined;this.done=true;}}
  preferencesChanged(preferences:WindowPolicyPreferences){
    if(this.mode!==undefined&&this.mode!==preferences.gameWindowBehavior){this.restore(false);this.done=false;}
    this.mode=preferences.gameWindowBehavior;
  }
  visibleGame(preferences:WindowPolicyPreferences){
    this.preferencesChanged(preferences);
    if(this.done||this.window.isDestroyed())return;
    this.done=true;
    if(preferences.gameWindowBehavior==='keep'||!this.window.isVisible()||this.window.isMinimized())return;
    this.applied={mode:preferences.gameWindowBehavior,maximized:this.window.isMaximized()};
    this.changing=true;
    try{if(preferences.gameWindowBehavior==='hide'){this.window.setSkipTaskbar(true);this.window.hide();}else this.window.minimize();}
    finally{this.changing=false;}
  }
  /** Manual reveal wins until the player requests another launch. */
  revealed(){if(!this.changing&&this.applied&&!this.window.isDestroyed()&&this.window.isVisible()&&!this.window.isMinimized()){if(this.applied.mode==='hide')this.window.setSkipTaskbar(false);this.applied=undefined;this.done=true;}}
  gamesFinished(preferences:WindowPolicyPreferences){this.restore(preferences.focusLauncherAfterGame);this.done=false;this.mode=undefined;}
  private restore(focus:boolean){
    const applied=this.applied;this.applied=undefined;
    if(!applied||this.window.isDestroyed())return;
    this.changing=true;
    try{
      if(applied.mode==='hide')this.window.setSkipTaskbar(false);
      if(this.window.isMinimized())this.window.restore();
      if(applied.maximized&&!this.window.isMaximized())this.window.maximize();
      if(focus){this.window.show();this.window.focus();}else this.window.showInactive();
    }finally{this.changing=false;}
  }
}
