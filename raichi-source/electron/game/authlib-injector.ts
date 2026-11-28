import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { safeDirectory } from './files';
import type { Fetcher } from './files';
import type { Profile } from '../../src/shared/contracts';

const officialApi = 'https://authlib-injector.yushi.moe';
const maxMetadataBytes = 32_000;
const maxAgentBytes = 24_000_000;

async function limited(response: Response, maximum: number) {
  if (!response.ok || !response.body) throw new Error(`Skin resolver service returned ${response.status}.`);
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maximum) throw new Error('Skin resolver response exceeded its size limit.');
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of response.body as any) {
    const data = Buffer.from(chunk); size += data.length;
    if (size > maximum) throw new Error('Skin resolver response exceeded its size limit.');
    chunks.push(data);
  }
  return Buffer.concat(chunks);
}

async function request(fetcher: Fetcher, url: string, signal: AbortSignal, maximum: number, followOfficialRelease = false) {
  const response = await fetcher(url, { redirect: followOfficialRelease ? 'follow' : 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
  if (followOfficialRelease) {
    const final = new URL(response.url);
    if (final.protocol !== 'https:' || !['authlib-injector.yushi.moe','github.com','objects.githubusercontent.com','release-assets.githubusercontent.com'].includes(final.hostname)) {
      throw new Error('The Authlib skin resolver download redirected outside its official release hosts.');
    }
  }
  return limited(response, maximum);
}

async function ensureAgent(root: string, fetcher: Fetcher, signal: AbortSignal) {
  const manifestBytes = await request(fetcher, `${officialApi}/artifact/latest.json`, signal, maxMetadataBytes);
  let manifest: any;
  try { manifest = JSON.parse(manifestBytes.toString('utf8')); } catch { throw new Error('The Authlib skin resolver release information is unreadable.'); }
  if (typeof manifest?.version !== 'string' || !/^1\.2\.\d+$/.test(manifest.version) ||
      !Number.isSafeInteger(manifest.build_number) || typeof manifest.download_url !== 'string' ||
      typeof manifest.checksums?.sha256 !== 'string' || !/^[a-f\d]{64}$/i.test(manifest.checksums.sha256)) {
    throw new Error('The Authlib skin resolver release information failed validation.');
  }
  const download = new URL(manifest.download_url);
  if (download.protocol !== 'https:' || download.hostname !== new URL(officialApi).hostname || download.username || download.password || download.port || download.hash) {
    throw new Error('The Authlib skin resolver download location failed validation.');
  }
  const relative = `raichi-tools/authlib-injector/${manifest.version}/authlib-injector.jar`;
  const target = path.resolve(root, relative);
  await safeDirectory(path.dirname(target));
  try {
    const stat = await fs.lstat(target);
    if (stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= maxAgentBytes) {
      const digest = createHash('sha256').update(await fs.readFile(target)).digest('hex');
      if (digest === manifest.checksums.sha256.toLowerCase()) return target;
    }
  } catch (error: any) { if (error?.code !== 'ENOENT') throw error; }
  const bytes = await request(fetcher, download.href, signal, maxAgentBytes, true);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== manifest.checksums.sha256.toLowerCase()) throw new Error('The Authlib skin resolver failed its SHA-256 verification.');
  const temporary = `${target}.${randomUUID()}.pending`;
  try { await fs.writeFile(temporary, bytes, { flag: 'wx' }); signal.throwIfAborted(); await fs.rename(temporary, target); }
  finally { await fs.rm(temporary, { force: true }); }
  return target;
}

async function readJsonFile(file: string, maximum: number) {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maximum) return undefined;
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch { return undefined; }
}

/** Adds shared skin lookup to launcher-managed profiles without the Raichi client.
 * Raichi-client profiles use the in-client renderer instead, so they never get
 * two competing skin resolvers. This launcher currently creates local sessions. */
export async function raichiSkinResolverArguments(profile: Profile, root: string, fetcher: Fetcher, signal: AbortSignal) {
  if (profile.client) return [];
  const folder = path.join(profile.gameDirectory, 'config', 'raichi-client');
  const network = await readJsonFile(path.join(folder, 'skin-network.json'), 4_096);
  if (network?.schema !== 1 || typeof network.origin !== 'string' || !network.origin) return [];
  const parsed = new URL(network.origin);
  if (parsed.protocol !== 'https:' || parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password || parsed.port) {
    throw new Error('The saved Raichi skin network address is invalid.');
  }
  const metadata = await request(fetcher, parsed.origin, signal, maxMetadataBytes);
  let api: any;
  try { api = JSON.parse(metadata.toString('utf8')); } catch { throw new Error('The Raichi skin network did not return valid Authlib metadata.'); }
  if (!Array.isArray(api?.skinDomains) || !api.skinDomains.includes(parsed.hostname) || typeof api.signaturePublickey !== 'string' || !api.signaturePublickey.includes('BEGIN PUBLIC KEY')) {
    throw new Error('This Raichi skin network does not support the Vanilla skin resolver yet.');
  }
  const agent = await ensureAgent(root, fetcher, signal);
  const prefetched = Buffer.from(JSON.stringify(api), 'utf8').toString('base64');
  return [
    `-javaagent:${agent}=${parsed.origin}/`,
    `-Dauthlibinjector.yggdrasil.prefetched=${prefetched}`,
    '-Dauthlibinjector.noShowServerName',
    '-Dauthlibinjector.profileKey=disabled',
  ];
}
