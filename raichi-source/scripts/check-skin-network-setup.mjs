import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

if (process.platform !== 'win32') throw Error('Run this check with Windows PowerShell 5.1.');

const root = path.resolve('../verification');
const fixture = await fs.mkdtemp(path.join(root, 'skin-network-setup-'));
const relocated = path.join(fixture, 'relocated-launcher-data');
const localSetup = path.join(relocated, 'online-setup-v1.json');
const statusFile = path.join(relocated, 'skin-network-setup-status.json');
const log = path.join(fixture, 'wrangler-calls.jsonl');
const deploy = path.resolve('skin-network-free/deploy.ps1');
const launcherClientId = '165cbb50-dcf4-42f3-8093-c3285dcac665';
const databaseId = 'd8de0700-7c82-45f2-a1d1-996cc2bc8373';
const origin = 'https://raichi-skin-network.fixture-owner.workers.dev';

await fs.mkdir(relocated);
await fs.writeFile(localSetup, '\uFEFF' + JSON.stringify({ schema: 1, microsoftClientId: launcherClientId, skinNetworkOrigin: '' }));
await fs.writeFile(path.join(fixture, 'npx.cmd'), '@echo off\r\nnode "%~dp0wrangler-fixture.cjs" %*\r\nexit /b %errorlevel%\r\n');
await fs.writeFile(path.join(fixture, 'wrangler-fixture.cjs'), `
const fs = require('node:fs');
const [yes, wrangler, command, action, ...rest] = process.argv.slice(2);
if (yes !== '--yes' || wrangler !== 'wrangler@4') process.exit(1);
const fixtureCall = [command, action, ...rest].filter(Boolean);
fs.appendFileSync(process.env.RAICHI_SKIN_TEST_CALLS, JSON.stringify(fixtureCall) + '\\n');
if (command === 'whoami') { console.error('npm notice'); console.log('Signed in using OAuth.'); }
else if (command === 'd1' && action === 'list' && rest[0] === '--json') {
  console.error('npm notice listing existing databases');
  console.log(JSON.stringify([{ name:'raichi-skin-network', uuid:${JSON.stringify(databaseId)} }]));
} else if (command === 'd1' && action === 'execute' && rest.includes('--remote')) console.log('Schema ready.');
else if (command === 'deploy') { console.error('npm notice deploying'); console.log(${JSON.stringify(origin)}); }
else if (command === 'secret' && action === 'put' && rest[0] === 'PRIVATE_KEY_PKCS8') {
  if (fs.readFileSync(0, 'utf8').trim().length < 100) process.exit(1);
  console.log('Secret set.');
} else process.exit(1);
`);

const runner = path.join(fixture, 'run-fixture.ps1');
await fs.writeFile(runner, String.raw`function Invoke-RestMethod([string]$Uri,[switch]$UseBasicParsing,[int]$TimeoutSec) {
  if (-not $Uri.StartsWith($env:RAICHI_SKIN_TEST_ORIGIN)) { throw 'Unrecognized test URL' }
  if ($Uri.EndsWith('/health')) { return [pscustomobject]@{ok=$true;protocol=2;vanillaResolver=$true} }
  return [pscustomobject]@{skinDomains=@(([Uri]$env:RAICHI_SKIN_TEST_ORIGIN).Host);signaturePublickey='-----BEGIN PUBLIC KEY-----'}
}
& $env:RAICHI_SKIN_TEST_DEPLOY
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
`);

const env = { ...process.env };
for (const name of Object.keys(env)) if (['path', 'appdata', 'localappdata'].includes(name.toLowerCase())) delete env[name];
Object.assign(env, {
  Path: `${fixture};${process.env.Path ?? process.env.PATH}`,
  APPDATA: path.join(fixture, 'default-appdata'),
  LOCALAPPDATA: path.join(fixture, 'local-appdata'),
  RAICHI_SKIN_SETUP_STATUS: statusFile,
  RAICHI_SKIN_TEST_CALLS: log,
  RAICHI_SKIN_TEST_DEPLOY: deploy,
  RAICHI_SKIN_TEST_ORIGIN: origin,
});

const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
await promisify(execFile)(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', runner], { env, windowsHide: true, timeout: 45_000 });

const saved = await fs.readFile(localSetup, 'utf8');
assert.deepEqual(JSON.parse(saved), { schema: 1, microsoftClientId: launcherClientId, skinNetworkOrigin: origin });
const status = JSON.parse(await fs.readFile(statusFile, 'utf8'));
assert.equal(status.state, 'complete');
assert.equal(status.origin, origin);
assert.equal(await fs.stat(path.join(env.APPDATA, 'RaichiReferenceRebuild', 'online-setup-v1.json')).then(() => true, () => false), false);
const calls = (await fs.readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
assert.deepEqual(calls.map(call => call.slice(0, 2)), [['whoami'], ['d1', 'list'], ['d1', 'execute'], ['deploy'], ['secret', 'put']]);
const config = await fs.readFile(path.join(env.LOCALAPPDATA, 'RaichiReferenceRebuild', 'skin-network-deploy', 'wrangler.toml'), 'utf8');
assert.ok(config.includes(`database_id = "${databaseId}"`));

const receipt = { result: 'PASS', checks: [
  'Windows PowerShell continues after successful Wrangler commands that emit npm notices to stderr.',
  'Setup reuses an existing D1 database after an interrupted attempt.',
  'Worker deployment and secret installation complete before the endpoint is saved.',
  'A verified address is saved as plain UTF-8 in the active launcher data folder with the existing Microsoft application ID.',
], fixture, scope: 'Production deploy.ps1 in Windows PowerShell 5.1 with isolated Wrangler and HTTPS responses. No actual account, Worker, or database changed.' };
await fs.writeFile(path.join(root, 'skin-network-setup.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt, null, 2));
