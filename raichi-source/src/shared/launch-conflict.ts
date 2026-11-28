export type LaunchConflictCode='GAME_FOLDER_BUSY'|'LOCAL_PLAYER_BUSY';

export class LaunchConflict extends Error {
  constructor(readonly code:LaunchConflictCode,message:string){super(message);}
}
