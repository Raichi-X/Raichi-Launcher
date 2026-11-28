import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {plainReleaseFile,sourceInputs,inspectReleaseZip,verifyDeclaredCapabilities} from './release-v70-gates.mjs';
export const PUBLIC_VERSION='2.0.0-preview.71';
export const PUBLIC_APP_ID='in.raichi.launcher.publictest';
export const PUBLIC_GUID='c5fa06a5-9d3b-4fa9-9774-a5fdb9cbe171';
export const PUBLIC_SHORTCUT='Raichi Public Test';
export const hash=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex');
export const option=(name,args=process.argv)=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
export function publicInstallerConfig(output){return{
  appId:PUBLIC_APP_ID,extraMetadata:{name:'raichi-public-test'},
  directories:{output},npmRebuild:false,
  win:{target:[{target:'nsis',arch:['x64']}],icon:'resources/raichi.ico',signAndEditExecutable:true,signExecutable:false},
  toolsets:{nsis:'0.0.0',winCodeSign:'1.1.0'},
  artifactName:'Raichi-Public-Test-Setup-${version}-x64.exe',
  nsis:{guid:PUBLIC_GUID,oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,
    createDesktopShortcut:true,createStartMenuShortcut:true,shortcutName:PUBLIC_SHORTCUT,
    uninstallDisplayName:'Raichi Public Test',deleteAppDataOnUninstall:false,runAfterFinish:false,packElevateHelper:false,
    installerIcon:'resources/raichi.ico',uninstallerIcon:'resources/raichi.ico',installerHeaderIcon:'resources/raichi.ico'},
};}
export async function verifyPublicInputs(root,{checkpoint,checkpointHash,artifact,version,nativeHash}){
  if(!checkpoint||!artifact||!version||!/^[a-f0-9]{64}$/i.test(checkpointHash??'')||!/^[a-f0-9]{64}$/i.test(nativeHash??''))throw Error('Supply the immutable native checkpoint, artifact, explicit version and both SHA-256 values.');
  for(const file of[checkpoint,artifact])await plainReleaseFile(path.resolve(file));
  if(/(?:[\\/]native-client[\\/]build[\\/]|[\\/]resources[\\/]client[\\/])/i.test(path.resolve(artifact)))throw Error('Select the immutable accepted native artifact, not mutable build/staging output.');
  if(await hash(checkpoint)!==checkpointHash.toLowerCase()||await hash(artifact)!==nativeHash.toLowerCase())throw Error('Accepted native bytes changed.');
  const accepted=JSON.parse(await fs.readFile(checkpoint,'utf8'));
  if(!['PASS','ACCEPTED_SCOPED_CHECKPOINT'].includes(accepted.status??accepted.result)||accepted.nativeSha256!==nativeHash.toLowerCase()||(accepted.version??accepted.nativeVersion)!==version)throw Error('Native checkpoint identity or scoped acceptance is incomplete.');
  const meta=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
  if(meta.version!==PUBLIC_VERSION)throw Error('Explicitly stage the public preview version before packaging.');
  const config=JSON.parse(await fs.readFile(path.join(root,'service-config.json'),'utf8'));
  if(JSON.stringify(Object.keys(config).sort())!==JSON.stringify(['schema','microsoftClientId','serviceOrigin','skinNetworkOrigin'].sort())||config.schema!==1||['microsoftClientId','serviceOrigin','skinNetworkOrigin'].some(key=>config[key]!==''))throw Error('Public phase-one configuration must be the blank reviewed template; no private account/service setup may ship.');
  const registry=JSON.parse(await fs.readFile(path.join(root,'src/shared/client-builds.json'),'utf8'));
  if(registry.schema!==1||registry.builds?.length!==1)throw Error('One exact accepted client registry is required.');
  const row=registry.builds[0];if(row.minecraft!=='1.21.11'||row.loader!=='fabric'||row.clientVersion!==version||row.sha256!==nativeHash.toLowerCase()||!/^[\w.+-]+\/[\w.+-]+\/[\w.+-]+\.jar$/.test(row.file))throw Error('Staged native registry differs from the accepted artifact.');
  if(await hash(path.join(root,'resources/client',row.file))!==nativeHash.toLowerCase())throw Error('Staged client JAR changed.');
  const entries=inspectReleaseZip(await fs.readFile(artifact));
  function inspect(entries,depth=0){if(depth>3)throw Error('Native nested archive depth exceeded.');for(const[name,item]of entries){if(/verification/i.test(name))throw Error('Verification classes/resources cannot ship in the native client.');if(name.endsWith('.jar'))inspect(inspectReleaseZip(item.read()),depth+1);}}inspect(entries);
  const fabric=JSON.parse(entries.get('fabric.mod.json')?.read().toString('utf8')??'{}');if(fabric.version!==version)throw Error('Native compiled metadata version differs.');
  verifyDeclaredCapabilities(fabric,row.capabilities??[]);
  const inputs=await sourceInputs(root,'launcher');
  const readme=path.join(root,'docs/PUBLIC_TEST_V71.md');await plainReleaseFile(readme);inputs.push({path:'docs/PUBLIC_TEST_V71.md',bytes:(await fs.stat(readme)).size,sha256:await hash(readme)});inputs.sort((a,b)=>a.path.localeCompare(b.path));
  const newest=Math.max(...await Promise.all(inputs.filter(row=>row.path.startsWith('src/')||row.path.startsWith('public/')||['index.html','package.json'].includes(row.path)).map(row=>fs.stat(path.join(root,row.path)).then(s=>s.mtimeMs))));
  const electronNewest=Math.max(...await Promise.all(inputs.filter(row=>row.path.startsWith('electron/')||row.path.startsWith('src/shared/')||['scripts/build-electron.mjs','package.json'].includes(row.path)).map(row=>fs.stat(path.join(root,row.path)).then(s=>s.mtimeMs))));
  for(const[file,time]of[['dist/index.html',newest],['dist-electron/main.cjs',electronNewest],['dist-electron/preload.cjs',electronNewest]])if((await fs.stat(path.join(root,file))).mtimeMs<time)throw Error('Rebuild the final source before packaging: '+file);
  return{schema:1,status:'PASS',kind:'public-test-inputs',version:PUBLIC_VERSION,nativeVersion:version,nativeSha256:nativeHash.toLowerCase(),checkpoint:path.resolve(checkpoint),checkpointSha256:checkpointHash.toLowerCase(),artifact:path.resolve(artifact),inputs,created:new Date().toISOString()};
}
