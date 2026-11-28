import {useEffect,useRef,useState} from 'react';
import {cosmeticTexture} from '../shared/cosmetics';
import {playerAttention,PlayerGaze} from '../shared/player-attention';
import {PlayerLife,PlayerPoseBlend,lifePose,greetingText,type PlayerAction} from '../shared/player-life';
import {advanceCompanionShape,companionShape,companionParts} from '../shared/companion-rig';
import type {CompanionGesture} from '../shared/companion';
import type {Skin} from '../shared/contracts';
import {defaultPlayer} from '../shared/default-player';
import {useWorkspace,request} from '../state/workspace';
import {Empty,Spinner} from './ui';

declare global {interface Window {skinview3d?:any}}
let libraryPromise:Promise<any>|undefined;
export function loadPlayerLibrary(){
  if(window.skinview3d)return Promise.resolve(window.skinview3d);
  if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='./skinviewer/skinview3d.bundle.js';
    script.onload=()=>window.skinview3d?resolve(window.skinview3d):reject(new Error('The player library is unavailable.'));
    script.onerror=()=>{libraryPromise=undefined;script.remove();reject(new Error('The 3D player could not load.'));};
    document.head.appendChild(script);
  });return libraryPromise;
}
export type PlayerPose='idle'|'walk'|'sprint'|'float'|'none';
interface Props {skin?:Skin;animation:PlayerPose;rotating:boolean;layers:boolean;onResetRef?:(reset:()=>void)=>void;variant?:'studio'|'home'|'companion';miniModel?:boolean;cosmeticDesign?:string;cosmeticType?:'cape'|'wings';interactionDisabled?:boolean;characterName?:string;action?:CompanionGesture;greetingOverride?:string;onGreetingRequest?:()=>void;paused?:boolean;motionReduced?:boolean;allowScriptedGreetings?:boolean}
export function PlayerPreview(props:Props){
  const {workspace}=useWorkspace();
  const [systemReduced,setSystemReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{const query=window.matchMedia('(prefers-reduced-motion: reduce)');const changed=()=>setSystemReduced(query.matches);query.addEventListener('change',changed);return()=>query.removeEventListener('change',changed);},[]);
  const reduced=!!props.motionReduced||systemReduced||!!workspace?.preferences.reducedMotion||workspace?.preferences.animations===false;
  const container=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),controls=useRef<{apply:()=>void;sync:()=>void;load:()=>void;reset:()=>void;play:(action:PlayerAction)=>void}|undefined>(undefined);
  const behavior={life:workspace?.preferences.homeLife!==false,greetings:props.allowScriptedGreetings===true&&props.variant!=='companion'&&workspace?.preferences.homeGreetings!==false,voice:props.allowScriptedGreetings===true&&props.variant!=='companion'&&workspace?.preferences.homeVoice===true};
  const latest=useRef({...props,reduced,...behavior});latest.current={...props,reduced,...behavior};
  const greet=useRef<()=>void>(()=>{});
  const [greeting,setGreeting]=useState('');
  const [status,setStatus]=useState('Loading player…'),[failure,setFailure]=useState(false);
  useEffect(()=>{
    let disposed=false,viewer:any,library:any,resize:ResizeObserver|undefined,intersection:IntersectionObserver|undefined;
    let frame=0,lastFrame=0,visible=true,focused=document.hasFocus(),elapsed=0,loadSequence=0,loadingActive=false;
    let attentionMoving=false,animationKey='';const gaze=new PlayerGaze(),poseBlend=new PlayerPoseBlend();
    const home=props.variant==='home'||props.variant==='companion';
    const frameRate = home ? (props.miniModel??(props.variant==='companion'&&props.interactionDisabled))?24:30 : 60;
    const life=new PlayerLife();let greetingSerial=0,greetingTimer:ReturnType<typeof setTimeout>|undefined,ownVoice:SpeechSynthesisUtterance|undefined,ownAudio:HTMLAudioElement|undefined,voiceSequence=0;
    const rest=new Map<any,{position:any;rotation:any;scale:any}>();
    let shape=0;
    const saveRest=()=>{rest.clear();const p=viewer.playerObject;for(const part of[p,p.skin.head,p.skin.body,p.skin.leftArm,p.skin.rightArm,p.skin.leftLeg,p.skin.rightLeg,p.cape,p.elytra,p.elytra.leftWing,p.elytra.rightWing])if(part)rest.set(part,{position:part.position.clone(),rotation:part.rotation.clone(),scale:part.scale.clone()});};
    const restoreRest=()=>{for(const[part,value]of rest){part.position.copy(value.position);part.rotation.copy(value.rotation);part.scale.copy(value.scale);}};
    const miniature=()=>latest.current.variant==='companion'&&Boolean(latest.current.miniModel??latest.current.interactionDisabled);
    const applyRig=(delta:number,instant=false)=>{
      if(!home||!viewer||!rest.size)return;
      shape=advanceCompanionShape(shape,miniature(),delta,instant||latest.current.reduced);
      if(!shape)return;
      const rig=companionShape(shape),player=viewer.playerObject;
      for(const key of companionParts){const part=player.skin[key],base=rest.get(part),joint=rig.parts[key];if(!base)continue;
        part.scale.set(base.scale.x*joint.scale[0],base.scale.y*joint.scale[1],base.scale.z*joint.scale[2]);
        part.position.x+=joint.offset[0];part.position.y+=joint.offset[1];part.position.z+=joint.offset[2];
      }
      player.position.y+=rig.centerY;
    };
    const quiet=()=>{voiceSequence++;if(ownVoice&&window.speechSynthesis){window.speechSynthesis.cancel();ownVoice=undefined;}if(ownAudio){ownAudio.pause();ownAudio.removeAttribute('src');ownAudio=undefined;}};
    const showGreeting=(serial:number)=>{
      if(!home||!latest.current.greetings||disposed||!active())return;
      const message=greetingText(serial,latest.current.characterName);setGreeting(message);if(greetingTimer)clearTimeout(greetingTimer);greetingTimer=setTimeout(()=>{if(!disposed)setGreeting('');},5500);
      if(latest.current.voice){quiet();const sequence=voiceSequence;const fallback=()=>{if(disposed||sequence!==voiceSequence||!active()||!latest.current.voice||!latest.current.greetings||!window.speechSynthesis)return;const voices=window.speechSynthesis.getVoices().filter(voice=>voice.localService&&voice.lang.startsWith('en'));if(voices.length){ownVoice=new SpeechSynthesisUtterance(message);ownVoice.voice=voices[0];ownVoice.rate=.96;ownVoice.volume=.7;window.speechSynthesis.speak(ownVoice);}};
        void request('character:greeting',{index:(serial-1)%5,personal:serial===1}).then(result=>{if(disposed||sequence!==voiceSequence||!active()||!latest.current.voice||!latest.current.greetings)return;if(result.available&&result.audio&&result.audio.length<2800000&&/^data:audio\/wav;base64,[A-Za-z0-9+/]+=*$/.test(result.audio)){ownAudio=new Audio(result.audio);ownAudio.volume=.7;void ownAudio.play().catch(fallback);}else fallback();}).catch(fallback);
      }
    };
    let loading=Promise.resolve();
    // Own the preview loop so a hidden launcher never competes with Minecraft.
    const active=()=>!disposed&&visible&&focused&&!latest.current.paused&&document.visibilityState==='visible';
    const render=()=>{if(viewer&&!disposed)viewer.render();};
    const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;lastFrame=0;};
    const moving=()=>!loadingActive&&!latest.current.reduced&&(latest.current.animation!=='none'||latest.current.rotating||attentionMoving||Math.abs(shape-Number(miniature()))>.002);
    const attention=(delta:number,look?:{lookYaw:number;lookPitch:number})=>{
      if(!home||latest.current.rotating||!viewer?.playerObject?.skin?.head)return;
      const next=gaze.step(latest.current.reduced?0:delta,look);attentionMoving=gaze.moving();
      viewer.playerObject.skin.head.rotation.y=next.yaw;viewer.playerObject.skin.head.rotation.x=next.pitch;
    };
    const animate=(now:number)=>{
      frame=0;if(!active()||!viewer||!moving())return;
      if(!lastFrame||now-lastFrame>=1000/frameRate-1){
        const delta=lastFrame?Math.min((now-lastFrame)/1000,.1):1/frameRate;lastFrame=now;elapsed+=delta;
        if(home)restoreRest();viewer.animation?.update(viewer.playerObject,delta);applyRig(delta);
        viewer.playerWrapper.position.y=latest.current.animation==='float'?Math.sin(elapsed*1.4)*.8:0;
        if(latest.current.rotating&&!viewer.isUserRotating)viewer.playerWrapper.rotation.y+=delta*.3;
        if(home){const state=life.step(delta,latest.current.life&&!latest.current.reduced&&latest.current.animation!=='none',latest.current.greetings),pose=poseBlend.step(lifePose(state),delta),p=viewer.playerObject;
          p.skin.body.rotation.x+=pose.bodyX;p.skin.leftArm.rotation.x+=pose.leftArmX;p.skin.rightArm.rotation.x+=pose.rightArmX;p.skin.leftArm.rotation.z+=pose.leftArmZ;p.skin.rightArm.rotation.z+=pose.rightArmZ;p.skin.leftLeg.rotation.x+=pose.leftLegX;p.skin.rightLeg.rotation.x+=pose.rightLegX;p.position.y+=pose.y;p.rotation.x+=pose.rootX;p.rotation.y+=pose.rootY;p.rotation.z+=pose.rootZ;
          attention(delta,state);if(state.greeting!==greetingSerial){greetingSerial=state.greeting;showGreeting(greetingSerial);}
        }else attention(delta);
        viewer.controls.update();render();
      }
      if(moving())frame=requestAnimationFrame(animate);
    };
    const sync=()=>{
      stop();
      // Keep a still character visible in blurred, background, or unfocused
      // launcher windows. Only the continuous animation loop needs focus.
      if(viewer&&!disposed)render();
      if(active()&&viewer&&moving())frame=requestAnimationFrame(animate);
    };
    const visibility=()=>{if(document.visibilityState!=='visible')quiet();sync();},focus=()=>{focused=true;sync();},blur=()=>{focused=false;quiet();sync();};
    const follow=(event:PointerEvent)=>{
      if(!home||!viewer||!container.current||!active()||event.buttons||latest.current.rotating||latest.current.interactionDisabled)return;
      const bounds=container.current.getBoundingClientRect(),camera=viewer.camera.position;
      const next=playerAttention(event.clientX,event.clientY,bounds,Math.atan2(camera.x,camera.z),viewer.playerWrapper.rotation.y);
      if(!gaze.offer(next))return;life.point();attentionMoving=true;
      if(latest.current.reduced)render();
      else if(!frame)frame=requestAnimationFrame(animate);
    };
    const reset=()=>{if(!viewer)return;viewer.resetCameraPose();viewer.camera.position.set(0,0,48);viewer.controls.target.set(0,0,0);viewer.camera.lookAt(0,0,0);viewer.playerWrapper.rotation.set(0,-Math.PI/9,0);viewer.zoom=props.variant==='studio'?.85:miniature()?.86:.72;render();};
    const apply=()=>{
      if(!viewer||!library)return;const next=latest.current;
      viewer.controls.enableDamping=false; // Direct rotation; static previews need no continuous frame loop.
      viewer.controls.enableRotate=!next.interactionDisabled;viewer.controls.enableZoom=!next.interactionDisabled&&next.variant==='studio';
      const key=next.reduced?'none':next.animation==='float'?'idle':next.animation;
      if(key!==animationKey){
        animationKey=key;
        if(home)restoreRest();
        viewer.animation=key==='none'?null:key==='walk'?new library.WalkingAnimation():key==='sprint'?new library.RunningAnimation():new library.IdleAnimation();
        if(key==='none'||next.animation!=='float')viewer.playerWrapper.position.y=0;
      }
      if(!next.greetings){setGreeting('');quiet();}if(!next.voice)quiet();
      for(const part of ['head','body','leftArm','rightArm','leftLeg','rightLeg'])viewer.playerObject.skin[part].outerLayer.visible=next.layers;
      if(home&&(next.reduced||!active()||!moving())){restoreRest();applyRig(0,true);if(next.reduced)attention(0);}
      sync();
    };
    const load=()=>{
      if(!viewer)return;const sequence=++loadSequence,next=latest.current;loadingActive=true;stop();setStatus('Loading player…');setFailure(false);
      loading=loading.then(async()=>{
        if(disposed||sequence!==loadSequence)return;
        try{if(home)restoreRest();await viewer.loadSkin(next.skin?.preview??defaultPlayer.preview,{model:next.skin?.model==='slim'?'slim':'default'});
          if(disposed||sequence!==loadSequence)return;
          if(next.cosmeticDesign&&next.cosmeticDesign!=='NONE')await viewer.loadCape(cosmeticTexture(next.cosmeticDesign),{backEquipment:next.cosmeticType==='wings'?'elytra':'cape'});else viewer.resetCape();
          if(disposed||sequence!==loadSequence)return;if(home)restoreRest();saveRest();loadingActive=false;apply();setStatus('');
        }catch(error){if(!disposed&&sequence===loadSequence){loadingActive=false;sync();setFailure(true);setStatus(error instanceof Error?error.message:'The skin could not load.');}}
      });
    };
    document.addEventListener('visibilitychange',visibility);window.addEventListener('focus',focus);window.addEventListener('blur',blur);if(home)window.addEventListener('pointermove',follow,{passive:true});
    loadPlayerLibrary().then(value=>{
      if(disposed||!container.current||!canvas.current)return;library=value;
      // Static and background previews must retain their last frame after presentation/resize.
      viewer=new library.SkinViewer({canvas:canvas.current,width:Math.max(1,container.current.clientWidth),height:Math.max(1,container.current.clientHeight),fov:38,zoom:.7,background:null,pixelRatio:Math.min(devicePixelRatio,2),preserveDrawingBuffer:true,renderPaused:true});
      viewer.controls.enableRotate=true;viewer.controls.enableZoom=true;viewer.controls.enablePan=false;viewer.controls.rotateSpeed=.65;viewer.controls.zoomSpeed=.6;viewer.controls.minDistance=25;viewer.controls.maxDistance=95;
      viewer.globalLight.intensity=2.7;viewer.cameraLight.intensity=.75;viewer.controls.addEventListener('change',render);
      controls.current={apply,sync,load:()=>{void load();},reset,play:action=>{life.play(action);sync();}};reset();latest.current.onResetRef?.(reset);
      greet.current=()=>{if(!active()||latest.current.interactionDisabled)return;if(latest.current.onGreetingRequest){latest.current.onGreetingRequest();return;}if(!latest.current.greetings)return;if(life.greet()){greetingSerial++;showGreeting(greetingSerial);sync();}};
      const fit=()=>{if(container.current&&!disposed){viewer.renderer.setPixelRatio(Math.min(devicePixelRatio,2));viewer.setSize(Math.max(1,container.current.clientWidth),Math.max(1,container.current.clientHeight));render();}};
      resize=new ResizeObserver(fit);resize.observe(container.current);
      intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});intersection.observe(container.current);
      void load();
    }).catch(error=>{if(!disposed){setFailure(true);setStatus(error instanceof Error?error.message:'The player preview is unavailable.');}});
    return()=>{disposed=true;stop();quiet();if(greetingTimer)clearTimeout(greetingTimer);greet.current=()=>{};document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',focus);window.removeEventListener('blur',blur);window.removeEventListener('pointermove',follow);resize?.disconnect();intersection?.disconnect();viewer?.controls.removeEventListener('change',render);viewer?.dispose();controls.current=undefined;};
  },[props.variant]);
  useEffect(()=>controls.current?.load(),[props.skin?.id,props.skin?.preview,props.skin?.model,props.cosmeticDesign,props.cosmeticType]);
  useEffect(()=>controls.current?.apply(),[props.animation,props.rotating,props.layers,props.interactionDisabled,props.miniModel,reduced,behavior.life,behavior.greetings,behavior.voice]);
  useEffect(()=>controls.current?.sync(),[props.paused]);
  useEffect(()=>{if(props.action&&['rest','look','wave','walk','crouch','sit','run','fly','stretch','dance','jump','spin'].includes(props.action.type))controls.current?.play(props.action.type as PlayerAction);},[props.action]);
  useEffect(()=>{if(props.greetingOverride!==undefined)setGreeting(props.greetingOverride.slice(0,220));},[props.greetingOverride]);
  const down=useRef<{x:number;y:number}|undefined>(undefined);
  return <div className={`player-stage ${props.variant==='home'?'home-player-stage':''}`} ref={container}><div className="studio-light"/><div className="studio-floor"/><div className="player-shadow"/><canvas ref={canvas} aria-label="Interactive 3D Minecraft player" style={props.interactionDisabled?{pointerEvents:'none'}:undefined} onWheel={e=>e.stopPropagation()} onPointerDown={e=>{down.current={x:e.clientX,y:e.clientY};}} onPointerUp={e=>{const start=down.current;down.current=undefined;if((props.variant==='home'||props.variant==='companion')&&start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<5)greet.current();}} onPointerCancel={()=>{down.current=undefined;}}/>{props.variant==='home'&&<><div className={`player-greeting ${greeting?'visible':''}`} role="status">{greeting}</div>{behavior.greetings&&<button type="button" className="player-greet" disabled={!!props.interactionDisabled} onClick={()=>greet.current()} aria-label="Greet your character">Say hello</button>}</>}{status&&<div className="player-loading">{failure?<Empty title="Player preview unavailable" description={status}/>:<Spinner label={status}/>}</div>}</div>;
}
