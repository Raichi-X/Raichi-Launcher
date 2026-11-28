import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp, rmdir, unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const fixture = await mkdtemp(path.join(tmpdir(), 'raichi-projector-check-'));
const script = fileURLToPath(new URL('../electron/game-projector-source.ts', import.meta.url));
const bundle = path.join(fixture, 'source.cjs');
try {
  await build({
    entryPoints: [script],
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    logLevel: 'silent',
  });
  const {chooseMinecraftCapture,projectorBounds} = createRequire(import.meta.url)(bundle);
  const minecraft = {id: 'window:1234:0', name: 'Minecraft* 1.16.1'};
  const impostor = {id: 'window:1235:0', name: minecraft.name};
  const screen = {id: 'screen:1234:0', name: 'Screen 1'};
  const launcher = {id: 'window:1234:1', name: 'Raichi'};

  assert.strictEqual(chooseMinecraftCapture([impostor, screen, launcher, minecraft], ['1234']), minecraft);
  assert.strictEqual(chooseMinecraftCapture([impostor, screen], ['1234']), undefined);
  assert.strictEqual(chooseMinecraftCapture([launcher], ['1234']), undefined);
  assert.strictEqual(chooseMinecraftCapture([minecraft], []), undefined);
  assert.strictEqual(chooseMinecraftCapture([], ['1234']), undefined);
  assert.strictEqual(chooseMinecraftCapture([minecraft], ['1234', '1234']), minecraft);
  assert.strictEqual(chooseMinecraftCapture([impostor, minecraft], ['1234', '1235']), undefined);
  assert.strictEqual(chooseMinecraftCapture([impostor], ['1234', '1235']), impostor);
  assert.strictEqual(chooseMinecraftCapture([minecraft, {...minecraft}], ['1234']), undefined);

  const zero = {id: 'window:0:0', name: minecraft.name};
  assert.strictEqual(chooseMinecraftCapture([zero], ['0']), undefined);

  for (const id of [
    '1234',
    'window:1234',
    'window:1234:2',
    'window:1234:00',
    'window:1234:0:0',
    'window:1234:0\n',
    'window:1234.0:0',
    'window:+1234:0',
    'window: 1234:0',
    'window:0x4d2:0',
    'window:91234:0',
  ]) {
    assert.strictEqual(chooseMinecraftCapture([{id, name: minecraft.name}], ['1234']), undefined, id);
  }

  // HWNDs are identifiers. Distinct 64-bit values must never round to the same
  // JavaScript number during comparison.
  const large = {id: 'window:9007199254740993:0', name: minecraft.name};
  assert.strictEqual(chooseMinecraftCapture([large], ['9007199254740992']), undefined);
  assert.strictEqual(chooseMinecraftCapture([large], ['9007199254740993']), large);

  const primary = {id:1,workArea:{x:0,y:0,width:1920,height:1040}};
  const second = {id:2,workArea:{x:-1600,y:200,width:1600,height:860}};
  assert.deepEqual(projectorBounds([primary,second],1),{x:-1250,y:335,width:900,height:590});
  assert.deepEqual(projectorBounds([primary,second],2),{x:510,y:225,width:900,height:590});
  assert.deepEqual(projectorBounds([second],2),{x:-1250,y:335,width:900,height:590});
  assert.deepEqual(projectorBounds([{id:1,workArea:{x:0,y:0,width:640,height:480}}],1),{x:0,y:0,width:640,height:480});
  assert.equal(projectorBounds([],1),undefined);
  console.log('PASS: exact Minecraft capture target and game-relative projector placement.');
} finally {
  await unlink(bundle).catch(error => { if (error.code !== 'ENOENT') throw error; });
  await rmdir(fixture);
}
