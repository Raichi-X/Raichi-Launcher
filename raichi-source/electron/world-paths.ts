import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {Repository} from './repository';
export function savedWorldName(value:unknown):asserts value is string{
 if(typeof value!=='string'||!value||value.length>180||value==='.'||value==='..'||/[\\/\x00-\x1f\x7f:<>"|?*\ufffd]/.test(value)||/[. ]$/.test(value)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value))throw Error('Choose a valid saved world folder name.');
}
/** Shared profile-world root resolution; renderer IDs are direct child names, never local paths. */
export function resolveSavedWorld(repository:Pick<Repository,'profile'|'contentFolder'>,profileId:string,worldId:string){
 if(typeof profileId!=='string'||!profileId||profileId.length>100)throw Error('Choose a valid game profile.');savedWorldName(worldId);
 const game=path.resolve(repository.profile(profileId).gameDirectory),saves=path.resolve(repository.contentFolder(profileId,'saves')),world=path.resolve(saves,worldId);
 if(path.dirname(world)!==saves||world===saves)throw Error('Choose a world inside this profile.');return{game,saves,world};
}
export async function plainWorldPath(file:string){
 if(typeof file!=='string'||!path.isAbsolute(file)||file.length>4096||/[\x00-\x1f]/.test(file))throw Error('Choose a regular absolute world path.');const absolute=path.resolve(file),root=path.parse(absolute).root;let current=root,last=await fs.lstat(root);
 for(const part of absolute.slice(root.length).split(path.sep).filter(Boolean)){current=path.join(current,part);last=await fs.lstat(current);if(last.isSymbolicLink()||current!==absolute&&!last.isDirectory())throw Error('World operations do not follow links or junctions.');}return last;
}
