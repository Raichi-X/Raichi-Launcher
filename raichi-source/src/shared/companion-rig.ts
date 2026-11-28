/** Launcher-only proportions. These preserve the genuine player's skin UVs. */
export const companionParts=['head','body','leftArm','rightArm','leftLeg','rightLeg'] as const;
export type CompanionPart=typeof companionParts[number];
type Vector=readonly [number,number,number];
interface JointShape {scale:Vector;offset:Vector}
const target:Record<CompanionPart,JointShape>={
  head:{scale:[1.28,1.22,1.28],offset:[0,0,0]},
  body:{scale:[1.14,.78,1.18],offset:[0,1.32,0]},
  leftArm:{scale:[1.1,.74,1.12],offset:[.55,.4,0]},
  rightArm:{scale:[1.1,.74,1.12],offset:[-.55,.4,0]},
  leftLeg:{scale:[1.12,.66,1.12],offset:[.13,2.64,0]},
  rightLeg:{scale:[1.12,.66,1.12],offset:[-.13,2.64,0]},
};
const unit=(value:number)=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
export function companionShape(amount:number){
  const mix=unit(amount);
  const parts=Object.fromEntries(companionParts.map(name=>[name,{scale:target[name].scale.map(value=>1+(value-1)*mix),offset:target[name].offset.map(value=>mix?value*mix:0)}])) as Record<CompanionPart,{scale:number[];offset:number[]}>;
  return {parts,centerY:mix?-4.2*mix:0};
}
export function advanceCompanionShape(current:number,mini:boolean,seconds:number,reduced=false){
  const from=unit(current),goal=mini?1:0;
  if(reduced)return goal;
  const dt=Number.isFinite(seconds)?Math.max(0,Math.min(.1,seconds)):0;
  if(dt===0)return from;
  const next=goal+(from-goal)*Math.exp(-dt*10);
  return Math.abs(next-goal)<.002?goal:unit(next);
}
