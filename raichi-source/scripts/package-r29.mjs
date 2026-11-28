import {promises as fs,readFileSync,openSync,readSync,closeSync,fstatSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {verifyPackage} from './verify-package.mjs';
import {verifyCompanionBundle} from './verify-companion-bundle.mjs';
import {companionResourceOverrides} from './companion-package-config.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const packageMeta=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8'));
const preview=packageMeta.version.match(/^2\.0\.0-preview\.(\d+)$/)?.[1];
if(!preview)throw new Error('The package must have an explicit Raichi preview version.');
if(require('electron-builder/package.json').version!=='26.18.0')throw new Error('Review the pinned builder before packaging this preview.');
const companionBundle=process.env.RAICHI_COMPANION_BUNDLE;
if(packageMeta.raichiBundledAi===true&&(!companionBundle||!path.isAbsolute(companionBundle)))throw new Error('Set RAICHI_COMPANION_BUNDLE to the absolute verified bundle folder before packaging with bundled AI.');
const includedAi=packageMeta.raichiBundledAi===true?verifyCompanionBundle(companionBundle):null;

const mode=process.argv.includes('--installer')?'installer':process.argv.includes('--zip')?'zip':process.argv.includes('--dir')?'dir':undefined;
if(!mode||process.argv.filter(value=>['--installer','--zip','--dir'].includes(value)).length!==1)throw new Error('Choose exactly one output: --installer, --zip or --dir.');
const reuseArgument=process.argv.indexOf('--reuse-app');
const prepackaged=reuseArgument>=0?process.argv[reuseArgument+1]:undefined;
if(prepackaged&&!path.isAbsolute(prepackaged))throw new Error('--reuse-app must point to an absolute packaged app folder.');
if(prepackaged&&!['installer','zip'].includes(mode))throw new Error('--reuse-app is supported for installer or portable ZIP output only.');
const outputArgument=process.argv.indexOf('--output');
const requestedOutput=outputArgument>=0?process.argv[outputArgument+1]:undefined;
if(requestedOutput&&!path.isAbsolute(requestedOutput))throw new Error('The package output must be an absolute path.');
const output=path.resolve(requestedOutput??path.join(root,packageMeta.build.directories.output));
if(!new RegExp(`(^|[-_])v${preview}($|[-_])`,'i').test(path.basename(output)))throw new Error(`Use a dedicated v${preview} output folder.`);
const sourceRelative=path.relative(root,output);
const outputsRelative=path.relative(path.join(root,'outputs'),output);
const insideRoot=!sourceRelative.startsWith('..'+path.sep)&&sourceRelative!=='..'&&!path.isAbsolute(sourceRelative);
const insideOutputs=!outputsRelative.startsWith('..'+path.sep)&&outputsRelative!=='..'&&!path.isAbsolute(outputsRelative);
if(insideRoot&&!insideOutputs)throw new Error('Keep release output outside the editable launcher source tree.');
// Model-bearing installers can exceed a gigabyte; hash them without allocating
// one equally large Buffer on the PC that is also running the launcher.
const hash=file=>{const fd=openSync(file,'r'),size=fstatSync(fd).size,digest=createHash('sha256'),chunk=Buffer.alloc(1024*1024);let position=0;try{while(position<size){const wanted=Math.min(chunk.length,size-position),read=readSync(fd,chunk,0,wanted,position);if(read!==wanted)throw Error('Incomplete package artifact while hashing.');digest.update(chunk.subarray(0,read));position+=read;}return digest.digest('hex');}finally{closeSync(fd);}};

