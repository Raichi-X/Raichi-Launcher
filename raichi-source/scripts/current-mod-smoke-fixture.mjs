import {promises as fs,createReadStream,constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const ignoredPath=/(?:^|[\\/])[^\\/]*(?:account|credential|password|token|session|auth|server|skin|social|friend|cache|logs?|replays?|waypoints?|bookmark|structure|player|clientcommands|meteor)[^\\/]*(?:[\\/]|$)/i;
const privateSetting=/(?:["']?(?:access[_-]?token|refresh[_-]?token|client[_-]?token|api[_-]?key|password|authorization|secret|auth[_-]?token|token|serverAddress|serverIP|lastServer|autoConnect|auto_connect|waypoints|deathLocations|savedLocations|serverProfiles)["']?\s*[:=])/i;
const optionKeys=new Set(['resourcePacks','incompatibleResourcePacks','renderDistance','simulationDistance','guiScale','graphicsMode','particles','ao','mipmapLevels','cloudRenderMode','biomeBlendRadius','entityDistanceScaling','entityShadows','forceUnicodeFont']);
const normalName=name=>name!=='.'&&name!=='..'&&!/[\\/:\x00-\x1f<>"|?*]/.test(name);
async function regularDirectory(directory){const stat=await fs.lstat(directory);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Smoke source must be a normal directory: '+directory);}
async function hash(file){const digest=createHash('sha256');for await(const bytes of createReadStream(file))digest.update(bytes);return digest.digest('hex');}
function same(a,b){return a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs;}
async function copyFile(source,target,maxBytes){
  const before=await fs.lstat(source);if(!before.isFile()||before.isSymbolicLink()||before.size>maxBytes)throw Error('Smoke source is linked, unsupported or too large: '+source);
  const sha256=await hash(source);await fs.mkdir(path.dirname(target),{recursive:true});await fs.copyFile(source,target,constants.COPYFILE_EXCL);
  const after=await fs.lstat(source);if(!same(before,after)||sha256!==await hash(target))throw Error('Smoke source changed while copying: '+source);
  return {file:path.basename(source),bytes:before.size,sha256};
}

export async function snapshotActiveMods(original){
  await regularDirectory(original);const directory=path.join(original,'mods');await regularDirectory(directory);
  const names=(await fs.readdir(directory)).filter(name=>/\.jar$/i.test(name)).sort();if(names.length>512)throw Error('The source exceeds the 512-JAR smoke limit.');
  const rows=[];let total=0;
  for(const name of names){if(!normalName(name))throw Error('Unsupported active mod filename.');const file=path.join(directory,name),stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024**2||(total+=stat.size)>512*1024**2)throw Error('The active mod set contains linked, oversized or unsupported sources.');rows.push({file:name,bytes:stat.size,sha256:await hash(file)});}
  return rows;
}
export async function assertActiveModsUnchanged(original,before){const after=await snapshotActiveMods(original);if(JSON.stringify(after)!==JSON.stringify(before))throw Error('The original active mod set changed during the smoke test.');return after;}

export async function cloneCurrentModFixture(original,game){
  const mods=await snapshotActiveMods(original),copied=[],omitted=[],selectedPacks=[];let configBytes=0,configFiles=0,packBytes=0,pathsSeen=0;
  await regularDirectory(game);await fs.mkdir(path.join(game,'mods'),{recursive:true});
  for(const mod of mods){const row=await copyFile(path.join(original,'mods',mod.file),path.join(game,'mods',mod.file),128*1024**2);if(row.sha256!==mod.sha256)throw Error('An active mod changed before its clone was created.');}
  const config=path.join(original,'config');
  if(await fs.lstat(config).catch(error=>error.code==='ENOENT'?null:Promise.reject(error))){
    await regularDirectory(config);
    async function visit(relative=''){
      const directory=path.join(config,relative),names=(await fs.readdir(directory)).sort();
      if(names.length>1000)throw Error('Too many configuration paths for a bounded smoke clone.');
      for(const name of names){if(++pathsSeen>5000)throw Error('Configuration path inspection exceeded its 5000-path limit.');const rel=relative?relative+'/'+name:name;if(!normalName(name))throw Error('Unsupported configuration filename.');
        if(ignoredPath.test(rel)||relative.split('/').length>5){omitted.push({path:rel,reason:'Private, session, location, account or unnecessary configuration path'});continue;}
        const source=path.join(config,rel),stat=await fs.lstat(source);
        if(stat.isSymbolicLink())throw Error('Configuration source includes a linked path: '+rel);
        if(stat.isDirectory()){await visit(rel);continue;}
        if(!stat.isFile()||!/\.(?:json5?|toml|properties|cfg|conf|ini|ya?ml|txt)$/i.test(name)||stat.size>2*1024**2){omitted.push({path:rel,reason:'Not a bounded text configuration'});continue;}
        if(++configFiles>500||(configBytes+=stat.size)>32*1024**2)throw Error('Configuration clone exceeded its 500-file/32-MiB limit.');
        const bytes=await fs.readFile(source),text=bytes.toString('utf8');
        if(name.toLowerCase()==='iris.properties'&&/^enableShaders\s*=\s*true\s*$/mi.test(text))throw Error('The active Iris shader needs a separately reviewed shader fixture; no game was started.');
        if(text.includes('\0')||privateSetting.test(text)){omitted.push({path:rel,reason:'Credential, server connection or automatic connection settings excluded'});continue;}
        const row=await copyFile(source,path.join(game,'config',rel),2*1024**2);copied.push({...row,file:rel});
      }
    }
    await visit();
  }
  const optionsFile=path.join(original,'options.txt'),stat=await fs.lstat(optionsFile);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>2*1024**2)throw Error('Options source must be a normal bounded file.');
  const sourceOptions=await fs.readFile(optionsFile,'utf8'),options=sourceOptions.split(/\r?\n/).filter(line=>optionKeys.has(line.slice(0,line.indexOf(':'))));
  const packLine=options.find(line=>line.startsWith('resourcePacks:'));let selected=[];
  if(packLine){try{selected=JSON.parse(packLine.slice('resourcePacks:'.length));if(!Array.isArray(selected)||selected.some(value=>typeof value!=='string'))throw Error();}catch{throw Error('The source resource-pack selection could not be read.');}}
  for(const value of selected){if(!value.startsWith('file/'))continue;const name=value.slice(5);if(!normalName(name))throw Error('Selected pack does not use a single safe filename.');
    const source=path.join(original,'resourcepacks',name);await regularDirectory(path.dirname(source));const info=await fs.lstat(source);if(!info.isFile()||info.isSymbolicLink()||!/\.zip$/i.test(name))throw Error('Selected resource-pack smoke imports require normal ZIP files.');
    if((packBytes+=info.size)>512*1024**2)throw Error('Selected resource packs exceed the 512 MiB smoke limit.');selectedPacks.push(await copyFile(source,path.join(game,'resourcepacks',name),256*1024**2));
  }
  // Match visual settings while preventing onboarding/fullscreen from obstructing the title-only check.
  await fs.writeFile(path.join(game,'options.txt'),options.join('\n')+'\nonboardAccessibility:false\npauseOnLostFocus:false\nfullscreen:false\n',{flag:'wx'});
  return {originalMods:mods,configurationFiles:copied,omissions:omitted,selectedPacks,optionsKeys:options.map(line=>line.slice(0,line.indexOf(':'))),optionsSourceSha256:createHash('sha256').update(sourceOptions).digest('hex'),fixtureOverrides:['onboardAccessibility:false','pauseOnLostFocus:false','fullscreen:false','runtime max RAM3072MiB/min256MiB','bundled Raichi client .18 replaces only the cloned managed client'],scope:'Active original JARs plus bounded nonprivate text configs and selected local resource-pack ZIPs. No saves, server lists, accounts, tokens, skins, replays or location data. Built-in mod packs stay selected. Enabled shaders require a separate reviewed fixture.'};
}
