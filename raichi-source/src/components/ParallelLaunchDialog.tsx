import {useId,useState} from 'react';
import {Gamepad2,Play} from 'lucide-react';
import {Button,Dialog,DialogDismiss,Toggle} from './ui';
import {VersionSwitchDialog} from './VersionSwitchDialog';
import {actions,request,RequestError} from '../state/workspace';
import {shouldReviewLaunchMods} from '../shared/mod-review';
import {playerName} from '../shared/player-identity';
import type {GameSession,Profile} from '../shared/contracts';

const folderKey=(value:string)=>value.replace(/\\/g,'/').replace(/\/+$/,'').normalize('NFC').toLowerCase();
export const sessionIsActive=(session:GameSession)=>!['failed','exited','canceled'].includes(session.state);
export function folderInUse(profile:Profile,profiles:readonly Profile[],sessions:readonly GameSession[]){
  const target=folderKey(profile.gameDirectory);
  return sessions.some(session=>{
    if(!sessionIsActive(session))return false;
    if(session.profileId===profile.id)return true;
    const row=profiles.find(profile=>profile.id===session.profileId);
    if(!row)return false;
    const used=folderKey(row.gameDirectory);
    return used===target||used.startsWith(target+'/')||target.startsWith(used+'/');
  });
}

export function ParallelLaunchDialog({current,profiles,sessions,onClose}:{current:Profile;profiles:Profile[];sessions:GameSession[];onClose:()=>void}){
  const eligible=profiles.filter(profile=>profile.playstyle?.recipe?.state!=='pending');
  const available=eligible.filter(profile=>!folderInUse(profile,profiles,sessions));
  const namesInUse=new Set(sessions.filter(sessionIsActive).map(session=>session.playerName?.toLowerCase()).filter(Boolean));
  const availableName=(value:string|undefined)=>value&&!namesInUse.has(value.toLowerCase())?value:'';
  const initial=available[0]??eligible.find(profile=>profile.id!==current.id)??eligible[0];
  const [selected,setSelected]=useState(initial?.id??current.id);
  const [fresh,setFresh]=useState(false);
  const [name,setName]=useState(()=>availableName(initial?.launch?.playerName));
  const [share,setShare]=useState(true);
  const [error,setError]=useState('');
  const [working,setWorking]=useState(false);
  const [created,setCreated]=useState<Profile>();
  const [review,setReview]=useState<{target:Profile;name:string}>();
  const identitiesId=useId();
  const choices=created&&!eligible.some(profile=>profile.id===created.id)?[...eligible,created]:eligible;
  const source=choices.find(profile=>profile.id===selected)??current;
  const running=sessions.some(session=>session.profileId===source.id&&sessionIsActive(session));
  const sharedInUse=!running&&folderInUse(source,profiles,sessions);
  const separate=fresh||running;
  const valid=playerName(name);
  const repeated=Boolean(valid&&namesInUse.has(valid.toLowerCase()));
  const identities=[...new Set(profiles.flatMap(profile=>availableName(playerName(profile.launch?.playerName))||[]))];

  function choose(profile:Profile){
    setSelected(profile.id);
    setFresh(false);
    setName(availableName(profile.launch?.playerName));
    setError('');
  }
  async function launch(target:Profile,name:string){
    try{await request('launch:start',{profileId:target.id,mode:'local',playerName:name});}
    catch(cause){
      if(cause instanceof RequestError&&cause.code==='GAME_FOLDER_BUSY'){
        setReview(undefined);setSelected(target.id);
        setError('The folder was occupied during startup. Try this profile again or choose another existing profile.');return;
      }
      if(cause instanceof RequestError&&cause.code==='LOCAL_PLAYER_BUSY'){
        setReview(undefined);setName('');setError('That name became active. Choose another local player name.');return;
      }
      throw cause;
    }
    actions.toast(`Starting ${target.name} as ${name}`);
    onClose();
  }
  async function start(){
    if(!valid||repeated||working||!choices.length)return;
    setWorking(true);
    setError('');
    try{
      let target=source;
      if(separate){
        target=await request('launch:createAlternate',{profileId:source.id,playerName:valid,shareKeybinds:share});
        setCreated(target);
        setSelected(target.id);
        setFresh(false);
        await actions.refresh();
      }else{
        target=await request('launch:prepareExisting',{profileId:target.id});
        if(target.gameDirectory!==source.gameDirectory)await actions.refresh();
        if(target.loader.toLowerCase()!=='vanilla'){
          const check=await request('content:launchCheck',{profileId:target.id});
          if(shouldReviewLaunchMods(target,check,choices)){setReview({target,name:valid});return;}
        }
      }
      await launch(target,valid);
    }catch(cause){setError(cause instanceof Error?cause.message:'Minecraft could not start.');}
    finally{setWorking(false);}
  }

  if(review)return <VersionSwitchDialog profile={review.target} preflight onClose={()=>setReview(undefined)} onContinue={()=>launch(review.target,review.name)}/>;
  return <Dialog title="Play another profile" busy={working} onClose={onClose} footer={<>
    <DialogDismiss disabled={working}>Cancel</DialogDismiss>
    <Button variant="primary" disabled={working||!valid||repeated||!choices.length} onClick={start}><Play size={17}/>{working?'Getting ready…':separate?'Create and play':'Play profile'}</Button>
  </>}>
    <div className="parallel-launch">
      <p className="muted">Start another Java game while your current game stays open.</p>
      <label className="field-label">Profile<select value={choices.length?source.id:''} disabled={working||!choices.length} onChange={event=>{
        const profile=choices.find(row=>row.id===event.target.value);
        if(profile)choose(profile);
      }}>
        {choices.map(profile=><option key={profile.id} value={profile.id}>{profile.name} · {profile.version} · {profile.loader}{folderInUse(profile,choices,sessions)?' · folder in use':''}</option>)}
      </select></label>
      {!choices.length&&<p className="muted small">Finish installing a profile’s preset before using it here.</p>}
      {running?<div className="inline-info"><Gamepad2 size={19}/><span>This profile is already playing. Choose another existing profile here, or use Create and play for a new profile.</span></div>:
        <Toggle label="Create a separate setup" description="Keep this profile and start a new instance for this player name." value={fresh} disabled={working} onChange={value=>{setFresh(value);setName(value?'':availableName(source.launch?.playerName));}}/>}
      {sharedInUse&&!fresh&&<p className="inline-info">This profile shares the running game’s folder. Play profile gives this profile its own folder and keeps the original worlds in the shared folder.</p>}
      <label className="field-label">Local player name<input value={name} maxLength={16} autoFocus disabled={working} list={identitiesId} onChange={event=>setName(event.target.value)} placeholder="Choose or type a name"/></label>
      <datalist id={identitiesId}>{identities.map(identity=><option key={identity} value={identity}/>)}</datalist>
      {repeated&&<p className="setup-error" role="alert">That player name is already running. Choose a different name for the alt.</p>}
      {separate&&<>
        <Toggle label="Use my shared keybinds" description="Start with your saved Raichi controls." value={share} disabled={working} onChange={setShare}/>
        <p className="muted small">The new setup starts with its own saves, mods and packs. Installed Minecraft files are reused.</p>
      </>}
      {error&&<p className="setup-error" role="alert">{error}</p>}
    </div>
  </Dialog>;
}
