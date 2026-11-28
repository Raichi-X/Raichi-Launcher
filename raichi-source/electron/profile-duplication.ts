import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Profile } from '../src/shared/contracts';
import { profileCopyGroups, type ProfileCopyGroup, type ProfileDuplicationInput, type ProfileDuplicationReview } from '../src/shared/profile-duplication';
import { copyDirectorySnapshot, directoriesOverlap, directoryAbsent, holdDirectoryWorlds, inspectCopyFile, inspectDirectory, sameDirectorySnapshot, type DirectorySnapshot } from './directory-copy';
import { safeDirectory } from './game/files';
import { inheritedMinecraftOptions } from './game/shared-controls';
import { moveRecoveryItem } from './recovery-move';
import type { Repository } from './repository';

const groupEntries: Record<ProfileCopyGroup, readonly string[]> = {
  mods: ['mods'],
  configs: ['config', 'defaultconfigs', 'kubejs', 'scripts'],
  resourcepacks: ['resourcepacks'],
  shaderpacks: ['shaderpacks'],
  options: ['options.txt', 'optionsof.txt', 'optionsshaders.txt'],
  saves: ['saves'],
  servers: ['servers.dat', 'servers.dat_old'],
  screenshots: ['screenshots'],
  schematics: ['schematics'],
  launch: [],
};

type Review = {
  view: ProfileDuplicationReview;
  source: Profile;
  copyId: string;
  playstyleParentId?:string;
  snapshot?: DirectorySnapshot;
  expires: number;
  busy: boolean;
};

type Options = {
  now?: () => number;
  move?: typeof moveRecoveryItem;
  worldLease?: Parameters<typeof holdDirectoryWorlds>[1];
};

function checkedInput(input: ProfileDuplicationInput) {
  if (typeof input?.profileId !== 'string' || !input.profileId || input.profileId.length > 100) {
    throw Error('Choose an existing Minecraft profile.');
  }
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80 || /[\x00-\x1f\x7f]/.test(input.name)) {
    throw Error('Enter a profile name of up to 80 characters.');
  }
  if (!Array.isArray(input.groups) || input.groups.length > profileCopyGroups.length || new Set(input.groups).size !== input.groups.length || input.groups.some(group => !profileCopyGroups.includes(group))) {
    throw Error('Choose which profile content to copy.');
  }
  if(input.controls!==undefined&&input.controls!=='shared'&&input.controls!=='independent')throw Error('Choose how the copy uses keybinds.');
  if(input.playstyleParentId!==undefined&&(typeof input.playstyleParentId!=='string'||!input.playstyleParentId||input.playstyleParentId.length>100))throw Error('Choose a Playstyle profile.');
  return { profileId: input.profileId, name: input.name.trim(), groups: [...input.groups], controls: input.controls??'independent',playstyleParentId:input.playstyleParentId };
}

async function inspectSelected(root: string, groups: ProfileCopyGroup[]) {
  if (await directoryAbsent(root)) return;
  const selected = new Set(groups.flatMap(group => groupEntries[group]));
  const excluded = (await fs.readdir(root)).map(name => name.toLowerCase()).filter(name => !selected.has(name));
  const snapshot = await inspectDirectory(root, excluded);
  for (const row of snapshot.rows) {
    const top = row.path.split('/', 1)[0].toLowerCase();
    // A new top-level item can appear between enumeration and snapshotting.
    if (!selected.has(top)) throw Error('The source profile changed during review. Try again when it is idle.');
  }
  return snapshot;
}

/** Keeps an existing profile ID and leaves the active game's files untouched. */
export async function separateProfileForLaunch(repository: Repository, source: Profile, running: Profile) {
  const destination = repository.privateProfilePath(source);
  await repository.assertPrivateGameDirectoryAvailable(destination, source.id);
  if (!await directoryAbsent(destination)) throw Error('This profile’s separate folder already exists. Its files were preserved.');
  const parent = await safeDirectory(path.dirname(destination));
  const stage = path.join(parent, '.raichi-separated-' + randomUUID());
  const sameGame = source.version === running.version && source.loader === running.loader;
  const groups: ProfileCopyGroup[] = ['resourcepacks', 'shaderpacks', 'schematics', 'servers'];
  if (sameGame) groups.push('mods', 'configs', 'options');
  const snapshot = await inspectSelected(source.gameDirectory, groups);
  await fs.mkdir(stage);
  let recovery = stage;
  try {
    if (snapshot) await copyDirectorySnapshot(snapshot, stage, true);
    if (!sameGame) {
      const options = await inspectCopyFile(path.join(source.gameDirectory, 'options.txt'));
      const controls = options && inheritedMinecraftOptions(running, source, options.bytes.toString('utf8'), false);
      if (controls) await fs.writeFile(path.join(stage, 'options.txt'), controls, {flag:'wx'});
    }
    const identity = await fs.lstat(stage, {bigint:true});
    await moveRecoveryItem(stage, destination);
    recovery = destination;
    return await repository.registerSeparatedProfile(source, destination, identity);
  } catch (error) {
    throw Error(`${error instanceof Error ? error.message : 'The separate folder could not be prepared.'} The original profile was kept. Recovery files are at ${recovery}.`);
  }
}

function sameSource(before: DirectorySnapshot | undefined, current: DirectorySnapshot | undefined) {
  return before && current ? sameDirectorySnapshot(before, current) : before === current;
}

