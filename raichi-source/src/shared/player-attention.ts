/** Screen-right remains right after camera and body rotations are accounted for. */
export function playerAttention(x:number,y:number,bounds:{left:number;top:number;width:number;height:number},cameraYaw=0,bodyYaw=0){
  const scale=Math.max(64,bounds.height*.75),horizontal=Math.atan((x-bounds.left-bounds.width/2)/scale),vertical=Math.atan((y-bounds.top-bounds.height*.23)/scale);
  const relative=Math.atan2(Math.sin(cameraYaw-bodyYaw+horizontal),Math.cos(cameraYaw-bodyYaw+horizontal));
  return {yaw:Math.max(-.38,Math.min(.38,relative*.65)),pitch:Math.max(-.16,Math.min(.16,vertical*.6))};
}
/** Small, delayed glances react to deliberate pointer movement, then relax to neutral. */
export class PlayerGaze {
 private time=0;private offered={yaw:0,pitch:0};private candidateAt=0;private expires=0;private yaw=0;private pitch=0;private yawVelocity=0;private pitchVelocity=0;private fresh=false;
 offer(next:{yaw:number;pitch:number}){
  if(!Number.isFinite(next.yaw)||!Number.isFinite(next.pitch))return false;
  if(Math.hypot(next.yaw-this.offered.yaw,next.pitch-this.offered.pitch)<.045)return false;
  if(!this.fresh||this.time>=this.expires)this.candidateAt=this.time;
  this.offered={yaw:Math.max(-.38,Math.min(.38,next.yaw)),pitch:Math.max(-.16,Math.min(.16,next.pitch))};this.expires=this.time+2.2;this.fresh=true;return true;
 }
 step(delta:number,idle={lookYaw:0,lookPitch:0}){
  const dt=Number.isFinite(delta)?Math.min(.1,Math.max(0,delta)):0;this.time+=dt;
  const attending=this.fresh&&this.time-this.candidateAt>=.16&&this.time<this.expires,targetYaw=attending?this.offered.yaw:idle.lookYaw,targetPitch=attending?this.offered.pitch:idle.lookPitch;
  // A critically damped, velocity-preserving glance changes direction smoothly
  // rather than repeatedly starting/stopping when the pointer moves.
  const spring=(position:number,velocity:number,target:number)=>{
    const goal=Number.isFinite(target)?target:0,omega=7.5,decay=Math.exp(-omega*dt),offset=position-goal,temp=(velocity+omega*offset)*dt;
    return {position:goal+(offset+temp)*decay,velocity:(velocity-omega*temp)*decay};
  };
  const horizontal=spring(this.yaw,this.yawVelocity,targetYaw),vertical=spring(this.pitch,this.pitchVelocity,targetPitch);
  this.yaw=horizontal.position;this.yawVelocity=horizontal.velocity;this.pitch=vertical.position;this.pitchVelocity=vertical.velocity;
  return{yaw:this.yaw,pitch:this.pitch};
 }
 moving(){return this.fresh&&this.time<this.expires||Math.abs(this.yaw)+Math.abs(this.pitch)+Math.abs(this.yawVelocity)+Math.abs(this.pitchVelocity)>.002;}
}
