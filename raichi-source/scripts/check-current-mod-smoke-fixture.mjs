import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {cloneCurrentModFixture,snapshotActiveMods,assertActiveModsUnchanged} from './current-mod-smoke-fixture.mjs';
const root=path.resolve('../checks');await fs.mkdir(root,{recursive:true});const fixture=await fs.mkdtemp(path.join(root,'mod-smoke-clone-')),original=path.join(fixture,'original'),game=path.join(fixture,'game');const checks=[];
// Every source altered by this unit check is synthetic and under the new fixture.
assert.equal(path.dirname(path.resolve(fixture)),root);
assert.equal(path.dirname(path.resolve(original)),path.resolve(fixture));
assert.notEqual(path.resolve(original).toLowerCase(),path.resolve(process.env.APPDATA??'.','.minecraft').toLowerCase());
assert.equal(path.dirname(path.resolve(game)),path.resolve(fixture));
try{
  for(const folder of ['mods','config','resourcepacks'])await fs.mkdir(path.join(original,folder),{recursive:true});await fs.mkdir(game);
  await fs.writeFile(path.join(original,'mods','active.jar'),'active mod fixture');await fs.writeFile(path.join(original,'mods','saved.jar.disabled'),'disabled fixture');
  await fs.writeFile(path.join(original,'config','render.json'),'{"quality":"fancy"}');await fs.writeFile(path.join(original,'config','accounts.json'),'{"test":"private account fixture"}');await fs.writeFile(path.join(original,'config','credentials.properties'),'password=fixture');await fs.writeFile(path.join(original,'config','render-auth.json'),'{"accessToken":"fixture"}');
  await fs.writeFile(path.join(original,'config','safe-name.json'),'{"api_key":"fixture"}');await fs.writeFile(path.join(original,'config','locations.json'),'{"waypoints":[[1,2,3]]}');
  await fs.mkdir(path.join(original,'config','waypoints'));await fs.writeFile(path.join(original,'config','waypoints','world.json'),'[1,2,3]');
  await fs.writeFile(path.join(original,'resourcepacks','selected.zip'),'selected pack fixture');await fs.writeFile(path.join(original,'resourcepacks','unused.zip'),'unused pack fixture');
  await fs.writeFile(path.join(original,'options.txt'),'resourcePacks:["vanilla","continuity:default","file/selected.zip"]\nrenderDistance:20\nlastServer:private.fixture\nfullscreen:true\n');
  const before=await snapshotActiveMods(original),result=await cloneCurrentModFixture(original,game);
  assert.deepEqual(result.originalMods,before);assert.deepEqual(await fs.readdir(path.join(game,'mods')),['active.jar']);checks.push('Only active normal JARs are cloned with original SHA256 records');
  assert.deepEqual(await fs.readdir(path.join(game,'config')),['render.json']);checks.push('Credential/account/session filenames, secret keys and saved locations are excluded');
  assert.deepEqual(await fs.readdir(path.join(game,'resourcepacks')),['selected.zip']);checks.push('Only selected local resource-pack ZIPs are copied; builtin pack IDs stay selected');
  const options=await fs.readFile(path.join(game,'options.txt'),'utf8');assert.match(options,/renderDistance:20/);assert.match(options,/continuity:default/);assert.match(options,/fullscreen:false/);assert.doesNotMatch(options,/lastServer|private.fixture/);checks.push('Whitelisted visual options preserve workload without copying server history');
  await assertActiveModsUnchanged(original,before);checks.push('Clone operation leaves exact original active mod hashes unchanged');
  await fs.writeFile(path.join(original,'mods','active.jar'),'changed source');await assert.rejects(()=>assertActiveModsUnchanged(original,before),/changed/);checks.push('After-test verification detects source changes instead of claiming preservation');
  const bad=path.join(fixture,'bad-game');await fs.mkdir(bad);await fs.writeFile(path.join(original,'options.txt'),'resourcePacks:["file/../escape.zip"]\n');await assert.rejects(()=>cloneCurrentModFixture(original,bad),/safe filename/);checks.push('Selected pack path traversal is rejected');
  await fs.writeFile(path.join(original,'options.txt'),'resourcePacks:[]\n');const external=path.join(fixture,'external');await fs.mkdir(external);await fs.writeFile(path.join(external,'secret.json'),'private');
  try{await fs.symlink(external,path.join(original,'config','renderer-linked'),'junction');const linked=path.join(fixture,'linked-game');await fs.mkdir(linked);await assert.rejects(()=>cloneCurrentModFixture(original,linked),/linked path/);checks.push('Directory junction sources are rejected before their contents are copied');}
  catch(error){if(!['EPERM','EACCES','ENOTSUP'].includes(error.code))throw error;checks.push('Junction fixture skipped because Windows did not permit creation');}
}finally{const target=path.resolve(fixture);if(path.dirname(target)!==root)throw Error('Unsafe generated fixture cleanup');await fs.rm(target,{recursive:true,force:true});}
console.log(JSON.stringify({status:'PASS',checks,scope:'Disposable filesystem fixtures only. No actual player files or game process used.'},null,2));