const config=JSON.parse(readFileSync(path.join(root,'service-config.json'),'utf8'));
if(config.schema!==1||Object.keys(config).sort().join(',')!=='microsoftClientId,schema,serviceOrigin,skinNetworkOrigin'||config.microsoftClientId!==''||config.serviceOrigin!==''||typeof config.skinNetworkOrigin!=='string')throw new Error('Public preview packaging expects only a public skin network address and blank account service fields.');
if(config.skinNetworkOrigin){
  const origin=new URL(config.skinNetworkOrigin);
  if(origin.protocol!=='https:'||origin.origin!==config.skinNetworkOrigin||origin.port||!origin.hostname.includes('.')||origin.hostname.endsWith('.')||/^\d+(\.\d+){3}$/.test(origin.hostname)||origin.hostname.includes(':'))throw Error('Use a public HTTPS skin network origin without credentials, port or path.');
  const get=async route=>{
    const response=await fetch(new URL(route,origin),{redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok||!response.body)throw Error('The public Java skin service did not answer its release check.');
    let size=0;const chunks=[];
    for await(const chunk of response.body){size+=chunk.byteLength;if(size>65536)throw Error('Skin network reply was too large.');chunks.push(chunk);}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  };
  const [health,metadata]=await Promise.all([get('/health'),get('/')]);
  if(health?.ok!==true||health.protocol!==2||health.vanillaResolver!==true||!Array.isArray(metadata?.skinDomains)||!metadata.skinDomains.includes(origin.hostname)||!/^-----BEGIN PUBLIC KEY-----/.test(metadata.signaturePublickey??''))throw Error('The Java skin service did not pass protocol and domain verification.');
}
const registry=JSON.parse(readFileSync(path.join(root,'src/shared/client-builds.json'),'utf8'));
if(registry.schema!==1||!Array.isArray(registry.builds))throw new Error('The native client registry has an invalid schema.');
const clientTargets=new Set();
for(const build of registry.builds){
  const target=`${build.loader}/${build.minecraft}`;
  if(!/^[\w.+-]{1,80}$/.test(build.minecraft)||build.loader!=='fabric'||build.status!=='startup-verified'||clientTargets.has(target)||!/^raichi-client[\w.+-]*\.jar$/.test(build.filename)||build.file!==`${target}/${build.filename}`||!/^([a-f0-9]{64})$/i.test(build.sha256))throw new Error('The bundled client registry contains an unsupported or unverified entry.');
  clientTargets.add(target);
  if(hash(path.join(root,'resources/client',build.file))!==build.sha256.toLowerCase())throw new Error('The bundled native client checksum does not match its registry.');
}

try{if((await fs.readdir(output)).length)throw new Error(`Package outputs are immutable. Choose a new empty v${preview} output folder.`);}
catch(error){if(error.code!=='ENOENT')throw error;}
await fs.mkdir(output,{recursive:true});
const builderRequire=createRequire(require.resolve('electron-builder/package.json'));
const collector=builderRequire('app-builder-lib/out/node-module-collector');
const {Lazy}=createRequire(builderRequire.resolve('app-builder-lib/package.json'))('lazy-val');
collector.determinePackageManagerEnv=({projectDir})=>new Lazy(async()=>({pm:collector.PM.TRAVERSAL,workspaceRoot:Promise.resolve(projectDir)}));
const {build,Platform}=require('electron-builder');
let targets;
// getConfig/deepAssign appends this override to package.json extraResources.
// Repeating the base here launches duplicate concurrent copies of the same file.
const buildConfig={directories:{output},npmRebuild:false,...(includedAi?{extraResources:companionResourceOverrides(companionBundle)}:{})};
if(mode==='installer'){
  const Arch=require('builder-util').Arch;
  targets=Platform.WINDOWS.createTarget(['nsis'],Arch.x64);
  Object.assign(buildConfig,{
    appId:'org.raichi.launcher.opensource',
    win:{target:[{target:'nsis',arch:['x64']}],icon:'resources/raichi.ico',signAndEditExecutable:false,signExecutable:false},
    // Keep the two local AI models out of the archive staged in Windows Temp.
    // NSIS embeds them separately and writes them directly to the install folder.
    nsis:{guid:'ed51ce6d-cc34-44ef-8a15-1b9edb2653d6',oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,createDesktopShortcut:'always',createStartMenuShortcut:true,shortcutName:'Raichi Launcher Source Preview',uninstallDisplayName:'Raichi Launcher Source Preview',deleteAppDataOnUninstall:false,runAfterFinish:true,packElevateHelper:false,preCompressedFileExtensions:['.gguf'],installerIcon:'resources/raichi.ico',uninstallerIcon:'resources/raichi.ico',installerSidebar:'resources/installer-sidebar.bmp',installerHeader:'resources/installer-header.bmp',include:'resources/installer.nsh'},
  });
}
const appDirectory=prepackaged??path.join(output,'win-unpacked');
if(prepackaged)verifyPackage(prepackaged,root);
const storeEmbeddedModels=async ([defines])=>{
  if(defines.COMPRESSION_METHOD!=='7z'||!defines.APP_64)throw new Error('Expected the pinned x64 NSIS archive configuration.');
  // The app archive is already compressed. Keep compression off when NSIS
  // embeds the quantized model files so it can finish without a second pass.
  defines.COMPRESS='off';
  return false;
};
if(!prepackaged||mode==='installer')await build({projectDir:root,publish:'never',...(mode==='dir'||mode==='zip'?{dir:true}:{}),...(targets?{targets,effectiveOptionComputed:storeEmbeddedModels}:{}),...(prepackaged?{prepackaged}:{}),config:buildConfig});

const integrity=verifyPackage(appDirectory,root);
if(mode==='zip'){
  const readmePath=path.join(appDirectory,'PORTABLE-README.txt');
  const supportedClients=registry.builds.map(({minecraft,loader})=>`${minecraft} / ${loader}`).join(', ');
  const readme=`Raichi Public Test v${preview}\r\n\r\nExtract the complete archive, then run Raichi Launcher Source Preview.exe. Optional local AI and registered native client artifacts depend on this package's explicit resources.\r\n\r\nBundled Raichi in-game client versions: ${supportedClients}.\r\n\r\nThis portable package can run without shortcuts or an uninstaller.\r\n`;
  try{if(await fs.readFile(readmePath,'utf8')!==readme)throw new Error('The packaged app already contains a different portable README.');}catch(error){if(error.code!=='ENOENT')throw error;await fs.writeFile(readmePath,readme,{flag:'wx'});}
  const archive=path.join(output,`Raichi-R29-HUD-Studio-${packageMeta.version}-win-x64.zip`);
  if(path.dirname(path.resolve(archive))!==path.resolve(output))throw new Error('Portable archive escaped its dedicated output folder.');
  const script=`$ErrorActionPreference='Stop';Add-Type -AssemblyName System.IO.Compression;Add-Type -AssemblyName System.IO.Compression.FileSystem;$source=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(appDirectory,'utf8').toString('base64')}')));$target=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(archive,'utf8').toString('base64')}')));$zip=[IO.Compression.ZipFile]::Open($target,[IO.Compression.ZipArchiveMode]::Create);try{Get-ChildItem -LiteralPath $source -Recurse -File|ForEach-Object{$name=$_.FullName.Substring($source.Length+1).Replace([char]92,[char]47);[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$_.FullName,$name,[IO.Compression.CompressionLevel]::Optimal)|Out-Null}}finally{$zip.Dispose()}`;
  await promisify(execFile)('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,timeout:600000,maxBuffer:1048576});
}
const binaries=(await fs.readdir(output,{withFileTypes:true})).filter(entry=>entry.isFile()&&entry.name.toLowerCase().endsWith(mode==='installer'?'.exe':'.zip')).map(entry=>path.join(output,entry.name));
if(mode!=='dir'&&binaries.length!==1)throw new Error(`Expected one ${mode} artifact, found ${binaries.length}.`);
const artifact=binaries[0];
const receipt={schema:1,status:mode==='installer'?'BUILT_NOT_INSTALL_TESTED':mode==='zip'?'BUILT_PORTABLE_NOT_STARTUP_TESTED':'BUILT_DIRECTORY_NOT_STARTUP_TESTED',version:packageMeta.version,mode,output,artifact:artifact??appDirectory,artifactSha256:artifact?hash(artifact):null,appIntegrity:integrity,bundledAi:includedAi,bundledClient:registry.builds.map(({minecraft,loader,clientVersion,sha256})=>({minecraft,loader,clientVersion,sha256})),created:new Date().toISOString()};
await fs.writeFile(path.join(output,'build-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(receipt,null,2));
