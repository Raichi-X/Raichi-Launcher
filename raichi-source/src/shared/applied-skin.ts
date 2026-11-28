/** Match a reply to both its profile and the folder currently bound to it. */
export function appliedSkinBinding(profile:{id:string;gameDirectory:string}){
 return `${profile.id}:${profile.gameDirectory.replace(/\\/g,'/').replace(/\/+$/,'').toLowerCase()}`;
}
