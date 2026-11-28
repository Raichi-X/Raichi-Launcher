interface InstancePort {requestSingleInstanceLock?:()=>boolean;quit?:()=>void;on(event:'second-instance',listener:(event:unknown,argv:string[])=>void):unknown}
/** Acquire before diagnostics/workspace writes. A secondary process only asks the primary to reveal. */
export class LauncherInstance {
 readonly primary:boolean;private reveal?:()=>void;private pending=false;
 constructor(app:InstancePort){this.primary=app.requestSingleInstanceLock?.()??false;if(!this.primary){app.quit?.();return;}app.on('second-instance',(_event,argv)=>{if(argv.includes('--raichi-login'))return;if(this.reveal)this.reveal();else this.pending=true;});}
 get revealPending(){return this.pending;}
 ready(reveal:()=>void){if(!this.primary)return;this.reveal=reveal;if(this.pending){this.pending=false;reveal();}}
}
