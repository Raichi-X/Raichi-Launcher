export type PlayerAction='rest'|'look'|'wave'|'walk'|'crouch'|'sit'|'run'|'fly'|'stretch'|'dance'|'jump'|'spin';
export interface PlayerLifeFrame {action:PlayerAction;phase:number;strength:number;lookYaw:number;lookPitch:number;greeting:number;time?:number}
// Ordinary idle is quiet. Expressive full-body actions require an explicit command.
const actions:PlayerAction[]=['look','look','stretch'];
const duration:Record<PlayerAction,number>={rest:0,look:5,wave:3.8,walk:5,crouch:4.4,sit:6,run:4.6,fly:5.8,stretch:4.5,dance:6,jump:2.5,spin:3.5};
/** Advances only with visible, focused preview time. No timers or network activity. */
export class PlayerLife {
  private time=0;private start=0;private end=0;private next=12;private nextGreeting=2;
  private pointerUntil=0;private lastGreeting=-20;private current:PlayerAction='rest';private serial=0;private last:PlayerAction='rest';private manualUntil=0;
  constructor(private random:()=>number=Math.random){}
  private choice(){const n=this.random();return Number.isFinite(n)?Math.max(0,Math.min(.999999,n)):.5;}
  point(){this.pointerUntil=this.time+3.5;}
  play(action:PlayerAction){if(action==='rest'){this.current='rest';this.end=this.time;this.next=this.time+12;return;}if(action===this.current&&this.time<this.end)return;this.current=action;this.start=this.time;this.end=this.time+duration[action];this.manualUntil=this.end;}
  greet(manual=true){if(this.time-this.lastGreeting<4)return false;this.lastGreeting=this.time;this.nextGreeting=this.time+85+this.choice()*55;this.current='wave';this.start=this.time;this.end=this.time+duration.wave;this.manualUntil=manual?this.end:0;this.serial++;return true;}
  step(delta:number,enabled=true,greetings=false):PlayerLifeFrame {
    this.time+=Number.isFinite(delta)?Math.min(.1,Math.max(0,delta)):0;
    if(this.time>=this.end)this.current='rest';
    if(!enabled){if(!(this.current!=='rest'&&this.manualUntil>this.time)){this.current='rest';this.end=this.time;}this.next=this.time+5;this.nextGreeting=Math.max(this.nextGreeting,this.time+5);}
    else {
      if(this.time>=this.end)this.current='rest';
      if(greetings&&this.time>=this.nextGreeting&&this.time>=this.pointerUntil)this.greet(false);
      if(this.current==='rest'&&this.time>=this.next&&this.time>=this.pointerUntil){
        const options=actions.filter(action=>action!==this.last),action=options[Math.floor(this.choice()*options.length)];
        this.current=action;this.last=action;this.start=this.time;this.end=this.time+duration[action];this.next=this.end+18+this.choice()*22;
      }
    }
    const phase=this.current==='rest'?0:Math.max(0,Math.min(1,(this.time-this.start)/duration[this.current]));
    const ramp=Math.min(1,phase*5,(1-phase)*5),strength=.5-.5*Math.cos(Math.PI*Math.max(0,ramp));
    const look=this.current==='look'&&this.time>=this.pointerUntil;
    return {action:this.current,phase,strength,lookYaw:look?Math.sin(phase*Math.PI*2)*.12*strength:0,lookPitch:look?Math.sin(phase*Math.PI*2)*.035*strength:0,greeting:this.serial,time:this.time};
  }
}
export const playerGreetings=['Ready for another adventure?','Good to see you! Your worlds are waiting.','Shall we build something today?','Looking sharp. Let’s play!','A new world, a new story.'];
export function greetingText(index:number,name=''){const text=playerGreetings[Math.max(0,index-1)%playerGreetings.length];return name&&index===1?`Hey, ${name.slice(0,32)}! ${text}`:text;}
/** Original poses, blended over the selected library animation. Values are radians. */
export function lifePose(frame:PlayerLifeFrame){
  const s=frame.strength,t=frame.phase*Math.PI*2,clock=frame.time??0,breath=Math.sin(clock*1.45),weight=Math.sin(clock*.43),pose={bodyX:.008*breath,leftArmX:0,rightArmX:0,leftArmZ:.012*breath,rightArmZ:-.012*breath,leftLegX:0,rightLegX:0,y:.055*breath,rootX:0,rootY:0,rootZ:.012*weight};
  switch(frame.action){
    case'wave':pose.rightArmZ=-2.45*s;pose.rightArmX=Math.sin(t*2)*.35*s;break;
    case'crouch':pose.bodyX=.4*s;pose.leftLegX=pose.rightLegX=-.32*s;pose.y=-2.2*s;break;
    case'sit':pose.leftLegX=pose.rightLegX=-1.35*s;pose.leftArmX=pose.rightArmX=-.25*s;pose.y=-5*s;break;
    case'run':pose.leftLegX=Math.sin(t*6)*1.05*s;pose.rightLegX=-pose.leftLegX;pose.leftArmX=-pose.leftLegX;pose.rightArmX=pose.leftLegX;pose.y=Math.abs(Math.sin(t*6))*.7*s;break;
    case'walk':pose.leftLegX=Math.sin(t*3)*.55*s;pose.rightLegX=-pose.leftLegX;pose.leftArmX=-pose.leftLegX;pose.rightArmX=pose.leftLegX;break;
    case'fly':pose.rootX=.9*s;pose.leftArmZ=.65*s;pose.rightArmZ=-.65*s;pose.leftLegX=.2*s;pose.rightLegX=-.15*s;pose.y=2*s;break;
    case'stretch':pose.leftArmZ=2.8*s;pose.rightArmZ=-2.8*s;pose.rootZ=Math.sin(t)*.08*s;break;
    case'dance':pose.leftArmZ=(1+Math.sin(t*4)*.55)*s;pose.rightArmZ=(-1+Math.cos(t*4)*.55)*s;pose.leftLegX=Math.sin(t*4)*.5*s;pose.rightLegX=-pose.leftLegX;pose.rootZ=Math.sin(t*4)*.15*s;pose.y=Math.abs(Math.sin(t*4))*.5*s;break;
    case'jump':pose.y=Math.sin(frame.phase*Math.PI)*3*s;pose.leftArmZ=.6*s;pose.rightArmZ=-.6*s;break;
    case'spin':pose.rootY=frame.phase*Math.PI*2;pose.leftArmZ=.7*s;pose.rightArmZ=-.7*s;break;
  }return pose;
}
export type PlayerLifePose=ReturnType<typeof lifePose>;
/** Critically damped offsets retain position and velocity when gestures change or cancel. */
export class PlayerPoseBlend {
  private pose:PlayerLifePose=lifePose({action:'rest',phase:0,strength:0,lookYaw:0,lookPitch:0,greeting:0});
  private velocity=Object.fromEntries(Object.keys(this.pose).map(key=>[key,0])) as PlayerLifePose;
  step(target:PlayerLifePose,delta:number):PlayerLifePose {
    const dt=Number.isFinite(delta)?Math.min(.1,Math.max(0,delta)):0,omega=10,decay=Math.exp(-omega*dt);
    if(dt===0)return {...this.pose};
    for(const key of Object.keys(this.pose) as (keyof PlayerLifePose)[]){
      let wanted=Number.isFinite(target[key])?target[key]:0;
      if(key==='rootY')wanted=this.pose[key]+Math.atan2(Math.sin(wanted-this.pose[key]),Math.cos(wanted-this.pose[key]));
      const offset=this.pose[key]-wanted,temporary=(this.velocity[key]+omega*offset)*dt;
      this.pose[key]=wanted+(offset+temporary)*decay;this.velocity[key]=(this.velocity[key]-omega*temporary)*decay;
    }
    return {...this.pose};
  }
}
