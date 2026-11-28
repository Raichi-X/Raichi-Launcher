export const profileCopyGroups = [
  'mods', 'configs', 'resourcepacks', 'shaderpacks', 'options',
  'saves', 'servers', 'screenshots', 'schematics', 'launch',
] as const;

export type ProfileCopyGroup = typeof profileCopyGroups[number];

export const defaultProfileCopyGroups: readonly ProfileCopyGroup[] = [
  'mods', 'resourcepacks', 'shaderpacks', 'options', 'launch',
];

export interface ProfileDuplicationInput {
  profileId: string;
  name: string;
  groups: ProfileCopyGroup[];
  controls?: 'shared'|'independent';
  playstyleParentId?:string;
}

export interface ProfileDuplicationReview {
  ticket: string;
  name: string;
  version: string;
  loader: string;
  source: string;
  destination: string;
  groups: ProfileCopyGroup[];
  controls: 'shared'|'independent';
  files: number;
  bytes: number;
  worlds: number;
}
