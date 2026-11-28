import path from 'node:path';
import type {Stats} from 'node:fs';
import type {Profile} from '../../src/shared/contracts';
import type {Repository} from '../repository';
import {resolveSavedWorld,plainWorldPath} from '../world-paths';
import {WORLD_IMPORT_LIMITS} from '../world-import';
import {acquireWorldSnapshotLease,type WorldLease} from '../world-lock';
import {quickPlayWorldId} from './quick-play';
type Identity=Pick<Stats,'dev'|'ino'|'size'|'mtimeMs'|'ctimeMs'>;
type WorldRepository=Pick<Repository,'profile'|'contentFolder'>;
type LeaseFactory=(world:string)=>Promise<WorldLease>;
export interface BoundQuickPlayWorld {profileId:string;version:string;loader:string;gameDirectory:string;savesDirectory:string;worldDirectory:string;worldId:string;worldIdentity:Identity;levelIdentity:Identity}
const same=(a:string,b:string)=>path.resolve(a).normalize('NFC').toLowerCase()===path.resolve(b).normalize('NFC').toLowerCase();
const identity=(value:Identity):Identity=>({dev:value.dev,ino:value.ino,size:value.size,mtimeMs:value.mtimeMs,ctimeMs:value.ctimeMs});
const equal=(a:Identity,b:Identity)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
async function current(repository:WorldRepository,profile:Pick<Profile,'id'|'version'|'loader'|'gameDirectory'>,worldId:string){
 const live=repository.profile(profile.id),target=resolveSavedWorld(repository,profile.id,quickPlayWorldId(worldId));
 if(live.version!==profile.version||live.loader!==profile.loader||!same(target.game,profile.gameDirectory))throw Error('This profile changed while preparing its selected world. Open Play again.');
 const world=await plainWorldPath(target.world),level=await plainWorldPath(path.join(target.world,'level.dat'));if(!world.isDirectory()||!level.isFile()||level.size<1||level.size>WORLD_IMPORT_LIMITS.levelBytes)throw Error('Choose a regular saved world with a nonempty level.dat file.');return{target,world,level};
}
/** Initial short lock check freezes target identity; no lease is kept across downloads or user hooks. */
export async function captureQuickPlayWorld(repository:WorldRepository,profile:Profile,worldId:string,signal?:AbortSignal,lease:LeaseFactory=acquireWorldSnapshotLease):Promise<BoundQuickPlayWorld>{
 signal?.throwIfAborted();const frozen=structuredClone(profile),first=await current(repository,frozen,worldId),held=await lease(first.target.world);
 try{held.assertHeld();signal?.throwIfAborted();const second=await current(repository,frozen,worldId);if(!equal(first.world,second.world)||!equal(first.level,second.level))throw Error('This world changed while checking direct play. Open Play again.');return{profileId:frozen.id,version:frozen.version,loader:frozen.loader,gameDirectory:first.target.game,savesDirectory:first.target.saves,worldDirectory:first.target.world,worldId,worldIdentity:identity(second.world),levelIdentity:identity(second.level)};}finally{await held.release();}
}
export async function assertQuickPlayWorld(repository:WorldRepository,bound:BoundQuickPlayWorld){
 const value=await current(repository,{id:bound.profileId,version:bound.version,loader:bound.loader,gameDirectory:bound.gameDirectory},bound.worldId);
 if(!same(value.target.world,bound.worldDirectory)||!same(value.target.saves,bound.savesDirectory)||!equal(value.world,bound.worldIdentity)||!equal(value.level,bound.levelIdentity))throw Error('The selected world changed while Minecraft was preparing. Open Play again to use its current state.');
}
/** Acquire only immediately before spawn. The caller releases before Minecraft takes its own world lock. */
export async function prepareQuickPlayWorld(repository:WorldRepository,bound:BoundQuickPlayWorld,signal:AbortSignal,lease:LeaseFactory=acquireWorldSnapshotLease):Promise<WorldLease>{
 signal.throwIfAborted();await assertQuickPlayWorld(repository,bound);const held=await lease(bound.worldDirectory);
 try{held.assertHeld();signal.throwIfAborted();await assertQuickPlayWorld(repository,bound);held.assertHeld();return held;}catch(error){await held.release();throw error;}
}