function sourceWorlds(snapshot: DirectorySnapshot) {
  return {...snapshot, rows: snapshot.rows.filter(row => row.path.toLowerCase().startsWith('saves/'))};
}

export class ProfileDuplicationService {
  private readonly reviews = new Map<string, Review>();
  private readonly now: () => number;
  private readonly move: typeof moveRecoveryItem;

  constructor(
    private readonly repository: Repository,
    private readonly guard: <T>(operation: () => Promise<T>,source?:Profile) => Promise<T>,
    private readonly options: Options = {},
  ) {
    this.now = options.now ?? Date.now;
    this.move = options.move ?? moveRecoveryItem;
  }

  async review(input: ProfileDuplicationInput): Promise<ProfileDuplicationReview> {
    const {profileId, name, groups, controls,playstyleParentId} = checkedInput(input);
    const candidate=structuredClone(this.repository.profile(profileId));
    return this.guard(async () => {
      for (const [ticket, review] of this.reviews) {
        if (review.expires < this.now() && !review.busy) this.reviews.delete(ticket);
      }
      if (this.reviews.size >= 8) throw Error('Close an older duplication review first.');

      const source = structuredClone(this.repository.profile(profileId));
      this.repository.assertDuplicationSource(candidate);
      if(playstyleParentId!==undefined)this.repository.playstyleParent(playstyleParentId,source);
      const copyId = randomUUID();
      const destination = this.repository.privateProfilePath({...source, id: copyId});
      await this.assertDestination(source, destination);
      const snapshot = await inspectSelected(source.gameDirectory, groups);
      const lease = snapshot && await holdDirectoryWorlds(sourceWorlds(snapshot), this.options.worldLease);
      try {
        lease?.assertHeld();
        if (!sameSource(snapshot, await inspectSelected(source.gameDirectory, groups))) {
          throw Error('The source profile changed during review. Try again when it is idle.');
        }
        const view: ProfileDuplicationReview = {
          ticket: randomUUID(), name, version: source.version, loader: source.loader,
          source: source.gameDirectory, destination, groups, controls,
          files: snapshot?.files ?? 0, bytes: snapshot?.bytes ?? 0, worlds: lease?.count ?? 0,
        };
        this.reviews.set(view.ticket, {view, source, copyId, playstyleParentId,snapshot, expires: this.now() + 600_000, busy: false});
        return structuredClone(view);
      } finally {
        await lease?.release();
      }
    },candidate);
  }

  async apply(input: {ticket: string}): Promise<Profile> {
    const review = this.reviews.get(input?.ticket);
    if (!review || review.expires < this.now()) throw Error('This duplication review expired. Open a new review.');
    if (review.busy) throw Error('This profile copy is already running.');
    review.busy = true;
    try {
      return await this.guard(() => this.commit(review),review.source);
    } finally {
      review.busy = false;
    }
  }

  release(input: {ticket: string}) {
    const review = this.reviews.get(input?.ticket);
    if (review?.busy) throw Error('Wait for the profile copy to finish.');
    this.reviews.delete(input?.ticket);
  }

  private async assertDestination(source: Profile, destination: string) {
    if (directoriesOverlap(source.gameDirectory, destination)) throw Error('Choose a separate Minecraft profile folder.');
    await this.repository.assertPrivateGameDirectoryAvailable(destination);
    if (!await directoryAbsent(destination)) throw Error('The copy destination already exists. Its files were preserved.');
  }

  private async commit(review: Review) {
    const {view, source, copyId, snapshot} = review;
    const {destination} = view;
    if (review.expires < this.now()) throw Error('This duplication review expired. Open a new review.');
    this.repository.assertDuplicationSource(source);
    await this.assertDestination(source, destination);
    const lease = snapshot && await holdDirectoryWorlds(sourceWorlds(snapshot), this.options.worldLease);
    let stage: string | undefined;
    let published = false;
    try {
      lease?.assertHeld();
      if (!sameSource(snapshot, await inspectSelected(source.gameDirectory, view.groups))) {
        throw Error('The source profile changed after review. Open a new review.');
      }
      const parent = await safeDirectory(path.dirname(destination));
      const candidate = path.join(parent, '.raichi-duplicate-' + randomUUID());
      await fs.mkdir(candidate);
      stage = candidate;
      if (snapshot) await copyDirectorySnapshot(snapshot, stage, true);
      lease?.assertHeld();
      if (!sameSource(snapshot, await inspectSelected(source.gameDirectory, view.groups))) {
        throw Error('The source profile changed during copying. Open a new review.');
      }
      this.repository.assertDuplicationSource(source);
      const identity = await fs.lstat(stage, {bigint: true});
      await this.move(stage, destination);
      published = true;
      const result = await this.repository.registerDuplicatedProfile({
        source, copyId, name: view.name, copyLaunch: view.groups.includes('launch'), identity, independentControls:view.controls==='independent',playstyleParentId:review.playstyleParentId,
      });
      this.reviews.delete(view.ticket);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The profile copy could not finish.';
      if (!stage) throw error;
      this.reviews.delete(view.ticket);
      const retained = published || await directoryAbsent(stage).catch(() => false) ? destination : stage;
      throw Error(`${message} Check the recovery copy at ${retained}. The original profile was kept.`);
    } finally {
      await lease?.release();
    }
  }
}
