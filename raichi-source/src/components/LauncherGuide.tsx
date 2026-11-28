import {useState} from 'react';
import {ArrowLeft, ArrowRight, Blocks, Compass, Gamepad2, Layers, Shirt, Sparkles} from 'lucide-react';
import {Button, Dialog, DialogDismiss} from './ui';

const steps = [
  {title:'Welcome to Raichi', location:'Home', detail:'Home is where you pick a Minecraft profile and press Play. Use the edition switch at the top to move between Java and Bedrock.', icon:Sparkles},
  {title:'Set up the way you play', location:'Profiles', detail:'Choose a Minecraft version and loader to create a profile with its own game folder. Use Playstyles for different setups, or reopen Raichi to play another profile while the first game runs.', icon:Layers},
  {title:'Find mods and packs', location:'Discover', detail:'Browse downloads for the version and loader you’re using. You can also drop files you already have onto a profile’s Mods, Resource packs or Shaders tab.', icon:Compass},
  {title:'Make the in-game HUD yours', location:'Java Home → Raichi Client', detail:'Enable Raichi Client for a supported Java profile. In game, press F9 to open its controls and customize the HUD.', icon:Gamepad2},
  {title:'Apply your Java skin', location:'Skin Studio', detail:'Import a skin, preview it on your character, and choose where to apply it. Raichi uses your saved selection when you launch a supported profile.', icon:Shirt},
  {title:'Play Minecraft for Windows', location:'Bedrock Home → Play Bedrock', detail:'Open the installed Windows game directly from Raichi. Use the Bedrock tabs to browse your worlds, add-ons, skins and saved servers.', icon:Blocks},
  {title:'Meet your local companion', location:'Sparkles icon in the top bar', detail:'Open the companion to chat with your character. Both local AI models come with the Windows installer.', icon:Sparkles},
] as const;

export function LauncherGuide({onClose}:{onClose:()=>void}){
  const [index,setIndex]=useState(0);
  const {title,location,detail,icon:Icon}=steps[index];
  const last=index===steps.length-1;
  return <Dialog title="Raichi walkthrough" onClose={onClose} className="launcher-walkthrough" footer={
    <div className="launcher-guide-actions">
      <DialogDismiss variant="quiet">Skip</DialogDismiss>
      <div>
        <Button disabled={index===0} onClick={()=>setIndex(index-1)}><ArrowLeft size={16}/>Back</Button>
        {last?<DialogDismiss variant="primary">Finish</DialogDismiss>:<Button variant="primary" onClick={()=>setIndex(index+1)}>Next<ArrowRight size={16}/></Button>}
      </div>
    </div>
  }>
    <div className="launcher-guide">
      <div className="launcher-guide-progress">
        <span>Step {index+1} of {steps.length}</span>
        <progress aria-label="Walkthrough progress" value={index+1} max={steps.length}/>
      </div>
      <section className="launcher-guide-step" key={index} aria-live="polite">
        <div className="launcher-guide-icon"><Icon size={34} strokeWidth={1.5} aria-hidden="true"/></div>
        <div><h3>{title}</h3><p>{detail}</p><span className="launcher-guide-location">{location}</span></div>
      </section>
    </div>
  </Dialog>;
}
