import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { verifyPackage } from './verify-package.mjs';

const checks = path.resolve('../checks'); await fs.mkdir(checks, { recursive: true });
const fixture = await fs.mkdtemp(path.join(checks, 'package-integrity-'));
const app = path.join(fixture, 'application'), source = path.join(fixture, 'source');
await fs.mkdir(path.join(app, 'resources/client/fabric/1.21.11'), { recursive: true });
await fs.mkdir(path.join(source, 'dist-electron'), { recursive: true }); await fs.mkdir(path.join(source, 'dist'), { recursive: true }); await fs.mkdir(path.join(source, 'src/shared'), {recursive:true});
const clientFile='fabric/1.21.11/raichi-client-1.21.11.jar';
const clientBytes=Buffer.from('Isolated client checksum fixture'),clientHash=createHash('sha256').update(clientBytes).digest('hex');
await fs.writeFile(path.join(app, 'resources/client/fabric/1.21.11/raichi-client-1.21.11.jar'),clientBytes);
await fs.writeFile(path.join(source,'src/shared/client-builds.json'),JSON.stringify({builds:[{minecraft:'1.21.11',loader:'fabric',file:clientFile,sha256:clientHash}]}));
const files = { 'package.json': JSON.stringify({ version: 'fixture', main: 'dist-electron/main.cjs' }), 'dist-electron/main.cjs': '// launch:start; Raichi local session', 'dist-electron/preload.cjs': '// fixture preload', 'dist/index.html': '<html>fixture</html>' };
for (const [filename, content] of Object.entries(files)) await fs.writeFile(path.join(source, filename), content);
const explicitConfig=JSON.stringify({schema:1,microsoftClientId:'',serviceOrigin:'',skinNetworkOrigin:''});
await fs.writeFile(path.join(source,'service-config.json'),explicitConfig);await fs.writeFile(path.join(app,'resources/service-config.json'),explicitConfig);
async function archive(overrides = {}, changedSize = false) {
  const header = { files: {} }, payloads = []; let offset = 0;
  for (const [filename, text] of Object.entries({ ...files, ...overrides })) {
    const data = Buffer.from(text); let current = header;
    const parts = filename.split('/');
    for (const part of parts.slice(0, -1)) { current.files[part] ??= { files: {} }; current = current.files[part]; }
    const size = changedSize && filename === 'dist-electron/main.cjs' ? data.length - 1 : data.length;
    current.files[parts.at(-1)] = { size, offset: String(offset), integrity: { algorithm: 'SHA256', hash: createHash('sha256').update(data).digest('hex') } };
    offset += size; payloads.push(data);
  }
  const json = Buffer.from(JSON.stringify(header)), headerSize = 8 + Math.ceil(json.length / 4) * 4, head = Buffer.alloc(8 + headerSize);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(headerSize, 4); head.writeUInt32LE(headerSize - 4, 8); head.writeUInt32LE(json.length, 12); json.copy(head, 16);
  await fs.writeFile(path.join(app, 'resources/app.asar'), Buffer.concat([head, ...payloads]));
}
const passed = [];
await archive(); assert.equal(verifyPackage(app, source).status, 'PASS'); passed.push('Valid fixture archive passes all checks');
await fs.writeFile(path.join(app,'resources/service-config.json'),JSON.stringify({schema:1,skinNetworkOrigin:'https://personal-setup.example'}));assert.throws(()=>verifyPackage(app,source),/service configuration differs/);passed.push('Unspecified personal service configuration rejected');await fs.writeFile(path.join(app,'resources/service-config.json'),explicitConfig);
await archive({}, true); assert.throws(() => verifyPackage(app, source), /checksum mismatch/); passed.push('File-size change during packaging rejected');
await archive({ 'dist-electron/fixture-check.cjs': '// excluded' }); assert.throws(() => verifyPackage(app, source), /Development check output/); passed.push('Development artifacts excluded');
await archive({ 'package.json': JSON.stringify({ version: 'wrong', main: 'dist-electron/main.cjs' }) }); assert.throws(() => verifyPackage(app, source), /version or entry point/); passed.push('Wrong packaged version rejected');
await archive({ 'dist-electron/preload.cjs': '// stale build' }); assert.throws(() => verifyPackage(app, source), /differs from current source/); passed.push('Stale packaged preload rejected');
await archive(); const binary = path.join(app, 'resources/app.asar'), damaged = await fs.readFile(binary); damaged[damaged.length - 1] ^= 1; await fs.writeFile(binary, damaged); assert.throws(() => verifyPackage(app, source), /checksum mismatch/); passed.push('Payload corruption rejected');
await archive(); await fs.writeFile(path.join(app, 'resources/client/fabric/1.21.11/raichi-client-1.21.11.jar'), 'corrupt'); assert.throws(() => verifyPackage(app, source), /Bundled client checksum/); passed.push('Bundled client corruption rejected');
const report = { status: 'PASS', scenarios: passed.length, checks: passed, fixture };
await fs.writeFile('docs/PACKAGE_INTEGRITY_CHECKS.json', JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify(report));
