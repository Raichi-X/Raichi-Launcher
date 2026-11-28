import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const fixture = await fs.mkdtemp(path.join(tmpdir(), 'raichi-profile-settings-'));
const require = createRequire(import.meta.url);
try {
  const output = path.join(fixture, 'repository.cjs');
  await build({stdin:{contents:"export {Repository} from './electron/repository';export {SharedControls,stampNamedOptionsVersion} from './electron/game/shared-controls';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:output,logLevel:'silent'});
  const { Repository, SharedControls, stampNamedOptionsVersion } = require(output);
  const repo = new Repository(path.join(fixture,'data'),path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});
  try {
    await repo.initialize();
    const setup = {name:'Source profile',version:'1.16.1',loader:'fabric',shared:false,playerName:'SettingsTest'};
    const source = await repo.create(setup);
    const sourceOptions = path.join(source.gameDirectory,'options.txt');
    const content = 'version:2567\nkey_key.forward:key.keyboard.i\nkey_key.use:key.mouse.4\nsoundCategory_master:0.35\nfov:0.7\nrenderDistance:12\nguiScale:2\ngraphicsMode:2\nlang:en_gb\nresourcePacks:["old.zip"]\n';
    await fs.writeFile(sourceOptions,content);
    const config = path.join(source.gameDirectory,'config','example');
    await fs.mkdir(config,{recursive:true});
    await fs.writeFile(path.join(config,'example.json'),'{"scale":2}');
    await fs.writeFile(path.join(config,'ignore.jar'),'unselected binary');
    await fs.mkdir(path.join(source.gameDirectory,'saves'));

    const automatic = await repo.create({...setup,name:'Automatic saved preferences'});
    assert.equal(automatic.independentControls,undefined);
    assert.match(await fs.readFile(path.join(automatic.gameDirectory,'options.txt'),'utf8'),/soundCategory_master:0.35/);
    assert.equal(await fs.readFile(path.join(automatic.gameDirectory,'config','example','example.json'),'utf8'),'{"scale":2}');
    const controls = new SharedControls(repo.directory,()=>repo.snapshot().preferences.linkedDirectory);
    await controls.beforeLaunch(automatic);
    const localSettings = 'version:2567\nkey_key.forward:key.keyboard.i\nsoundCategory_master:0.8\nfov:0.4\n';
    await fs.writeFile(path.join(automatic.gameDirectory,'options.txt'),localSettings);
    await controls.afterExit(automatic);
    await controls.beforeLaunch(automatic);
    assert.match(await fs.readFile(path.join(automatic.gameDirectory,'options.txt'),'utf8'),/soundCategory_master:0.8\nfov:0.4/);
    await controls.afterExit(automatic);

    const old = await repo.create({...setup,name:'Older profile',version:'1.8.9',loader:'vanilla',inherit:{profileId:source.id,kind:'controls'}});
    assert.equal(old.independentControls,true);
    assert.equal(await fs.readFile(path.join(old.gameDirectory,'options.txt'),'utf8'),'key_key.forward:23\nkey_key.use:-97\n');
    await assert.rejects(fs.access(path.join(old.gameDirectory,'config')),{code:'ENOENT'});

    const copied = await repo.create({...setup,name:'Matching profile',inherit:{profileId:source.id,kind:'settings'}});
    const copiedOptions = await fs.readFile(path.join(copied.gameDirectory,'options.txt'),'utf8');
    assert.match(copiedOptions,/soundCategory_master:0\.35/);
    assert.match(copiedOptions,/^version:2567\n/);
    assert.doesNotMatch(copiedOptions,/resourcePacks/);
    assert.equal(await fs.readFile(path.join(copied.gameDirectory,'config','example','example.json'),'utf8'),'{"scale":2}');
    await assert.rejects(fs.access(path.join(copied.gameDirectory,'config','example','ignore.jar')),{code:'ENOENT'});
    await assert.rejects(fs.access(path.join(copied.gameDirectory,'saves')),{code:'ENOENT'});

    const untouched = await repo.create({...setup,name:'Fresh profile',controls:'independent'});
    assert.equal(untouched.independentControls,true);
    await assert.rejects(fs.access(path.join(untouched.gameDirectory,'options.txt')),{code:'ENOENT'});
    if(process.argv[2]){
      const seeded = path.join(untouched.gameDirectory,'options.txt');
      await fs.writeFile(seeded,'key_key.forward:key.keyboard.i\r\nkey_key.use:key.mouse.4\r\n');
      await stampNamedOptionsVersion(untouched,path.resolve(process.argv[2]));
      assert.equal(await fs.readFile(seeded,'utf8'),'version:2567\r\nkey_key.forward:key.keyboard.i\r\nkey_key.use:key.mouse.4\r\n');
      await stampNamedOptionsVersion(untouched,path.resolve(process.argv[2]));
      assert.match(await fs.readFile(seeded,'utf8'),/^version:2567\r\nkey_/);
      await fs.unlink(seeded);
    }
    const count = repo.snapshot().profiles.length;
    const modern = await repo.create({...setup,version:'1.21.11',settings:{profileId:source.id}});
    const modernOptions = await fs.readFile(path.join(modern.gameDirectory,'options.txt'),'utf8');
    for(const setting of ['fov:0.7','soundCategory_master:0.35','renderDistance:12','guiScale:2','graphicsMode:2','lang:en_gb'])assert.ok(modernOptions.includes(setting),setting);
    assert.doesNotMatch(modernOptions,/^version:|resourcePacks/m);
    await assert.rejects(fs.access(path.join(modern.gameDirectory,'config')),{code:'ENOENT'});
    const legacySettings = await repo.create({...setup,version:'1.8.9',loader:'vanilla',settings:{profileId:source.id}});
    const legacyOptions = await fs.readFile(path.join(legacySettings.gameDirectory,'options.txt'),'utf8');
    assert.match(legacyOptions,/key_key.forward:23/);
    assert.match(legacyOptions,/fancyGraphics:true/);
    assert.match(legacyOptions,/soundCategory_master:0.35/);
    const oldSettings = await repo.create({...setup,version:'1.6.4',loader:'vanilla',settings:{profileId:source.id}});
    assert.match(await fs.readFile(path.join(oldSettings.gameDirectory,'options.txt'),'utf8'),/renderDistance:1\n/);

    const independent = await repo.create({...setup,controls:'independent',settings:{profileId:source.id}});
    const independentOptions = await fs.readFile(path.join(independent.gameDirectory,'options.txt'),'utf8');
    assert.match(independentOptions,/soundCategory_master:0.35/);
    assert.doesNotMatch(independentOptions,/key_/);
    const fresh = await repo.create({...setup,settings:false});
    await assert.rejects(fs.access(path.join(fresh.gameDirectory,'options.txt')),{code:'ENOENT'});
    assert.equal(fresh.independentControls,undefined);
    const emptySource = await repo.create({...setup,settings:{profileId:untouched.id}});
    await assert.rejects(fs.access(path.join(emptySource.gameDirectory,'options.txt')),{code:'ENOENT'});
    const alternate = await repo.createAlternate({profileId:source.id,playerName:'AlternateTest',shareKeybinds:true});
    assert.match(await fs.readFile(path.join(alternate.gameDirectory,'options.txt'),'utf8'),/soundCategory_master:0.35/);
    const playstyle = await repo.createPlaystyle({parentId:source.id,name:'Creative test',category:'building',playerName:'SettingsTest',shareKeybinds:true,useRecipe:false});
    assert.match(await fs.readFile(path.join(playstyle.gameDirectory,'options.txt'),'utf8'),/fov:0.7/);
    const latestTime = new Date(Date.now()+10_000);
    await fs.utimes(sourceOptions,latestTime,latestTime);
    const latest = await repo.create({...setup});
    assert.match(await fs.readFile(path.join(latest.gameDirectory,'options.txt'),'utf8'),/soundCategory_master:0.35/);
    const afterCopies = repo.snapshot().profiles.length;
    await assert.rejects(repo.create({...setup,inherit:{profileId:untouched.id,kind:'controls'}}),/no saved keybinds/);
    await assert.rejects(repo.create({...setup,settings:{profileId:'missing'}}),/profile.*(?:not found|no longer exists)/i);
    assert.equal(repo.snapshot().profiles.length,afterCopies);
    assert.ok(afterCopies>count);
    assert.equal(await fs.readFile(sourceOptions,'utf8'),content);
    console.log('PASS: automatic settings inheritance, version conversion, matching mod configuration, independent controls, opt-out, alternate accounts, Playstyles, latest source, saved edits and rollback.');
  } finally {
    repo.close();
  }
} finally {
  const resolved=await fs.realpath(fixture);
  const parent=await fs.realpath(tmpdir());
  if(path.dirname(resolved)!==parent||!path.basename(resolved).startsWith('raichi-profile-settings-'))throw Error('Unexpected test directory.');
  await fs.rm(resolved,{recursive:true,force:true});
}
