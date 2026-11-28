export interface MinecraftAccount {id:string;uuid:string;username:string;skinUrl?:string;model:'classic'|'slim';lastVerified:string;expiresAt:string;state:'ready'|'reauth-required'}
export interface AccountCatalog {accounts:MinecraftAccount[];selectedId?:string;configured:boolean;secureStorage:boolean}
export interface AccountChallenge {id:string;userCode:string;verificationUri:string;expiresAt:string;intervalSeconds:number}
export type AccountPoll={state:'pending';nextPollAt:string}|{state:'complete';account:MinecraftAccount};
