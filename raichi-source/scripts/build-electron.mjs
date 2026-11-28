import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
// A working screen must also be reachable through the production bridge.
execFileSync(process.execPath,[path.join(root,'scripts/check-preload-contract.mjs')],{cwd:root,stdio:'inherit',windowsHide:true});
await build({ absWorkingDir:root, entryPoints: [path.join(root,'electron/main.ts')], bundle: true, platform: 'node', format: 'cjs', target: 'node24', external: ['electron'], outfile: path.join(root,'dist-electron/main.cjs') });
await build({ absWorkingDir:root, entryPoints: [path.join(root,'electron/preload.ts')], bundle: true, platform: 'node', format: 'cjs', target: 'node24', external: ['electron'], outfile: path.join(root,'dist-electron/preload.cjs') });
