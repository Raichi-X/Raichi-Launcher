/** Group identifiers describe launcher metadata, never game folders or paths. */
export interface ProfileGroup {id:string;name:string;default?:boolean}
export interface ProfileGroupCatalog {revision:number;groups:ProfileGroup[];memberships:Record<string,string>}
export interface ProfileGroupMoveInput {profileIds:string[];groupId:string;expectedRevision?:number}
export interface ProfileGroupReorderInput {ids:string[];expectedRevision?:number}
