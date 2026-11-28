import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';

const parent=path.resolve(process.env.RAICHI_VERIFY_ROOT??'../verification');
const fixture=await fs.mkdtemp(path.join(parent,'playstyles-'));
const compiled=path.join(fixture,'services.cjs');
await build({stdin:{contents:"export * from './electron/repository';export * from './electron/profile-duplication';export * from './electron/playstyles';export * from './electron/content/installations';export * from './electron/content/modrinth';export * from './src/shared/playstyles';export * from './src/shared/playstyle-recipes';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:compiled});
const {Repository,ProfileDuplicationService,PlaystylesService,Installations,Modrinth,activeSetup,recipeFor}=createRequire(import.meta.url)(compiled);
const workspace=path.join(fixture,'workspace');
const open=()=>new Repository(workspace,path.join(fixture,'local'),path.join(fixture,'roaming'),()=>{});
let repo=open(),installs;
const checks=[];

async function waitForJob(id){
  for(let i=0;i<500;i++){
    const job=installs.list().find(job=>job.id===id);
    if(['successful','failed','canceled'].includes(job?.state))return job;
    await delay(100);
  }
  throw Error('The preset download did not settle.');
}

try{
  await repo.initialize();
  const root=await repo.create({name:'Existing Fabric',version:'1.21.11',loader:'fabric',playerName:'FixturePlayer',shared:false});
  const unrelated=await repo.create({name:'Existing older version',version:'1.16.1',loader:'fabric',playerName:'FixturePlayer',shared:false});
  const original=path.join(root.gameDirectory,'options.txt');
  await fs.writeFile(original,'key_key.forward:key.keyboard.i\n');
  repo.close();repo=open();await repo.initialize();
  assert.equal(activeSetup(repo.profile(root.id),repo.snapshot().profiles).id,root.id);
  assert.equal(await fs.readFile(original,'utf8'),'key_key.forward:key.keyboard.i\n');
  assert.equal(repo.profile(unrelated.id).gameDirectory,unrelated.gameDirectory);
  checks.push('Existing profiles reopen without migration of paths or files.');

  const create=(category,name,useRecipe=false,parentId=root.id)=>repo.createPlaystyle({parentId,category,name,playerName:'FixturePlayer',shareKeybinds:true,useRecipe});
  const [practice,main]=await Promise.all([create('speedrun','Practice'),create('speedrun','Main')]);
  const vanilla=await create('survival','Survival');
  const visuals=await create('visuals','Shader setup');
  assert.equal(visuals.playstyle.category,'visuals');
  assert.notEqual(visuals.gameDirectory,root.gameDirectory);
  for(const version of ['1.21.6','1.21.7','1.21.8','1.21.9','1.21.10','1.21.11','26.2','26.3'])assert.ok(recipeFor('performance',version,'fabric'));
  assert.equal(recipeFor('visuals','26.3','fabric'),undefined);
  checks.push('Max FPS has exact reviewed preset entries; Visuals creates an independent shader setup.');
  assert.equal(vanilla.loader,'vanilla');
  assert.equal(vanilla.launch.loaderVersion,'');
  assert.equal(new Set([root,main,practice,vanilla].map(row=>row.gameDirectory)).size,4);
  assert.equal(main.independentControls,undefined);
  await fs.writeFile(path.join(practice.gameDirectory,'options.txt'),'gamma:0.6\n');
  await repo.selectPlaystyle(root.id,practice.id);
  await assert.rejects(repo.selectPlaystyle(unrelated.id,practice.id),/Choose a setup/);
  await assert.rejects(repo.updateProfile(root.id,{version:'1.16.1'}),/separate profile/);
  repo.close();repo=open();await repo.initialize();
  assert.equal(activeSetup(repo.profile(root.id),repo.snapshot().profiles).id,practice.id);
  await repo.selectPlaystyle(root.id,root.id);
  assert.equal(await fs.readFile(original,'utf8'),'key_key.forward:key.keyboard.i\n');
  checks.push('Concurrent creation isolates same-category variants, Vanilla uses the Vanilla loader, and active selection survives reopening.');

  const copies=new ProfileDuplicationService(repo,fn=>fn());
  const review=await copies.review({profileId:practice.id,name:'Testing',groups:['options'],controls:'shared',playstyleParentId:root.id});
  const copy=await copies.apply({ticket:review.ticket});
  assert.deepEqual(copy.playstyle,{parentId:root.id,category:'speedrun'});
  assert.equal(await fs.readFile(path.join(copy.gameDirectory,'options.txt'),'utf8'),'gamma:0.6\n');
  await repo.updateProfile(copy.id,{name:'Renamed testing'});
  await assert.rejects(repo.removeProfile(root.id),/Manage Playstyles/);
  await repo.removeProfile(copy.id);
  assert.equal(repo.profile(root.id).activePlaystyleId,undefined);
  assert.equal(await fs.readFile(path.join(copy.gameDirectory,'options.txt'),'utf8'),'gamma:0.6\n');
  checks.push('Selective duplication and rename preserve identity. Removing a selected variant falls back to the parent and keeps the original files.');

  assert.equal(recipeFor('pvp','1.16.1','fabric'),undefined);
  assert.equal(recipeFor('pvp','1.21.11','forge'),undefined);
  assert.throws(()=>create('pvp','Missing preset',true,unrelated.id),/base setup/);
  const pending=await create('pvp','Performance',true);
  assert.equal(pending.playstyle.recipe.state,'pending');
  assert.equal(activeSetup(repo.profile(root.id),repo.snapshot().profiles).id,root.id);
  await assert.rejects(repo.selectPlaystyle(root.id,pending.id),/Choose a setup/);
  const recipe=recipeFor('pvp','1.21.11','fabric');
  const pin=recipe.files[0];
  let wrongDownload=true,wrongMetadata=true;
  const fetcher=async(url,init)=>{
    const target=new URL(url);
    if(target.hostname==='cdn.modrinth.com'&&wrongDownload)return new Response(Buffer.from('bad download'));
    const response=await fetch(url,init);
    if(wrongMetadata&&target.pathname===`/v2/version/${pin.versionId}`&&response.ok){
      const version=await response.json();version.files[0].hashes.sha512='a'.repeat(128);return Response.json(version);
    }
    return response;
  };
  if(process.argv.includes('--live')){
    installs=new Installations(repo,new Modrinth(fetcher),()=>{});await installs.initialize();
    let service=new PlaystylesService(repo,installs);
    let preview=await service.review(pending.id);
    assert.ok(preview.plan.blockers.some(message=>/metadata differs/.test(message)));
    await assert.rejects(service.install(preview.ticket),/blockers/);
    installs.close();wrongMetadata=false;
    installs=new Installations(repo,new Modrinth(fetcher),()=>{});await installs.initialize();
    service=new PlaystylesService(repo,installs);
    preview=await service.review(pending.id);
    assert.deepEqual(preview.plan.blockers,[]);
    const failed=await waitForJob((await service.install(preview.ticket)).id);
    assert.equal(failed.state,'failed');
    await assert.rejects(service.finish(pending.id),/missing or changed/);
    assert.equal(activeSetup(repo.profile(root.id),repo.snapshot().profiles).id,root.id);
    wrongDownload=false;
    const retried=await service.review(pending.id);
    const success=await waitForJob((await service.install(retried.ticket)).id);
    assert.equal(success.state,'successful',success.error);
    const recovered=new PlaystylesService(repo,installs);
    assert.equal((await recovered.review(pending.id)).plan.files[0].present,true);
    const activated=await recovered.finish(pending.id);
    assert.equal(activated.playstyle.recipe.state,'installed');
    assert.equal(activeSetup(repo.profile(root.id),repo.snapshot().profiles).id,pending.id);
    assert.equal(await fs.readFile(original,'utf8'),'key_key.forward:key.keyboard.i\n');
    checks.push('Live Modrinth metadata, exact hash pin, failed download/rollback, reviewed retry, restart recovery and successful activation passed.');
    for(const version of ['1.21.6','1.21.7','1.21.8','1.21.9','1.21.10','26.2','26.3']){
      const base=await repo.create({name:'Preset fixture '+version,version,loader:'fabric',shared:false,playerName:'FixturePlayer'});
      const child=await create('performance','Max FPS preset '+version,true,base.id);
      const review=await recovered.review(child.id);
      assert.deepEqual(review.plan.blockers,[]);
      const installed=await waitForJob((await recovered.install(review.ticket)).id);
      assert.equal(installed.state,'successful',installed.error);
      await recovered.finish(child.id);
      assert.equal(activeSetup(repo.profile(base.id),repo.snapshot().profiles).id,child.id);
      const preset=recipeFor('building',version,'fabric').files[0];
      assert.equal((await fs.stat(path.join(child.gameDirectory,'mods',preset.name))).size,preset.size);
      checks.push('Published preset bytes verified and installed for Fabric '+version+' in a separate setup.');
    }
  }
  console.log(JSON.stringify({result:'PASS',checks,live:process.argv.includes('--live'),fixture},null,2));
}finally{installs?.close();repo.close();}
