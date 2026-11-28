import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const versions = (process.env.RAICHI_TEST_VERSIONS ?? '1.21.11,26.1.2,26.2,26.3').split(',').filter(Boolean);
const loaders = (process.env.RAICHI_TEST_LOADERS ?? 'vanilla,fabric,quilt').split(',').filter(value => ['vanilla', 'fabric', 'quilt'].includes(value));
const linkedMinecraft = process.env.APPDATA ? path.join(process.env.APPDATA, '.minecraft') : '';
const activeR29Cache = process.env.APPDATA ? path.join(process.env.APPDATA, 'RaichiReferenceRebuild', 'minecraft') : '';
const checksRoot = path.resolve('../checks');
await fs.mkdir(checksRoot, { recursive: true });
const fixture = await fs.mkdtemp(path.join(checksRoot, 'fabric-quilt-preparation-'));
await build({
  stdin: {
    contents: "export * from './electron/game/launch';export * from './electron/repository';export * from './electron/catalog';",
    resolveDir: process.cwd()
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist-electron/fabric-quilt-preparation-live-check.cjs'
});
const { LaunchService, Repository, CatalogService, defaultLaunchSettings } = createRequire(import.meta.url)('../dist-electron/fabric-quilt-preparation-live-check.cjs');
const repository = new Repository(path.join(fixture, 'workspace'), path.join(fixture, 'local'), path.join(fixture, 'roaming'), () => {});
let service;
const results = [];

try {
  await repository.initialize();
  const catalog = new CatalogService(repository.directory, fetch);
  service = new LaunchService(repository, catalog, fetch, path.resolve('resources/client'), () => {});
  for (const root of [linkedMinecraft, activeR29Cache]) {
    if (root && await fs.stat(root).then(() => true, () => false) && !service.installer.files.reuseRoots.includes(root)) {
      service.installer.files.reuseRoots.push(root);
    }
  }

  for (const version of versions) {
    for (const loader of loaders) {
      let failedAt = 'official profile metadata';
      const profile = {
        id: `isolated-${version}-${loader}`,
        name: `Isolated ${version} ${loader}`,
        version,
        loader,
        group: 'Live preparation check',
        favorite: false,
        gameDirectory: path.join(fixture, 'instances', `${version}-${loader}`),
        folderName: `${version}-${loader}`,
        source: 'new',
        client: false,
        playtime: 0
      };
      const signal = AbortSignal.timeout(240_000);
      try {
        console.log(`${version} ${loader}: resolving official profile metadata`);
        const vanilla = await service.installer.resolveVanilla(version, signal);
        const resolved = await service.installer.resolve(profile, { ...defaultLaunchSettings }, signal, vanilla);
        if (loader !== 'vanilla') assert.ok(resolved.loader, `${loader} did not resolve a loader profile for ${version}.`);
        console.log(`${version} ${loader}: resolved ${resolved.loaderVersion || 'official base profile'}; preparing libraries/assets`);
        failedAt = 'verified libraries and assets';
        let lastStage = '';
        const lastPercent = new Map();
        const prepared = await service.installer.prepare(profile, resolved, signal, (stage, completed, total) => {
          if (stage !== lastStage) {
            lastStage = stage;
            console.log(`${version} ${loader}: ${stage}${total ? ` ${completed}/${total} (0%)` : ''}`);
          }
          if (total > 0) {
            const percent = Math.floor(completed / total * 100);
            const bucket = Math.floor(percent / 25) * 25;
            if (bucket > 0 && bucket < 100 && bucket !== lastPercent.get(stage)) {
              lastPercent.set(stage, bucket);
              console.log(`${version} ${loader}: ${stage} ${bucket}% (${completed}/${total})`);
            }
          }
        }, () => {});
        assert.ok(prepared.classpath.length > 0, `${loader} produced an empty classpath for ${version}.`);
        console.log(`${version} ${loader}: preparation passed (${prepared.classpath.length} classpath entries)`);
        results.push({ version, loader, status: 'PASS', loaderVersion: resolved.loaderVersion, classpathEntries: prepared.classpath.length });
      } catch (error) {
        results.push({ version, loader, status: 'FAIL', failedAt, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  const report = {
    checkedAt: new Date().toISOString(),
    versions,
    loaders,
    results,
    fixture: 'Disposable isolated R29 workspaces; removed after checks.',
    scope: 'Resolves official Fabric and Quilt profiles and prepares checksum-verified game libraries/assets in a temporary R29 cache using only verified original Minecraft client JARs already present in .minecraft or the active R29 cache. Does not launch Minecraft or modify player worlds/settings.'
  };
  await fs.writeFile('docs/LOADER_PROFILE_PREPARATION_LIVE_CHECKS.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (results.some(row => row.status !== 'PASS')) process.exitCode = 1;
} finally {
  service?.close();
  repository.close();
  await fs.rm(fixture, { recursive: true, force: true });
}
