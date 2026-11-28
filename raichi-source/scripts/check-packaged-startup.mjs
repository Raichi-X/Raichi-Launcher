import { promises as fs } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { verifyPackage } from './verify-package.mjs';

const packageMeta = JSON.parse(await fs.readFile('package.json', 'utf8'));
const defaultOutput = packageMeta.build?.directories?.output || 'release';
const appDirectory=path.resolve(process.argv[2] || path.join(defaultOutput, 'win-unpacked'));
const integrity = verifyPackage(appDirectory);
await fs.writeFile('docs/PACKAGE_INTEGRITY.json', JSON.stringify(integrity, null, 2) + '\n');
const checks = path.resolve(process.env.RAICHI_VERIFY_ROOT || '../checks'); await fs.mkdir(checks, { recursive: true });
const fixture = await fs.mkdtemp(path.join(checks, 'packaged-startup-'));
const workspace = path.join(fixture, 'workspace');
const timeout = Number(process.env.RAICHI_PACKAGE_CHECK_TIMEOUT ?? 90000);
if (!Number.isInteger(timeout) || timeout < 10000 || timeout > 300000) throw new Error('Use a package check timeout between 10 and 300 seconds.');
// Seed only this disposable workspace from the launcher's bundled default skin.
// Eight distinct entries exercise the two-card library and bottom Apply controls.
const skinDirectory=path.join(workspace,'skins');await fs.mkdir(skinDirectory,{recursive:true});
const skinNames=['Evening Explorer','Skyline Scout','Forest Wanderer','Ocean Builder','Crimson Knight','Aurora Traveler','Creative Ranger','Moonlight Miner'];
const skinFixtures=[];
for(const [index,name] of skinNames.entries()){
  const file=path.join(skinDirectory,`package-check-${index}.png`);await fs.copyFile('public/skinviewer/default-skin.png',file);
  skinFixtures.push({id:'package-check-skin-'+index,name,model:index%2?'slim':'classic',favorite:index%3===0,source:'Isolated check fixture',file});
}
await fs.writeFile(path.join(workspace,'skins-v1.json'),JSON.stringify(skinFixtures));
const env = { ...process.env, RAICHI_PREVIEW_DATA: workspace, LOCALAPPDATA: path.join(fixture, 'local'), APPDATA: path.join(fixture, 'roaming') };
delete env.ELECTRON_RUN_AS_NODE;
const binary = path.join(appDirectory, `${packageMeta.build?.productName || packageMeta.productName || packageMeta.name}.exe`);
await new Promise((resolve, reject) => {
  const child = spawn(binary, ['--check-package',...(process.argv.includes('--visible')?['--check-package-visible']:[])], { env, cwd: process.cwd(), windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output = (output + data.toString()).slice(-12000); });
  // The packaged check also captures the animated player, Skin Studio and
  // Bedrock pages. Give the hidden preview enough time to render those scenes.
  const timer = setTimeout(() => { child.kill(); reject(new Error('Packaged startup timed out. ' + output)); }, timeout);
  child.once('error', error => { clearTimeout(timer); reject(error); });
  child.once('exit', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error('Packaged startup failed: ' + code + '\n' + output)); });
});
const report = JSON.parse(await fs.readFile(path.join(workspace, 'package-startup-check.json'), 'utf8'));
if (report.status !== 'PASS' || report.version !== integrity.version) throw new Error('Packaged startup report missing or inconsistent.');
if(report.skinLibraryFixture?.items!==8||report.skinLibraryFixture?.classic!==4||report.skinLibraryFixture?.slim!==4||[report.skinLayout,report.skinNarrowLayout,report.skinRestoredLayout].some(layout=>layout?.libraryGrid?.columns!==2||layout?.libraryGrid?.items!==8))throw new Error('The packaged executable did not report the eight-skin, two-column library checks at wide, narrow and restored sizes. Rebuild the current package checker.');
report.archiveSha256 = integrity.archiveSha256;
report.binarySha256 = createHash('sha256').update(await fs.readFile(binary)).digest('hex');
await fs.writeFile('docs/PACKAGED_STARTUP_CHECK.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ...report, fixture }));
