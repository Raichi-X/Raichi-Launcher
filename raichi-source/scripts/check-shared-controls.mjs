import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { promises as fs, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

await build({
  entryPoints: ['electron/game/shared-controls.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist-electron/shared-controls-check.cjs',
});

const require = createRequire(import.meta.url);
const { SharedControls } = require('../dist-electron/shared-controls-check.cjs');
const checkDirectory = path.resolve('../checks');
await fs.mkdir(checkDirectory, { recursive: true });
const root = await fs.mkdtemp(path.join(checkDirectory, 'shared-controls-'));
const linked = path.join(root, 'linked-minecraft');
const sync = new SharedControls(path.join(root, 'raichi-data'), () => linked);
const versions = ['1.21.6', '1.21.7', '1.21.8', '1.21.9', '1.21.10', '1.21.11', '26.1', '26.1.1', '26.1.2', '26.2', '26.3', '26.4-snapshot-3'];
const loaders = ['vanilla', 'fabric', 'forge', 'quilt', 'neoforge'];
const profiles = versions.flatMap(version => loaders.map(loader => {
  const id = `${loader}-${version}`;
  return { id, version, loader, gameDirectory: path.join(root, 'profiles', id) };
}));
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };
const read = directory => fs.readFile(path.join(directory, 'options.txt'), 'utf8');
const write = (directory, text) => fs.mkdir(directory, { recursive: true }).then(() => fs.writeFile(path.join(directory, 'options.txt'), text));

try {
  await write(linked, 'version:4440\nkey_key.forward:key.keyboard.w\nkey_key.jump:key.keyboard.space\nkey_key.sneak:key.keyboard.left.shift\nkey_raichi.openhud:key.keyboard.right.shift\nkey_samplemod.overlay:key.keyboard.o\nmouseSensitivity:0.45\ninvertYMouse:false\nrawMouseInput:true\nmouseWheelSensitivity:1.0\ntoggleSprint:false\ntoggleCrouch:false\ngamma:1.0\n');
  let sharedForward = 'key.keyboard.w';
  let sharedSensitivity = '0.45';
  let sharedHud = 'key.keyboard.right.shift';
  let sharedMod = 'key.keyboard.o';
  // Establish the chosen linked library as the shared snapshot before adding
  // fresh profile defaults; newer existing player settings are covered by the
  // launch-settings regression rather than pretending these defaults are edits.
  await sync.beforeLaunch({id:'linked-baseline',gameDirectory:linked});

  for (const [index, profile] of profiles.entries()) {
    const localGamma = (index + 1).toFixed(1);
    await write(profile.gameDirectory, `key_key.forward:key.keyboard.q\nkey_key.jump:key.keyboard.q\nkey_key.sneak:key.keyboard.q\nkey_raichi.openhud:key.keyboard.f8\nkey_samplemod.overlay:key.keyboard.p\nmouseSensitivity:0.10\ninvertYMouse:true\nrawMouseInput:false\nmouseWheelSensitivity:3.0\ntoggleSprint:true\ntoggleCrouch:true\ngamma:${localGamma}\n`);
    await sync.beforeLaunch(profile);
    let options = await read(profile.gameDirectory);
    for (const [key, value] of [
      ['key_key.forward', sharedForward], ['key_key.jump', 'key.keyboard.space'], ['key_key.sneak', 'key.keyboard.left.shift'],
      ['key_raichi.openhud', sharedHud], ['key_samplemod.overlay', sharedMod],
      ['mouseSensitivity', sharedSensitivity], ['invertYMouse', 'false'], ['rawMouseInput', 'true'],
      ['mouseWheelSensitivity', '1.0'], ['toggleSprint', 'false'], ['toggleCrouch', 'false'],
    ]) check(options.includes(`${key}:${value}`), `${profile.loader} ${profile.version}: shared ${key} value applied`);
    check(options.includes('gamma:1.0'), `${profile.loader} ${profile.version}: shared video preference applied with the other options`);

    // Prove edits in every loader/version lane flow back to the shared state and
    // are visible to the next lane, rather than only exercising Fabric and Forge.
    sharedForward = `key.keyboard.${String.fromCharCode(97 + index % 26)}`;
    sharedSensitivity = (0.2 + (index % 5) * 0.1).toFixed(2);
    sharedHud = index % 2 ? 'key.keyboard.f8' : 'key.keyboard.right.shift';
    sharedMod = index % 2 ? 'key.keyboard.p' : 'key.keyboard.o';
    options = options.replace(/key_key\.forward:[^\n]+/, `key_key.forward:${sharedForward}`)
      .replace(/key_raichi\.openhud:[^\n]+/, `key_raichi.openhud:${sharedHud}`)
      .replace(/key_samplemod\.overlay:[^\n]+/, `key_samplemod.overlay:${sharedMod}`)
      .replace(/mouseSensitivity:[^\n]+/, `mouseSensitivity:${sharedSensitivity}`);
    await write(profile.gameDirectory, options);
    await sync.afterExit(profile);
  }

  // The chosen .minecraft folder is the portable shared copy, not just the
  // first-time import source. A control changed in any profile must be written
  // through to it, and a later external edit must flow into a fresh profile.
  let linkedOptions = await read(linked);
  check(linkedOptions.includes(`key_key.forward:${sharedForward}`), 'Last in-game forward-key change is written to linked .minecraft');
  check(linkedOptions.includes(`key_raichi.openhud:${sharedHud}`), 'Raichi keybind change is written to linked .minecraft');
  check(linkedOptions.includes(`key_samplemod.overlay:${sharedMod}`), 'Mod keybind change is written to linked .minecraft');
  check(linkedOptions.includes(`mouseSensitivity:${sharedSensitivity}`), 'Last in-game mouse preference is written to linked .minecraft');

  linkedOptions = linkedOptions.replace(/key_key\.forward:[^\n]+/, 'key_key.forward:key.keyboard.u')
    .replace(/mouseSensitivity:[^\n]+/, 'mouseSensitivity:0.77');
  await write(linked, linkedOptions);
  linkedOptions = linkedOptions.replace(/key_raichi\.openhud:[^\n]+/, 'key_raichi.openhud:key.keyboard.f7')
    .replace(/key_samplemod\.overlay:[^\n]+/, 'key_samplemod.overlay:key.keyboard.m');
  await write(linked, linkedOptions);
  const fresh = { id: 'fresh-fabric-26.3', version: '26.3', loader: 'fabric', gameDirectory: path.join(root, 'profiles', 'fresh-fabric-26.3') };
  await write(fresh.gameDirectory, 'version:4900\nkey_key.forward:key.keyboard.a\ngamma:2.5\n');
  await sync.beforeLaunch(fresh);
  const freshOptions = await read(fresh.gameDirectory);
  check(freshOptions.includes('key_key.forward:key.keyboard.u'), 'External .minecraft keybind edit reaches a new profile');
  check(freshOptions.includes('version:4900')&&!freshOptions.includes('version:4440'), 'Minecraft keeps its own options data version');
  check(freshOptions.includes('mouseSensitivity:0.77'), 'External .minecraft mouse edit reaches a new profile');
  check(freshOptions.includes('key_raichi.openhud:key.keyboard.f7'), 'External .minecraft client keybind reaches a new profile');
  check(freshOptions.includes('key_samplemod.overlay:key.keyboard.m'), 'External .minecraft mod keybind reaches a new profile');
  check(freshOptions.includes('gamma:1.0'), 'A shared profile receives video settings along with controls; explicitly independent profiles opt out');

  const inGameOptions = freshOptions.replace(/key_key\.forward:[^\n]+/, 'key_key.forward:key.keyboard.r');
  await write(fresh.gameDirectory, inGameOptions);
  await sync.afterExit(fresh);
  linkedOptions = await read(linked);
  check(linkedOptions.includes('key_key.forward:key.keyboard.r'), 'Fresh-profile in-game keybind change is written back to .minecraft');

  const old = {id:'private-legacy',version:'1.6.4',loader:'vanilla',independentSettings:true,gameDirectory:path.join(root,'legacy')};
  const modern = {id:'private-modern',version:'1.21.11',loader:'fabric',independentSettings:true,gameDirectory:path.join(root,'modern')};
  await write(old.gameDirectory, 'key_key.forward:17\r\nkey_key.attack:-100\r\ngamma:2.8\r\n');
  await sync.beforeLaunch(old);
  const oldOptions = await read(old.gameDirectory);
  check(oldOptions.includes('key_key.forward:19\r\n')&&oldOptions.includes('key_key.jump:57\r\n'), 'Private legacy profile receives numeric equivalents of modern keys');
  check(oldOptions.includes('gamma:2.8')&&!oldOptions.includes('mouseSensitivity:'), 'Private legacy video and mouse settings stay local');
  await write(old.gameDirectory, oldOptions.replace('key_key.forward:19', 'key_key.forward:18').replace('key_key.attack:-100', 'key_key.attack:-96').replace('gamma:2.8','gamma:0.1'));
  await sync.afterExit(old);
  const reopened = new SharedControls(path.join(root,'raichi-data'),()=>linked);
  await write(modern.gameDirectory, 'version:4671\nkey_key.forward:key.keyboard.w\nkey_key.attack:key.mouse.left\nresourcePacks:["file/local.zip"]\ngamma:1.8\n');
  await reopened.beforeLaunch(modern);
  const modernOptions=await read(modern.gameDirectory);
  check(modernOptions.includes('key_key.forward:key.keyboard.e')&&modernOptions.includes('key_key.attack:key.mouse.5'), 'Legacy keyboard and extra mouse changes reach a private modern profile after launcher restart');
  check(modernOptions.includes('version:4671')&&modernOptions.includes('resourcePacks:["file/local.zip"]')&&modernOptions.includes('gamma:1.8'), 'Switching keeps the destination pack, video settings and data version');
  check((await read(linked)).includes('gamma:1.0')&&(await read(linked)).includes('key_key.forward:key.keyboard.e'), 'Legacy profile edits update shared keys while leaving the linked folder’s own graphics settings');
  await reopened.afterExit(modern);

  const stale = {id:'stale-private',version:'1.16.1',loader:'fabric',independentSettings:true,gameDirectory:path.join(root,'stale')};
  const separate = {...stale,id:'separate-private',independentControls:true,gameDirectory:path.join(root,'separate')};
  await write(stale.gameDirectory,'version:2567\nkey_key.forward:key.keyboard.a\nkey_key.attack:key.mouse.left\ngamma:2.8\n');
  await write(separate.gameDirectory,'key_key.forward:key.keyboard.q\n');
  await reopened.beforeLaunch(stale);
  await reopened.afterExit(stale);
  const staleText=(await read(stale.gameDirectory)).replace('key_key.forward:key.keyboard.e','key_key.forward:key.keyboard.a');
  await write(stale.gameDirectory,staleText);
  const source={id:'preferred',name:'Preferred fixture',version:'1.21.11',loader:'fabric',gameDirectory:path.join(root,'preferred')};
  const sourceText='version:4671\nkey_key.forward:key.keyboard.i\nkey_key.attack:key.mouse.4\ngamma:0.5\n';
  await write(source.gameDirectory,sourceText);
  check(await reopened.seedFromProfile(source,[source,stale,separate])===2,'Selecting a source captures its two saved keybinds');
  check((await read(source.gameDirectory))===sourceText&&(await read(stale.gameDirectory))===staleText,'Choosing the source does not edit any game profile files');
  const seeded=new SharedControls(path.join(root,'raichi-data'),()=>linked);
  await seeded.beforeLaunch(stale);
  const inherited=await read(stale.gameDirectory);
  check(inherited.includes('key_key.forward:key.keyboard.i')&&inherited.includes('key_key.attack:key.mouse.4'),'Saved bindings override the old controls when the destination next launches');
  check(inherited.includes('gamma:2.8')&&inherited.includes('version:2567'),'Seeding shared keybinds preserves graphics and version markers');
  await seeded.beforeLaunch(separate);
  check((await read(separate.gameDirectory))==='key_key.forward:key.keyboard.q\n','Explicit independent controls survive a new shared baseline');
  await write(stale.gameDirectory,inherited.replace('key_key.forward:key.keyboard.i','key_key.forward:key.keyboard.j'));
  await seeded.afterExit(stale);
  await seeded.beforeLaunch(source);
  check((await read(source.gameDirectory)).includes('key_key.forward:key.keyboard.j'),'Later in-game edits still flow back from another version');

  const backups=await seeded.backups();
  check(backups.some(row=>row.kind==='manual'&&row.source===source.name&&row.count===2)&&backups.some(row=>row.kind==='previous'),'A pinned manual backup and previous shared bindings are both available');
  await write(source.gameDirectory,(await read(source.gameDirectory)).replace('key.keyboard.j','key.keyboard.a'));
  await seeded.afterExit(source,false);
  await seeded.beforeLaunch(source);
  check((await read(source.gameDirectory)).includes('key_key.forward:key.keyboard.j'),'A crashed or stopped game cannot replace the shared keybinds');
  await write(source.gameDirectory,(await read(source.gameDirectory)).replace('version:4671','version:2567').replace('key.keyboard.j','key.keyboard.a'));
  await seeded.afterExit(source);
  await seeded.beforeLaunch(source);
  check((await read(source.gameDirectory)).includes('key_key.forward:key.keyboard.j'),'An options rewrite from a different Minecraft data version cannot replace shared bindings');

  const linkedBefore=await read(linked);
  await seeded.beforeLaunch(stale,()=>false);
  await write(stale.gameDirectory,(await read(stale.gameDirectory)).replace('key.keyboard.j','key.keyboard.l'));
  await seeded.afterExit(stale,true,()=>false);
  check((await read(linked))===linkedBefore,'Launching and exiting a private game leaves the running linked game’s options untouched');
  await seeded.beforeLaunch(source);
  check((await read(source.gameDirectory)).includes('key_key.forward:key.keyboard.l'),'Private sessions still save keybind edits when the linked game is busy');
  await seeded.afterExit(source);
  check(await seeded.restoreBackup('manual',[source,stale,separate])===2,'Restore accepts the complete pinned backup');
  await seeded.beforeLaunch(stale);
  check((await read(stale.gameDirectory)).includes('key_key.forward:key.keyboard.i'),'Restored keys take effect in the next launch');

  const parallelBank=new SharedControls(path.join(root,'parallel-bank'),()=>linked);
  const parallelModern={...modern,id:'parallel-modern',gameDirectory:path.join(root,'parallel-modern')};
  const parallelLegacy={...stale,id:'parallel-legacy',gameDirectory:path.join(root,'parallel-legacy')};
  await write(parallelModern.gameDirectory,'version:4671\nkey_key.forward:key.keyboard.i\n');
  await write(parallelLegacy.gameDirectory,'version:2567\nkey_key.forward:key.keyboard.i\n');
  await parallelBank.beforeLaunch(parallelModern,()=>false);
  await parallelBank.beforeLaunch(parallelLegacy,()=>false);
  await write(parallelModern.gameDirectory,(await read(parallelModern.gameDirectory))+'key_key.sprint:key.keyboard.k\n');
  await parallelBank.afterExit(parallelModern,true,()=>false);
  await write(parallelLegacy.gameDirectory,(await read(parallelLegacy.gameDirectory))+'key_key.sprint:key.keyboard.left.control\n');
  await parallelBank.afterExit(parallelLegacy,true,()=>false);
  await parallelBank.beforeLaunch(parallelLegacy,()=>false);
  check((await read(parallelLegacy.gameDirectory)).includes('key_key.sprint:key.keyboard.k'),'A default row written by an earlier-started game cannot undo a binding saved by a different session');

  const mirror=path.join(root,'optional-mirror');
  const mirrorBank=new SharedControls(path.join(root,'mirror-bank'),()=>mirror);
  await write(mirror,'version:4671\nkey_key.forward:key.keyboard.i\n');
  await mirrorBank.beforeLaunch(parallelLegacy);
  await write(parallelLegacy.gameDirectory,(await read(parallelLegacy.gameDirectory)).replace('key.keyboard.i','key.keyboard.m'));
  const externalOptions=(await read(mirror))+'mouseSensitivity:0.2\n';
  let mirrorChecks=0;
  const warning=await mirrorBank.afterExit(parallelLegacy,true,()=>{
    if(++mirrorChecks===2)writeFileSync(path.join(mirror,'options.txt'),externalOptions);
    return true;
  });
  check(warning?.includes('changed during synchronization')&&(await read(mirror))===externalOptions,'A concurrent external settings save is never overwritten');
  const reopenedMirror=new SharedControls(path.join(root,'mirror-bank'),()=>mirror);
  await reopenedMirror.beforeLaunch(parallelModern);
  check((await read(parallelModern.gameDirectory)).includes('key_key.forward:key.keyboard.m'),'The game edit survives launcher restart and reaches other profiles after the mirror write raced');

  const report = {
    result: 'PASS',
    checks,
    profileLanes: profiles.length,
    versions,
    loaders,
    scope: 'Disposable options.txt fixture across 60 shared version/loader profiles, plus independent 1.6.4 and 1.21.11 profiles. Checks shared keys, legacy translation, launcher restart, write-through and external edits, and per-profile video and pack isolation.',
    limitation: 'This verifies the shared options synchronization code with version/loader-labelled profiles. It does not boot 60 Minecraft games or verify loader-specific/mod-provided controls in a live game.',
  };
  await fs.writeFile('docs/SHARED_CONTROLS_CHECKS.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
