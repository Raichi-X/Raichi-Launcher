import {promises as fs} from 'node:fs';import path from 'node:path';import {randomBytes,randomUUID} from 'node:crypto';
import type {GameSession,Profile} from '../src/shared/contracts';import {safeDirectory} from './game/files';
import type{WorldCreationPayload}from'../src/shared/world-creation';
interface Dependencies {profiles:()=>Profile[];sessions:()=>GameSession[];busy:(directory:string)=>boolean;review:(profile:Profile,source:GameSession)=>void|Promise<void>;start:(id:string,playerName:string)=>Promise<unknown>;notice:(message:string)=>void;now?:()=>number;allowProfileSwitch?:boolean}
interface Pending {id:string;target:string;ticket:string;expires:number;committed:boolean}
interface Context {sessionId:string;current:string;playerName:string;folder:string;nonce:string;pending?:Pending;done:boolean;written:number;retryAt:number;busySince?:number;busyNotice?:boolean;canceled:Set<string>;worldCreation?:WorldCreationPayload}
const terminal=new Set(['exited','failed','canceled']);
class HandoffStorageBusy extends Error {constructor(){super('Windows is holding the profile connection file. Raichi will retry automatically.');this.name='HandoffStorageBusy';}}
/** Scoped bridge for games started by this launcher process. Never kills a process. */
export class ProfileHandoff {
  private contexts=new Map<string,Context>();private publications=new Map<string,Promise<void>>();private timer?:ReturnType<typeof setInterval>;private closed=false;private polling=false;private heartbeating=false;private clock:()=>number;
  constructor(readonly root:string,private deps:Dependencies){this.clock=deps.now??Date.now;}
  async prepare(profile:Profile,session:GameSession,playerName:string,worldCreation?:WorldCreationPayload){
    if(this.closed||!profile.client)return undefined;await safeDirectory(this.root);const folder=path.join(this.root,randomUUID());await fs.mkdir(folder);const context:Context={sessionId:session.id,current:profile.id,playerName,folder,nonce:randomBytes(32).toString('hex'),done:false,written:0,retryAt:0,canceled:new Set()};this.contexts.set(session.id,context);
    if(worldCreation)context.worldCreation=structuredClone(worldCreation);await this.publish(context,session);if(!this.timer){this.timer=setInterval(()=>{void this.heartbeat();void this.poll();},500);this.timer.unref();}return path.join(folder,'context.json');
  }
  private async read(file:string){const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>262144)throw Error('Invalid profile handoff file.');const value=await fs.readFile(file,'utf8');if(Buffer.byteLength(value)>262144)throw Error('Oversized profile handoff file.');return JSON.parse(value);}
  private async write(context:Context,name:string,value:unknown){
    await safeDirectory(context.folder);const file=path.join(context.folder,name);try{const s=await fs.lstat(file);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)throw Error('Profile handoff storage changed.');}catch(error:any){if(error.code!=='ENOENT')throw error;}
    const temporary=path.join(context.folder,randomUUID()+'.pending');await fs.writeFile(temporary,JSON.stringify(value),{flag:'wx'});const deadline=Date.now()+3000;try{
      for(let attempt=0;;attempt++)try{await fs.rename(temporary,file);break;}catch(error:any){
        // Java readers and scanners can hold a Windows destination without delete sharing.
        // Keep the previous complete file, retry for a bounded period, then let the bridge recover.
        if(process.platform!=='win32'||!['EACCES','EPERM','EBUSY'].includes(error.code))throw error;
        if(Date.now()>=deadline)throw new HandoffStorageBusy();
        await new Promise(resolve=>setTimeout(resolve,Math.min(250,50*(attempt+1),deadline-Date.now())));
        await safeDirectory(context.folder);try{const current=await fs.lstat(file);if(!current.isFile()||current.isSymbolicLink()||current.nlink!==1)throw Error('Profile handoff storage changed.');}catch(current:any){if(current.code!=='ENOENT')throw current;}
      }
    }finally{await fs.unlink(temporary).catch(()=>{});}
  }
  private async publish(context:Context,session?:GameSession){
    // Windows rejects overlapping replace operations on the same destination.
    const previous=this.publications.get(context.sessionId)??Promise.resolve();const operation=previous.catch(()=>{}).then(async()=>{if(!this.closed&&context.retryAt>this.clock())throw new HandoffStorageBusy();const profiles=this.deps.profiles().filter(profile=>this.deps.allowProfileSwitch!==false||profile.id===context.current),time=this.clock();try{await this.write(context,'context.json',{protocol:1,sessionId:context.sessionId,nonce:context.nonce,pid:session?.pid??0,currentProfileId:context.current,active:session?.state==='running'&&!this.closed&&!context.done,updated:time,expires:time+15000,...(context.worldCreation?{worldCreation:context.worldCreation}:{}),totalProfiles:profiles.length,profiles:profiles.slice(0,512).map(p=>({id:p.id,name:p.name.slice(0,96),version:p.version.slice(0,80),loader:p.loader.slice(0,40),client:!!p.client}))});}catch(error){if(error instanceof HandoffStorageBusy)context.retryAt=this.clock()+1000;throw error;}context.written=time;context.retryAt=0;context.busySince=undefined;context.busyNotice=false;});this.publications.set(context.sessionId,operation);try{await operation;}finally{if(this.publications.get(context.sessionId)===operation)this.publications.delete(context.sessionId);}
  }
  private failed(context:Context,error:unknown){
    if(this.closed)return;
    if(error instanceof HandoffStorageBusy){const now=this.clock();context.retryAt=Math.max(context.retryAt,now+1000);context.busySince??=now;if(now-context.busySince>=30000&&!context.busyNotice){context.busyNotice=true;this.deps.notice('Windows is still holding the profile connection file. Raichi will keep retrying automatically; your current game is unaffected.');}return;}
    context.done=true;this.deps.notice('Profile switching paused: '+(error instanceof Error?error.message:'Launcher connection unavailable. Your game was kept.'));
  }
  private async respond(context:Context,id:string,state:string,message:string,ticket=''){const now=this.clock();await this.write(context,'response.json',{protocol:1,sessionId:context.sessionId,nonce:context.nonce,requestId:id,state,message,ticket,updated:now,expires:now+20000});}
  async heartbeat(){if(this.closed||this.heartbeating)return;this.heartbeating=true;try{for(const context of this.contexts.values())if(!context.done&&this.clock()>=context.retryAt&&this.clock()-context.written>=2000)try{await this.publish(context,this.deps.sessions().find(row=>row.id===context.sessionId));}catch(error){this.failed(context,error);}}finally{this.heartbeating=false;}}
  async poll(){
    if(this.closed||this.polling)return;this.polling=true;
    try{for(const context of this.contexts.values()){
      if(context.done||this.clock()<context.retryAt)continue;const session=this.deps.sessions().find(row=>row.id===context.sessionId);let now=this.clock();
      try{
        if(now-context.written>=2000)await this.publish(context,session);
        now=this.clock();
        try{const file=path.join(context.folder,'cancel.json'),cancel=await this.read(file);await fs.unlink(file);if(cancel.protocol===1&&cancel.sessionId===context.sessionId&&cancel.nonce===context.nonce&&typeof cancel.requestId==='string'&&/^[\w-]{1,80}$/.test(cancel.requestId)&&Number.isFinite(cancel.created)&&Math.abs(now-cancel.created)<=15000){context.canceled.add(cancel.requestId);if(context.canceled.size>64)context.canceled.delete(context.canceled.values().next().value!);if(context.pending?.id===cancel.requestId)context.pending=undefined;await this.respond(context,cancel.requestId,'canceled','Profile switch canceled.');}}catch(error:any){if(error.code!=='ENOENT')throw error;}
        if(context.pending&&context.pending.expires<now){const pending=context.pending;context.pending=undefined;await this.respond(context,pending.id,'error','The switch expired. Your current game was kept.');}
        const requestFile=path.join(context.folder,'request.json');let request:any;try{request=await this.read(requestFile);await fs.unlink(requestFile);}catch(error:any){if(error.code!=='ENOENT')await this.respond(context,'','error','The profile switch request could not be read.');}
        if(request){
          const id=typeof request.requestId==='string'&&/^[\w-]{1,80}$/.test(request.requestId)?request.requestId:'';
          if(request.protocol!==1||request.sessionId!==context.sessionId||request.nonce!==context.nonce||!id||!Number.isFinite(request.created)||Math.abs(now-request.created)>15000)continue;
          if(context.canceled.has(id)){await this.respond(context,id,'canceled','Profile switch canceled.');continue;}
          if(this.deps.allowProfileSwitch===false&&(request.phase==='prepare'||request.phase==='commit')){context.pending=undefined;await this.respond(context,id,'error','Save and close Minecraft, then choose another profile in the launcher and press Play. In-game profile switching is not available in this public test.');continue;}
          if(request.phase==='cancel'){if(context.pending?.id===id)context.pending=undefined;await this.respond(context,id,'canceled','Profile switch canceled.');}
          else if(request.phase==='prepare'){
            if(context.pending){await this.respond(context,id,'error','A profile switch is already pending.');continue;}
            if(session?.state!=='running'||!session.pid){await this.respond(context,id,'error','This game is no longer connected to the launcher.');continue;}
            const target=this.deps.profiles().find(p=>p.id===request.target);if(!target||target.id===context.current){await this.respond(context,id,'error','Choose another saved launcher profile.');continue;}
            try{const identity=JSON.stringify([target.version,target.loader,target.gameDirectory,target.client,target.launch]);await this.deps.review(target,session);const latest=this.deps.profiles().find(p=>p.id===target.id),live=this.deps.sessions().find(row=>row.id===context.sessionId);if(this.closed||context.done||live?.state!=='running'||!latest||JSON.stringify([latest.version,latest.loader,latest.gameDirectory,latest.client,latest.launch])!==identity)throw Error('This game or target profile changed during the check. Keep your current game open and refresh.');context.pending={id,target:target.id,ticket:randomBytes(32).toString('hex'),expires:this.clock()+20000,committed:false};await this.respond(context,id,'ready','Profile checked. Save and close the current game to continue.',context.pending.ticket);}catch(error){context.pending=undefined;if(error instanceof HandoffStorageBusy)throw error;await this.respond(context,id,'error',error instanceof Error?error.message:'This profile is not ready.');}
          }else if(request.phase==='commit'){
            const p=context.pending;if(!p||p.id!==id||p.ticket!==request.ticket||p.committed||p.expires<now||session?.state!=='running'){await this.respond(context,id,'error','The switch is no longer ready. Keep your current game open.');continue;}
            await this.respond(context,id,'committed','Waiting for Minecraft to finish saving and close.',p.ticket);p.committed=true;p.expires=this.clock()+180000;
          }
        }
        const pending=context.pending;
        if(pending?.committed&&session&&terminal.has(session.state)&&!this.deps.busy(this.deps.profiles().find(p=>p.id===context.current)?.gameDirectory??'')){
          await this.publish(context,session);context.done=true;context.pending=undefined;
          if(session.state!=='exited'||session.exitCode!==0){this.deps.notice('Minecraft did not close normally. The next profile was kept unopened. Review the launch log, then try again.');continue;}
          try{const target=this.deps.profiles().find(p=>p.id===pending.target);if(!target)throw Error('The selected profile was removed.');await this.deps.review(target,session);if(this.closed)throw Error('The launcher closed before the next profile started.');await this.deps.start(target.id,context.playerName);}catch(error){this.deps.notice('The next profile could not start: '+(error instanceof Error?error.message:'Open the launcher to try again.'));}
        }else if(session&&terminal.has(session.state)&&!pending){await this.publish(context,session);context.done=true;}
      }catch(error){this.failed(context,error);}
    }}finally{this.polling=false;}
  }
  close(){this.closed=true;if(this.timer)clearInterval(this.timer);this.timer=undefined;for(const context of this.contexts.values()){context.pending=undefined;void this.publish(context).catch(()=>{});}}
}
