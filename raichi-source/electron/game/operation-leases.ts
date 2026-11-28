import {gameDirectoryKey,gameDirectoryKeysOverlap} from './files';
import {LaunchConflict} from '../../src/shared/launch-conflict';
export type LaunchReservation=()=>void;

/** Shared controls may synchronize options.txt across profiles during launch/exit. */
export class LaunchWriteGate {
  private reservations=new Map<string,LaunchReservation>();
  private writing:symbol|undefined;
  constructor(private anyGameBusy:()=>boolean){}
  private key(directory:string){return gameDirectoryKey(directory);}
  pending(directory:string){const key=this.key(directory);return [...this.reservations.keys()].some(held=>gameDirectoryKeysOverlap(held,key));}
  anyPending(){return this.reservations.size>0;}
  globalBusy(){return Boolean(this.writing);}
  canSyncBeforeLaunch(owner:LaunchReservation){return !this.writing&&!this.anyGameBusy()&&this.reservations.size===1&&[...this.reservations.values()][0]===owner;}
  assertChange(directory:string,lease?:symbol){
    if(this.pending(directory)||this.writing&&this.writing!==lease)throw new Error('Finish the current shared Minecraft settings change or game preparation before changing files.');
  }
  reserve(directory:string){
    if(this.writing)throw new Error('Wait for shared Minecraft settings changes to finish before launching Minecraft.');
    const key=this.key(directory);
    if(this.pending(key))throw new LaunchConflict('GAME_FOLDER_BUSY','This Minecraft folder is already preparing to launch.');
    let released=false;const release=()=>{if(!released){released=true;if(this.reservations.get(key)===release)this.reservations.delete(key);}};
    this.reservations.set(key,release);return release;
  }
  async sharedOptions<T>(operation:(lease:symbol)=>Promise<T>,owner?:LaunchReservation):Promise<T>{
    const ownsOnlyReservation=owner!==undefined&&this.reservations.size===1&&[...this.reservations.values()][0]===owner;
    if(this.writing||this.anyPending()&&!ownsOnlyReservation||owner!==undefined&&!ownsOnlyReservation||this.anyGameBusy())throw new Error('Close Minecraft or finish its preparation before changing shared settings.');
    this.writing=Symbol('shared-settings');
    try{return await operation(this.writing);}finally{this.writing=undefined;}
  }
}
