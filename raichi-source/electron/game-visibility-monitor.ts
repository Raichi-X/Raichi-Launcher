import type {WindowPolicyPreferences} from '../src/shared/window-policy';
import type {GameWindowPolicy} from './game-window-policy';
interface Options {
  policy:GameWindowPolicy;currentPid:()=>number|undefined;preferences:()=>WindowPolicyPreferences;probe:(pid:number)=>Promise<boolean>;
  gameReady?:(pid:number)=>boolean;
  hasActiveGames?:()=>boolean;
  schedule?:(run:()=>void)=>unknown;cancel?:(ticket:unknown)=>void;
}
/** One bounded probe at a time; process changes invalidate late answers. */
export class GameVisibilityMonitor {
  private pid?:number;private timer:unknown;private generation=0;private probing=false;private closed=false;
  constructor(private options:Options){}
  private stop(){if(this.timer!==undefined){if(this.options.cancel)this.options.cancel(this.timer);else clearInterval(this.timer as ReturnType<typeof setInterval>);this.timer=undefined;}}
  sync(){
    if(this.closed)return;const preferences=this.options.preferences();this.options.policy.preferencesChanged(preferences);const pid=this.options.currentPid();
    if(pid===undefined){this.stop();this.pid=undefined;this.generation++;if(!this.options.hasActiveGames?.())this.options.policy.gamesFinished(preferences);return;}
    if(pid!==this.pid){this.stop();this.pid=pid;this.generation++;}
    if(preferences.gameWindowBehavior==='keep'||this.options.gameReady?.(pid))this.options.policy.visibleGame(preferences);
    if(this.options.policy.handled){this.stop();return;}
    if(this.timer!==undefined)return;
    const generation=this.generation,run=()=>void this.check(pid,generation);
    this.timer=this.options.schedule?this.options.schedule(run):setInterval(run,900);run();
  }
  private async check(pid:number,generation:number){
    if(this.closed||this.probing||generation!==this.generation||this.options.policy.handled)return;
    this.probing=true;
    try{
      const visible=await this.options.probe(pid);
      if(!this.closed&&visible&&generation===this.generation&&this.pid===pid&&this.options.currentPid()===pid){
        this.options.policy.visibleGame(this.options.preferences());if(this.options.policy.handled)this.stop();
      }
    }catch{/* A failed visibility observation keeps the launcher available and retries. */}
    finally{this.probing=false;}
  }
  close(){this.closed=true;this.stop();this.generation++;this.pid=undefined;}
}
