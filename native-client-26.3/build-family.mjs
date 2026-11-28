/** Compile a candidate against exact upstream artifacts. Never deploy a candidate. */
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';
import {calendarRelease,guiApiShape} from '../raichi-source/scripts/native-version-policy.mjs';

const [version, jdk, cache, output, apiVersion, loaderVersion] = process.argv.slice(2);
assert.ok(calendarRelease(version),'Expected an official calendar-style release ID.');
assert.ok([jdk, cache, output].every(value => value && path.isAbsolute(value)));
assert.match(apiVersion ?? '', /^\d+\.\d+\.\d+\+[\d.]+$/);
assert.ok(apiVersion.endsWith('+' + version));
assert.match(loaderVersion ?? '', /^\d+\.\d+\.\d+$/);
const base = import.meta.dirname;
const run = promisify(execFile);
const jar = path.join(jdk, 'jar.exe');
const javac = path.join(jdk, 'javac.exe');
const sha = (bytes, algorithm) => createHash(algorithm).update(bytes).digest('hex');
const allowed = new Set(['piston-meta.mojang.com','piston-data.mojang.com','libraries.minecraft.net','maven.fabricmc.net','meta.fabricmc.net']);
async function fetchBytes(url, limit) {
  const parsed = new URL(url);
  assert.ok(parsed.protocol === 'https:' && allowed.has(parsed.hostname) && !parsed.username && !parsed.password, 'Untrusted upstream artifact URL');
  const response = await fetch(parsed, {redirect:'error', signal:AbortSignal.timeout(120000)});
  if (!response.ok) throw Error(`HTTP ${response.status}: ${url}`);
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw Error('Artifact exceeds its size limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function checkedArtifact(url, expected, algorithm, destination, limit, existing) {
  assert.match(expected, algorithm === 'sha1' ? /^[a-f0-9]{40}$/ : /^[a-f0-9]{64}$/);
  for (const file of [existing, destination].filter(Boolean)) {
    const bytes = await fs.readFile(file).catch(() => null);
    if (bytes && sha(bytes, algorithm) === expected) return file;
  }
  const bytes = await fetchBytes(url, limit);
  assert.equal(sha(bytes, algorithm), expected, `Checksum mismatch: ${url}`);
  await fs.mkdir(path.dirname(destination), {recursive:true});
  await fs.writeFile(destination, bytes, {flag:'wx'});
  return destination;
}
async function fabricArtifact(url, destination, existing) {
  const expected = (await fetchBytes(url + '.sha256', 1024)).toString('utf8').trim().toLowerCase();
  return checkedArtifact(url, expected, 'sha256', destination, 48*1024*1024, existing);
}
function inside(root, relative) {
  const file=path.resolve(root,relative);
  assert.ok(file.startsWith(path.resolve(root)+path.sep),'Unsafe artifact location');
  return file;
}
await fs.mkdir(output);
const inputs = path.join(output, 'inputs');
await fs.mkdir(inputs);
const manifest = JSON.parse(await fetchBytes('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', 8*1024*1024));
const release = manifest.versions.find(row => row.id === version && row.type === 'release');
assert.ok(release, 'Not an official Minecraft release');
const metadataFile = await checkedArtifact(release.url, release.sha1, 'sha1', path.join(inputs,'minecraft.json'), 8*1024*1024, path.join(cache,'versions',version,version+'.json'));
const metadata=JSON.parse(await fs.readFile(metadataFile,'utf8'));
assert.equal(metadata.id,version);
assert.equal(metadata.javaVersion.majorVersion,25,'Revisit the adapter when the required Java version changes');
const game=metadata.downloads.client;
const minecraft=await checkedArtifact(game.url,game.sha1,'sha1',path.join(inputs,'minecraft.jar'),game.size+1024,path.join(cache,'versions',version,version+'.jar'));
const libraries=[];
for(const row of metadata.libraries){
  const artifact=row.downloads?.artifact;
  if(!artifact || row.name.split(':').length!==3)continue;
  if(row.rules){
    let accepted=false;
    for(const rule of row.rules){
      if(rule.features || rule.os && (rule.os.name && rule.os.name!=='windows' || rule.os.arch || rule.os.version))continue;
      accepted=rule.action==='allow';
    }
    if(!accepted)continue;
  }
  libraries.push(await checkedArtifact(artifact.url,artifact.sha1,'sha1',inside(inputs,'libraries/'+artifact.path),artifact.size+1024,inside(cache,'libraries/'+artifact.path)));
}
const maven='https://maven.fabricmc.net/net/fabricmc';
const loaderPath=`fabric-loader/${loaderVersion}/fabric-loader-${loaderVersion}.jar`;
const loader=await fabricArtifact(`${maven}/${loaderPath}`,path.join(inputs,'fabric-loader.jar'),inside(cache,'libraries/net/fabricmc/'+loaderPath));
// The exact loader profile selects its own Mixin version. It is a compile-time
// dependency, provided at runtime by Fabric Loader rather than bundled twice.
const loaderProfile=JSON.parse(await fetchBytes(`https://meta.fabricmc.net/v2/versions/loader/${version}/${loaderVersion}/profile/json`,2*1024*1024));
const mixinRows=loaderProfile.libraries.filter(row=>typeof row.name==='string'&&/^net\.fabricmc:sponge-mixin:[\w.+-]+$/.test(row.name));
assert.equal(mixinRows.length,1,'The selected loader must provide exactly one Mixin library');
const mixinVersion=mixinRows[0].name.split(':')[2];
const mixinPath=`sponge-mixin/${mixinVersion}/sponge-mixin-${mixinVersion}.jar`;
const mixin=await fabricArtifact(`${maven}/${mixinPath}`,path.join(inputs,'sponge-mixin.jar'),inside(cache,'libraries/net/fabricmc/'+mixinPath));
const apiPath=`fabric-api/fabric-api/${apiVersion}/fabric-api-${apiVersion}.jar`;
const api=await fabricArtifact(`${maven}/${apiPath}`,path.join(inputs,'fabric-api.jar'),undefined);
const listed=(await run(jar,['tf',api],{windowsHide:true})).stdout.split(/\r?\n/);
const modules=listed.filter(file=>/^META-INF\/jars\/fabric-(api-base|key-mapping-api-v1|lifecycle-events-v1|rendering-v1)-[\w.+-]+\.jar$/.test(file));
assert.equal(modules.length,4);
await run(jar,['xf',api,...modules],{cwd:inputs,windowsHide:true});
const classpath=[minecraft,loader,mixin,...modules.map(file=>inside(inputs,file)),...libraries].join(path.delimiter);
const classes=path.join(output,'classes');
await fs.mkdir(classes);
const sources=(await fs.readdir(path.join(base,'src'),{recursive:true})).filter(file=>file.endsWith('.java')).map(file=>path.join(base,'src',file));
// Local appearance's committed-file contract is shared with the premium client.
sources.push(path.resolve(base,'../native-client/src/client/java/in/raichi/client/cosmetic/LocalSkinFiles.java'));
// Detect signatures from the exact verified game. This also covers later releases
// that retain either API shape without adding an explicit version rule.
const javap=path.join(jdk,'javap.exe');
const [classNames,minecraftApi,guiApi]=await Promise.all([
  run(jar,['tf',minecraft],{windowsHide:true,maxBuffer:16*1024*1024}),
  run(javap,['-classpath',minecraft,'net.minecraft.client.Minecraft'],{windowsHide:true,maxBuffer:4*1024*1024}),
  run(javap,['-classpath',minecraft,'net.minecraft.client.gui.Gui'],{windowsHide:true,maxBuffer:4*1024*1024}),
]);
const apiShape=guiApiShape({minecraft:minecraftApi.stdout,gui:guiApi.stdout,classes:new Set(classNames.stdout.split(/\r?\n/))});
const skinSignatures=await Promise.all(['net.minecraft.client.player.AbstractClientPlayer','net.minecraft.client.multiplayer.PlayerInfo'].map(async owner=>{
  const result=await run(javap,['-classpath',minecraft,owner],{windowsHide:true,maxBuffer:2*1024*1024});
  assert.ok(result.stdout.includes('class '+owner+' ')&&!result.stdout.includes('interface '+owner+' '),`Expected a concrete/abstract game class for ${owner}`);
  assert.match(result.stdout,/public net\.minecraft\.world\.entity\.player\.PlayerSkin getSkin\(\);/,`Minecraft changed ${owner}.getSkin; review the skin mixin before building.`);
  return owner+'.getSkin():PlayerSkin';
}));
await fs.writeFile(path.join(output,'api-shape.json'),JSON.stringify({minecraft:version,...apiShape,skinSignatures},null,2)+'\n');
async function syntaxFor(files){
  if(apiShape.screen==='split'&&apiShape.graphics==='extractor')return files;
  const generated=path.join(output,'generated-api-adapter');await fs.mkdir(generated,{recursive:true});
  return Promise.all(files.map(async file=>{
    const input=await fs.readFile(file,'utf8');
    let text=input;
    if(apiShape.screen==='legacy')text=text.replaceAll('client.gui.overlay()','client.getOverlay()').replaceAll('client.gui.screen()','client.screen')
      .replaceAll('client.gui.setScreen(','client.setScreen(').replaceAll('minecraft.gui.setScreen(','minecraft.setScreen(')
      .replaceAll('client.gui.hud.isHidden()','client.options.hideGui')
      .replaceAll('import net.minecraft.client.gui.Hud;','import net.minecraft.client.gui.Gui;')
      .replaceAll('Hud.getMobEffectSprite(','Gui.getMobEffectSprite(');
    if(apiShape.graphics==='direct')text=text.replaceAll('GuiGraphicsExtractor','GuiGraphics')
      .replaceAll('graphics.text(','graphics.drawString(').replaceAll('graphics.centeredText(','graphics.drawCenteredString(').replaceAll('extractRenderState(','render(');
    const destination=path.join(generated,path.basename(file));await fs.writeFile(destination,text,{flag:'wx'});return destination;
  }));
}
async function compile(source, destination){
  try{await run(javac,['-J-Xmx384m','-J-XX:ActiveProcessorCount=2','--release','25','-proc:none','-encoding','UTF-8','-classpath',classpath,'-d',destination,...await syntaxFor(source)],{windowsHide:true,maxBuffer:4*1024*1024});}
  catch(error){process.stderr.write(error.stderr??'');throw Error(`API compatibility check failed for ${version}`);}
}
await compile(sources,classes);
const mod=JSON.parse(await fs.readFile(path.join(base,'resources/fabric.mod.json'),'utf8'));
mod.version=`0.4.0-hud-mc${version}`;
mod.description=`FPS, coordinates, native armor/effects, local Skin Studio synchronization and HUD settings for Minecraft ${version}.`;
mod.depends.minecraft=`=${version}`;
mod.depends.fabricloader=`>=${loaderVersion}`;
mod.jars=[{file:`META-INF/jars/fabric-api-${version}.jar`}];
await fs.mkdir(path.join(classes,'META-INF/jars'),{recursive:true});
await fs.copyFile(api,path.join(classes,mod.jars[0].file));
await fs.copyFile(path.join(base,'resources/raichi-next.client.mixins.json'),path.join(classes,'raichi-next.client.mixins.json'));
await fs.writeFile(path.join(classes,'fabric.mod.json'),JSON.stringify(mod,null,2)+'\n');
const target=path.join(output,`raichi-client-${version}.jar`);
await run(jar,['--create','--file',target,'--date','2026-11-21T00:00:00Z','-C',classes,'.'],{windowsHide:true});
if(process.argv.includes('--verification')){
  const verification=path.join(output,'verification-classes');
  await fs.mkdir(verification);
  await compile([path.join(base,'verification/VerifyHud.java')],verification);
  const fixture=JSON.parse(await fs.readFile(path.join(base,'verification/fabric.mod.json'),'utf8'));
  fixture.depends.minecraft=`=${version}`;
  fixture.depends['raichi-client']=`=${mod.version}`;
  await fs.writeFile(path.join(verification,'fabric.mod.json'),JSON.stringify(fixture,null,2)+'\n');
  await run(jar,['--create','--file',path.join(output,'verification.jar'),'-C',verification,'.'],{windowsHide:true});
}
console.log(JSON.stringify({minecraft:version,candidate:target,sha256:sha(await fs.readFile(target),'sha256'),apiVersion,loaderVersion,status:'needs-gameplay-test'},null,2));
