import type { MinecraftVersion } from './contracts';

/** Art is bundled with the launcher so cards work offline and never depend on hotlinking. */
export interface VersionArtwork {
  key: string;
  /** Minecraft update/drop name shown on version and recent-profile cards. */
  title: string;
  /** Broad game line (for example 1.21 or 26.2), shown separately from the exact version. */
  series: string;
  image?: string;
}

const family: Record<string, VersionArtwork> = {
  'tricky-trials': { key: 'tricky-trials', series: '1.21', title: 'Tricky Trials', image: '/art/versions/tricky-trials.svg' },
  'bundles-bravery': { key: 'bundles-bravery', series: '1.21', title: 'Bundles of Bravery', image: '/art/versions/bundles-bravery.svg' },
  'garden-awakens': { key: 'garden-awakens', series: '1.21', title: 'The Garden Awakens', image: '/art/versions/garden-awakens.svg' },
  'spring-to-life': { key: 'spring-to-life', series: '1.21', title: 'Spring to Life', image: '/art/versions/spring-to-life.svg' },
  'chase-the-skies': { key: 'chase-the-skies', series: '1.21', title: 'Chase the Skies', image: '/art/versions/chase-the-skies.svg' },
  'copper-age': { key: 'copper-age', series: '1.21', title: 'The Copper Age', image: '/art/versions/copper-age.svg' },
  'mounts-of-mayhem': { key: 'mounts-of-mayhem', series: '1.21', title: 'Mounts of Mayhem', image: '/art/versions/mounts-of-mayhem.svg' },
  'tiny-takeover': { key: 'tiny-takeover', series: '26.1', title: 'Tiny Takeover', image: '/art/versions/tiny-takeover.svg' },
  'chaos-cubed': { key: 'chaos-cubed', series: '26.2', title: 'Chaos Cubed', image: '/art/versions/chaos-cubed.svg' },
  'wilderness-bound': { key: 'wilderness-bound', series: '26.3', title: 'Wilderness Bound', image: '/art/versions/wilderness-bound.svg' },
  'ice-caves-snapshot': { key: 'ice-caves-snapshot', series: '26.4', title: 'Ice Caves', image: '/art/versions/ice-caves-snapshot.svg' },
  'armored-paws': { key: 'armored-paws', series: '1.20', title: 'Armored Paws', image: '/art/versions/armored-paws.svg' },
  'nether-update': { key: 'nether-update', series: '1.16', title: 'Nether Update', image: '/art/versions/nether-update.svg' },
  'village-pillage': { key: 'village-pillage', series: '1.14', title: 'Village & Pillage', image: '/art/versions/village-pillage.svg' },
  'buzzy-bees': { key: 'buzzy-bees', series: '1.15', title: 'Buzzy Bees', image: '/art/versions/buzzy-bees.svg' },
  'aquatic': { key: 'aquatic', series: '1.13', title: 'Update Aquatic', image: '/art/versions/aquatic.svg' },
  'caves-cliffs': { key: 'caves-cliffs', series: '1.17', title: 'Caves & Cliffs', image: '/art/versions/caves-cliffs-1.svg' },
  'caves-cliffs-2': { key: 'caves-cliffs-2', series: '1.18', title: 'Caves & Cliffs: Part II', image: '/art/versions/caves-cliffs-2.svg' },
  'wild-update': { key: 'wild-update', series: '1.19', title: 'The Wild Update', image: '/art/versions/wild-update.svg' },
  'trails-tales': { key: 'trails-tales', series: '1.20', title: 'Trails & Tales', image: '/art/versions/trails-tales.svg' },
  'classic': { key: 'classic', series: 'Classic', title: 'Minecraft Java', image: '/art/versions/classic-panorama.svg' },
};

