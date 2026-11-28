import type {Profile} from '../shared/contracts';
import {LaunchControl} from '../pages/Launch';
import '../styles/world-quick-play.css';
/** Reuses the normal player-name and shared-content preflight instead of a second launch workflow. */
export function WorldQuickPlayDialog({profile,worldId,worldName,onClose}:{profile:Profile;worldId:string;worldName:string;onClose:()=>void}){
 return <LaunchControl profile={profile} worldId={worldId} worldName={worldName} initiallyOpen hideControls onDialogClosed={onClose}/>;
}
