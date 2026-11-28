import { openSync, readSync, closeSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyCompanionBundle } from './verify-companion-bundle.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
export function verifyPackage(appDirectory, sourceDirectory = process.cwd()) {
  const archive = path.join(appDirectory, 'resources', 'app.asar');
  const fd = openSync(archive, 'r');
  const size = statSync(archive).size;
  const records = [];
  try {
    const words = Buffer.alloc(16);
    if (readSync(fd, words, 0, 16, 0) !== 16) throw new Error('Incomplete app archive header.');
    const headerSize = words.readUInt32LE(4), jsonSize = words.readUInt32LE(12);
    if (words.readUInt32LE(0) !== 4 || headerSize > 16 * 1024 * 1024 || jsonSize > headerSize - 8) throw new Error('Invalid app archive header.');
    const headerBytes = Buffer.alloc(jsonSize);
    if (readSync(fd, headerBytes, 0, jsonSize, 16) !== jsonSize) throw new Error('Incomplete app archive metadata.');
    const header = JSON.parse(headerBytes.toString('utf8')), start = 8 + headerSize;
    function visit(node, prefix = '') {
      for (const [name, item] of Object.entries(node.files ?? {})) {
        if (!name || /[\\/]/.test(name) || name === '.' || name === '..') throw new Error('Unsafe app archive path.');
        const filename = prefix + name;
        if (item.files) visit(item, filename + '/');
        else if (item.link) throw new Error(`Unexpected archive link: ${filename}`);
        else records.push({ filename, ...item });
      }
    }
    visit(header);
    const embedded = new Map(), offsets = [];
    for (const record of records) {
      if (!Number.isSafeInteger(record.size) || record.size < 0 || record.size > 128 * 1024 * 1024 || record.integrity?.algorithm !== 'SHA256') throw new Error(`Invalid archive record: ${record.filename}`);
      if (record.filename.startsWith('dist-electron/') && !['dist-electron/main.cjs', 'dist-electron/preload.cjs'].includes(record.filename)) throw new Error(`Development check output included in release: ${record.filename}`);
      let fileFd = fd, position = start + Number(record.offset), closeFile = false;
      if (record.unpacked) { fileFd = openSync(path.join(archive + '.unpacked', record.filename), 'r'); position = 0; closeFile = true; }
      else {
        if (!/^\d+$/.test(record.offset) || !Number.isSafeInteger(position) || position < start || position + record.size > size) throw new Error(`Bad byte offset: ${record.filename}`);
        offsets.push([position, record.size]);
      }
      const digest = createHash('sha256'), chunks = [], capture = ['package.json', 'dist-electron/main.cjs', 'dist-electron/preload.cjs', 'dist/index.html'].includes(record.filename);
      try {
        let remaining = record.size;
        while (remaining) {
          const chunk = Buffer.alloc(Math.min(1024 * 1024, remaining));
          if (readSync(fileFd, chunk, 0, chunk.length, position) !== chunk.length) throw new Error(`Incomplete archive payload: ${record.filename}`);
          digest.update(chunk); if (capture) chunks.push(chunk);
          position += chunk.length; remaining -= chunk.length;
        }
      } finally { if (closeFile) closeSync(fileFd); }
      if (digest.digest('hex') !== record.integrity.hash) throw new Error(`Archive checksum mismatch: ${record.filename}. A build input may have changed during packaging.`);
      if (capture) embedded.set(record.filename, Buffer.concat(chunks));
    }
    offsets.sort((a, b) => a[0] - b[0]);
    let cursor = start;
    for (const [position, length] of offsets) { if (position !== cursor) throw new Error('Archive payload offsets are not contiguous.'); cursor += length; }
    if (cursor !== size) throw new Error('Archive has unaccounted payload bytes.');
    const pkg = JSON.parse(embedded.get('package.json')?.toString('utf8') ?? '{}');
    const source = JSON.parse(readFileSync(path.join(sourceDirectory, 'package.json'), 'utf8'));
    if (pkg.version !== source.version || pkg.main !== 'dist-electron/main.cjs'||pkg.raichiBundledAi!==source.raichiBundledAi) throw new Error('Packaged version, bundled-AI policy or entry point does not match the build.');
    for (const filename of ['dist-electron/main.cjs', 'dist-electron/preload.cjs', 'dist/index.html']) {
      if (!embedded.has(filename) || hash(embedded.get(filename)) !== hash(readFileSync(path.join(sourceDirectory, filename)))) throw new Error(`Packaged application differs from current source build: ${filename}`);
    }
    const main = embedded.get('dist-electron/main.cjs').toString('utf8');
    if (!main.includes('launch:start') || !main.includes('Raichi local session')) throw new Error('Launch implementation missing from packaged application.');
    const sourceConfig=readFileSync(path.join(sourceDirectory,'service-config.json'));
    const packagedConfig=readFileSync(path.join(appDirectory,'resources/service-config.json'));
    JSON.parse(sourceConfig.toString('utf8'));
    if(hash(packagedConfig)!==hash(sourceConfig))throw new Error('Packaged service configuration differs from the explicit source configuration.');
    const registry=JSON.parse(readFileSync(path.join(sourceDirectory,'src/shared/client-builds.json'),'utf8'));
    if(!Array.isArray(registry.builds))throw new Error('Invalid verified in-game client registry.');
    for(const build of registry.builds){
      if(!/^[\w.+-]+\/[\w.+-]+\/[\w.+-]+\.jar$/.test(build.file)||!/^([a-f0-9]{64})$/.test(build.sha256))throw new Error('Unsafe client build registry entry.');
      const jar=readFileSync(path.join(appDirectory,'resources/client',build.file));
      if(hash(jar)!==build.sha256)throw new Error(`Bundled client checksum differs for ${build.minecraft}/${build.loader}.`);
    }
    const bundledAi=pkg.raichiBundledAi===true?verifyCompanionBundle(path.resolve(appDirectory,'resources/companion-ai')):undefined;
    return { status: 'PASS', version: pkg.version, archiveFilesVerified: records.length, archiveSha256: hash(readFileSync(archive)), developmentOutputsExcluded: true, sourceMatches: true, serviceConfigSourceOnly:true,serviceConfigSha256:hash(sourceConfig), bundledClientCount: registry.builds.length, bundledClientVerified: registry.builds.length > 0,...(bundledAi?{bundledAi}:{}) };
  } finally { closeSync(fd); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const report = verifyPackage(path.resolve(process.argv[2] ?? 'release/win-unpacked'));
  writeFileSync('docs/PACKAGE_INTEGRITY.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
}