const byVersion: Record<string, VersionArtwork> = {
  '1.21': family['tricky-trials'],
  '1.21.1': family['tricky-trials'],
  '1.21.2': family['bundles-bravery'],
  '1.21.3': family['bundles-bravery'],
  '1.21.4': family['garden-awakens'],
  '1.21.5': family['spring-to-life'],
  '1.21.6': family['chase-the-skies'],
  '1.21.7': family['chase-the-skies'],
  '1.21.8': family['chase-the-skies'],
  '1.21.9': family['copper-age'],
  '1.21.10': family['copper-age'],
  '1.21.11': family['mounts-of-mayhem'],
  '1.20.5': family['armored-paws'],
  '1.20.6': family['armored-paws'],
  '1.16.5': family['nether-update'],
  '1.16.4': family['nether-update'],
  '1.16.3': family['nether-update'],
  '1.16.2': family['nether-update'],
  '1.16.1': family['nether-update'],
  '1.16': family['nether-update'],
  '1.15.2': family['buzzy-bees'],
  '1.15.1': family['buzzy-bees'],
  '1.15': family['buzzy-bees'],
  '1.14.4': family['village-pillage'],
  '1.14.3': family['village-pillage'],
  '1.14.2': family['village-pillage'],
  '1.14.1': family['village-pillage'],
  '1.14': family['village-pillage'],
  '1.13.2': family['aquatic'],
  '1.13.1': family['aquatic'],
  '1.13': family['aquatic'],
  '1.17': family['caves-cliffs'],
  '1.18': family['caves-cliffs-2'],
  '26.1': family['tiny-takeover'],
  '26.1.1': family['tiny-takeover'],
  '26.1.2': family['tiny-takeover'],
  '26.2': family['chaos-cubed'],
  '26.3': family['wilderness-bound'],
  '26.4-snapshot-3': family['ice-caves-snapshot'],
};

function historicalArtwork(id:string){
  const modern=/^1\.21(?:\.(\d+))?(?:$|[- ])/i.exec(id);
  if(modern){const patch=Number(modern[1]??0);return patch<=1?family['tricky-trials']:patch<=3?family['bundles-bravery']:patch===4?family['garden-awakens']:patch===5?family['spring-to-life']:patch<=8?family['chase-the-skies']:patch<=10?family['copper-age']:patch===11?family['mounts-of-mayhem']:undefined;}
  if(/^1\.20\.[56](?:\.|$)/.test(id))return family['armored-paws'];
  const match=/^1\.(\d+)(?:\.|[- ]|$)/.exec(id);if(!match)return undefined;const line=Number(match[1]);
  if(line===17)return family['caves-cliffs'];if(line===18)return family['caves-cliffs-2'];if(line===19)return family['wild-update'];if(line===20)return family['trails-tales'];
  if(line===13)return family['aquatic'];if(line===14)return family['village-pillage'];if(line===15)return family['buzzy-bees'];if(line===16)return family['nether-update'];
  return undefined;
}

export function versionArtworkFor(id: string, type?: MinecraftVersion['type']): VersionArtwork {
  type ??= versionKindFor(id);
  const exact = byVersion[id];
  const known=exact??historicalArtwork(id)??(/^26\.1(?:[.-]|$)/.test(id)?family['tiny-takeover']:/^26\.2(?:[.-]|$)/.test(id)?family['chaos-cubed']:/^26\.3(?:[.-]|$)/.test(id)?family['wilderness-bound']:/^26\.4(?:[.-]|$)/.test(id)&&type==='snapshot'?family['ice-caves-snapshot']:undefined);
  if(known){
    if(type!=='snapshot')return known;
    const sequence=/snapshot[- ]?(\d+)/i.exec(id)?.[1],candidate=/(?:^|[ -])(pre|rc)[-. ]?(\d+)/i.exec(id);
    const label=sequence?`Snapshot ${sequence}`:candidate?`${candidate[1].toLowerCase()==='rc'?'Release candidate':'Pre-release'} ${candidate[2]}`:id;
    return {...known,title:`${known.title} · ${label}`};
  }
  const series = id.match(/^\d+\.\d+/)?.[0] ?? 'Minecraft';
  return {
    key: type === 'snapshot' ? 'snapshot' : 'classic',
    title: type === 'snapshot' ? snapshotTitle(id) : `Minecraft ${id}`,
    series,
    // A real bundled panorama keeps historical/special/future entries visible
    // without inventing an update name or relying on an online cover service.
    image: family.classic.image,
  };
}

function snapshotTitle(id:string){
  const numbered=/^(\d+\.\d+)-snapshot-(\d+)$/i.exec(id);
  if(numbered)return `Minecraft ${numbered[1]} · Snapshot ${numbered[2]}`;
  const candidate=/^(.+?)-(pre|rc)[-. ]?(\d+)$/i.exec(id);
  if(candidate)return `Minecraft ${candidate[1]} · ${candidate[2].toLowerCase()==='rc'?'Release candidate':'Pre-release'} ${candidate[3]}`;
  return `Snapshot ${id}`;
}

/** Profile records keep exact IDs; infer the official development naming forms for their badge. */
export function versionKindFor(id:string):MinecraftVersion['type'] {
  return /snapshot|^\d{2}w\d{2}[a-z]|(?:-|\s)(?:pre|rc)[-. ]?\d|pre-release|release candidate|experimental/i.test(id)?'snapshot':/^b\d/.test(id)?'old_beta':/^a\d/.test(id)?'old_alpha':'release';
}
