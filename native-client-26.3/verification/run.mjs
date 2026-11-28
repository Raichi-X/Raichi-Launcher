import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import {calendarRelease,legacyRelease} from '../../raichi-source/scripts/native-version-policy.mjs';

const [output, java, reusableCache, testRoot, minecraft = '26.3'] = process.argv.slice(2);
assert.ok([output, java, reusableCache, testRoot].every(value => value && path.isAbsolute(value)));
const legacy = legacyRelease(minecraft);
assert.ok(legacy || calendarRelease(minecraft), 'Unsupported native verification family.');
// Only disposable worlds may be opened, and never while a player is gaming.
if (process.platform === 'win32') {
  const powershell = path.join(process.env.WINDIR ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await promisify(execFile)(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference='Stop'; $os=Get-CimInstance Win32_OperatingSystem; $games=@(Get-Process java,javaw -ErrorAction SilentlyContinue|Where-Object {$_.MainWindowTitle -match 'Minecraft'}|Select-Object -ExpandProperty Id); @{activeMinecraft=$games;freeMB=[math]::Floor($os.FreePhysicalMemory/1024)}|ConvertTo-Json -Compress"], { windowsHide: true, timeout: 10000 });
  const state = JSON.parse(stdout.trim());
  assert.ok(!state.activeMinecraft?.length, 'Save and close the existing Minecraft game before the isolated gameplay check. No running game will be closed automatically.');
  assert.ok(Number.isFinite(state.freeMB) && state.freeMB >= (legacy ? 1536 : 2048), `Not enough free physical RAM for the isolated ${minecraft} verification (${state.freeMB} MB free).`);
}
const project = path.resolve(import.meta.dirname, '../../raichi-source');
const require = createRequire(path.join(project, 'package.json'));
const { build } = require('esbuild');
await fs.mkdir(testRoot, { recursive: true });
const fixture = await fs.mkdtemp(path.join(testRoot, 'native-'+minecraft.replaceAll('.','')+'-'));
const backend = path.join(fixture, 'launch.cjs');
await build({
  stdin: { contents: "export * from './electron/game/launch'; export * from './electron/game/client'; export * from './electron/repository'; export * from './electron/catalog';", resolveDir: project },
  bundle: true, platform: 'node', format: 'cjs', outfile: backend,
});
const { LaunchService, BundledClientStage, Repository, CatalogService, defaultLaunchSettings, fabricMetadata } = require(backend);
const filename = `raichi-client-${minecraft}.jar`;
const artifact = path.join(output, filename);
const meta = await fabricMetadata(artifact);
assert.equal(meta.id, 'raichi-client');
assert.equal(meta.depends.minecraft, '='+minecraft);
assert.equal(meta.depends.java, legacy ? '>=8' : '>=25');
assert.match(String(meta.depends.fabricloader), /^>=\d+\.\d+\.\d+$/);
const sha256 = createHash('sha256').update(await fs.readFile(artifact)).digest('hex');
const row = {
  minecraft, loader: 'fabric', filename, file: filename, sha256, clientVersion: meta.version,
  minimumLoader: String(meta.depends.fabricloader).replace(/^>=/,''), javaMajor: legacy ? 8 : 25, status: 'startup-verified',
};
const repository = new Repository(path.join(fixture, 'workspace'), path.join(fixture, 'local'), path.join(fixture, 'roaming'), () => {});
await repository.initialize();
assert.equal(meta.depends.minecraft, '='+minecraft);
const profile = await repository.create({ name: `Disposable ${minecraft} HUD check`, version: row.minecraft, loader: row.loader, shared: false, playerName: 'RaichiCheck' });
const game = profile.gameDirectory;
assert.ok(game.startsWith(fixture + path.sep));
await fs.writeFile(path.join(game, 'RAICHI_DISPOSABLE_VERIFICATION'), 'New temporary world only.');
await fs.writeFile(path.join(game, 'options.txt'), 'lang:en_us\nonboardAccessibility:false\npauseOnLostFocus:false\nfullscreen:false\nguiScale:2\ntutorialStep:none\nmaxFps:35\nrenderDistance:4\nsimulationDistance:5\n');
await fs.mkdir(path.join(game, 'mods'));
await fs.copyFile(path.join(output, 'verification.jar'), path.join(game, 'mods', 'verification.jar'));
let phase;
const service = new LaunchService(repository, new CatalogService(repository.directory, fetch), fetch, () => {
  const stage = service.list()[0]?.stage;
  if (stage && phase !== stage) { phase = stage; console.log(phase); }
}, output);
service.client = new BundledClientStage(output, repository.directory, [row]);
service.installer.files.reuseRoots.push(reusableCache, path.join(process.env.APPDATA, 'RaichiReferenceRebuild', 'minecraft'));
await service.settings(profile.id, { ...defaultLaunchSettings, playerName: 'RaichiCheck', javaPath: java, memoryMb: legacy ? 1024 : 1536, minMemoryMb: 256, width: 960, height: 540,
  // Mojang's old 1.8.0_51 runtime predates ActiveProcessorCount.
  jvmArguments: ['-XX:+UseSerialGC', ...(!legacy ? ['-XX:ActiveProcessorCount=2'] : []), '-XX:CICompilerCount=2', '-Draichi.verification.game=' + game],
}, true);
let session;
try {
  session = await service.start({ profileId: profile.id, mode: 'local', playerName: 'RaichiCheck' });
  console.log('Launch log: ' + session.log);
  const end = Date.now() + 300000;
  while (service.busyDirectory(game) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 500));
} finally {
  if (session && service.busyDirectory(game)) {
    await service.cancel(session.id);
    for (let i = 0; i < 120 && service.busyDirectory(game); i++) await new Promise(resolve => setTimeout(resolve, 100));
  }
  const final = session && service.list().find(item => item.id === session.id);
  const [state, ...assertions] = await fs.readFile(path.join(game, 'native-receipt.txt'), 'utf8').then(text => text.split(/\r?\n/)).catch(() => ['FAIL: No game receipt']);
  const result = { status: state === 'PASS' && final?.state === 'exited' && final.exitCode === 0 ? 'PASS' : 'FAIL',
    minecraft: row.minecraft, artifact, sha256, loaderVersion: repository.profile(profile.id).launch?.loaderVersion,
    session: final, native: { status: state === 'PASS' ? 'PASS' : 'FAIL', nativeVersion: row.clientVersion, assertions, ...(state === 'PASS' ? {} : { error: state }) }, fixture };
  await fs.writeFile(path.join(fixture, 'gameplay-receipt.json'), JSON.stringify(result, null, 2));
  service.close();
  repository.close();
  console.log(JSON.stringify(result, null, 2));
  assert.equal(result.status, 'PASS', result.native.error ?? final?.error);
}
