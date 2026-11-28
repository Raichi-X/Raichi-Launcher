import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';
import worker from '../skin-network-free/worker.mjs';

const reports = path.resolve('../verification');
const fixture = await fs.mkdtemp(path.join(reports, 'skin-network-'));
const checks = [];
function check(value, message) { assert.ok(value, message); checks.push(message); }

const database = new DatabaseSync(':memory:');
database.exec(await fs.readFile('skin-network-free/schema.sql', 'utf8'));
let failMapping = false;
const DB = {
  prepare(query) {
    return this.bind(query, []);
  },
  bind(query, values) {
    const argumentsByIndex = Object.fromEntries(values.map((value, index) => [String(index + 1), value]));
    const statement = database.prepare(query);
    const run = () => {
      if (failMapping && query.startsWith('INSERT INTO skin_profile_lookup')) throw new Error('Fixture mapping write failure');
      return { success: true, meta: { changes: statement.run(argumentsByIndex).changes } };
    };
    const first = () => {
      const result = values.length ? statement.get(argumentsByIndex) : statement.get();
      if (result?.skin_png) result.skin_png = Array.from(result.skin_png);
      return result;
    };
    return { bind: (...args) => this.bind(query, args), run, first };
  },
  batch(statements) {
    database.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.run());
      database.exec('COMMIT');
      return results;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  },
};

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = {
  DB,
  PUBLIC_KEY_DER: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  PRIVATE_KEY_PKCS8: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
};
const origin = 'https://skins.example.test';
let requests = [];
const fetcher = (url, options) => {
  requests.push({ url: new URL(url), method: options?.method ?? 'GET' });
  return worker.fetch(new Request(url, options), env);
};
const call = (route, options) => fetcher(origin + route, options);

const bundledService = path.join(fixture, 'skins.cjs');
await build({
  entryPoints: ['electron/skins.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: bundledService, logLevel: 'silent',
  plugins: [{ name: 'fixture-secure-storage', setup(builder) {
    builder.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
      contents: "export const safeStorage={isEncryptionAvailable:()=>true,encryptString:value=>Buffer.from(value,'utf8'),decryptString:value=>value.toString('utf8')};",
      loader: 'js',
    }));
  } }],
});
const { SkinsService } = createRequire(import.meta.url)(bundledService);
const data = path.join(fixture, 'data');
const createStudio = () => new SkinsService(data, path.join(fixture, 'local'), new Map(), fetcher);
const studio = createStudio();
const source = path.join(fixture, 'fixture-skin.png');
await fs.copyFile('public/skinviewer/default-skin.png', source);
await studio.import([source]);
const skin = (await studio.list())[0];
await studio.update({ id: skin.id, model: 'slim' });
const expected = (await studio.readSnapshot(skin.id)).png;
const expectedHash = createHash('sha256').update(expected).digest('hex');

try {
  const noKey = await worker.fetch(new Request(origin + '/health'), { ...env, PRIVATE_KEY_PKCS8: '' });
  check(noKey.status === 503, 'The public health endpoint detects a missing signing secret.');
  const noTable = await worker.fetch(new Request(origin + '/health'), { ...env, DB: { prepare: () => { throw new Error('missing table'); } } });
  check(noTable.status === 503, 'The public health endpoint detects an unavailable database schema.');
  check((await (await call('/health')).json()).ok, 'A configured service returns ready after checking the database.');
  const unconfigured = await studio.shareSkin('', ['RaichiTesterA'], skin.id);
  check(unconfigured.skinNetworkStatus === 'not-configured', 'Publishing reports a missing endpoint before accessing the network.');

  requests = [];
  const [alice, bob] = await Promise.all([
    studio.shareSkin(origin, ['RaichiTesterA', 'RaichiTesterA'], skin.id),
    studio.shareSkin(origin, ['RaichiTesterB', 'RaichiTesterA'], skin.id),
  ]);
  check(alice.skinNetworkStatus === 'published' && bob.skinNetworkStatus === 'published', 'Concurrent requests publish both offline player names successfully.');
  check(requests.filter(request => request.url.pathname === '/v1/link/claim').length === 2, 'Duplicate profiles reuse the same claimed name and token.');
  requests = [];
  const reopened = createStudio();
  check((await reopened.shareSkin(origin, ['RaichiTesterA', 'RaichiTesterB'], skin.id)).skinNetworkStatus === 'published', 'A restarted Skin Studio retains both offline name tokens.');
  check(requests.every(request => request.url.pathname !== '/v1/link/claim'), 'A restarted Skin Studio does not reclaim its previous names.');

  const foreign = await call('/v1/link/claim', { method: 'POST', body: new URLSearchParams({ username: 'raichitestera' }) });
  check(foreign.status === 409, 'A second installation cannot claim the same offline name with different casing.');
  const profile = await (await call('/csl/global/raichitestera.json')).json();
  check(profile.textures.slim === expectedHash, 'Compatible Java skin clients receive the published slim-model texture hash.');
  const image = await call('/csl/global/textures/' + expectedHash);
  check(image.headers.get('Content-Type') === 'image/png' && Buffer.from(await image.arrayBuffer()).equals(expected), 'A D1 BLOB read as an array returns every published PNG byte.');

  const uuid = createHash('md5').update('OfflinePlayer:RaichiTesterA').digest();
  uuid[6] = (uuid[6] & 0x0f) | 0x30;
  uuid[8] = (uuid[8] & 0x3f) | 0x80;
  const vanillaRoute = '/sessionserver/session/minecraft/profile/' + uuid.toString('hex');
  const vanilla = await (await call(vanillaRoute)).json();
  const [property] = vanilla.properties;
  check(verify('RSA-SHA1', Buffer.from(property.value), publicKey, Buffer.from(property.signature, 'base64')), 'The Java profile resolver signs its texture property with the configured public key pair.');
  const resolved = JSON.parse(Buffer.from(property.value, 'base64'));
  check(resolved.textures.SKIN.url === origin + '/csl/global/textures/' + expectedHash && resolved.textures.SKIN.metadata.model === 'slim', 'The offline UUID resolver points to the same exact PNG and slim model.');

  await studio.update({ id: skin.id, model: 'classic' });
  failMapping = true;
  check((await studio.shareSkin(origin, ['RaichiTesterA'], skin.id)).skinNetworkStatus === 'failed', 'An interrupted network publication is reported.');
  failMapping = false;
  check((await (await call('/csl/global/RaichiTesterA.json')).json()).textures.slim === expectedHash, 'The failed UUID update rolls back the texture change.');

  check((await studio.shareSkin(origin, ['RaichiTesterA'], null)).skinNetworkStatus === 'removed', 'The owner can remove a published skin independently of the local library.');
  check((await call(vanillaRoute)).status === 204 && (await call('/csl/global/RaichiTesterA.json')).status === 404, 'Both viewer lookup methods stop returning the removed skin.');
  check((await studio.list()).some(row => row.id === skin.id), 'Unpublishing preserves the local skin library.');

  const receipt = { result: 'PASS', checks, fixture, scope: 'Production Skin Studio service and Cloudflare Worker against isolated SQLite with D1-compatible BLOB reads and batches. Test-only secure storage, no public service or account access.' };
  await fs.writeFile(path.join(reports, 'skin-network.json'), JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify(receipt, null, 2));
} finally { database.close(); }
