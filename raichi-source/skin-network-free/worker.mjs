const NAME = /^[A-Za-z0-9_]{3,16}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX_SKIN_BYTES = 1_900_000;
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function response(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function error(code, status) { return response({ error: code }, status); }
function validUsername(value) { return typeof value === 'string' && NAME.test(value); }
function sameConstantTime(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
function bytesToHex(bytes) { return [...bytes].map(value => value.toString(16).padStart(2, '0')).join(''); }
async function sha256(bytes) { return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))); }
function md5(input) {
  const shifts = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const constants = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);
  const byteLength = input.length, paddedLength = Math.ceil((byteLength + 9) / 64) * 64, bytes = new Uint8Array(paddedLength);
  bytes.set(input); bytes[byteLength] = 0x80;
  const bitLength = byteLength * 8; for (let i = 0; i < 8; i++) bytes[paddedLength - 8 + i] = Math.floor(bitLength / (2 ** (8 * i))) & 0xff;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const rotate = (value, shift) => (value << shift) | (value >>> (32 - shift));
  for (let offset = 0; offset < paddedLength; offset += 64) {
    const words = new Uint32Array(16), view = new DataView(bytes.buffer, bytes.byteOffset + offset, 64);
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(i * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const next = (b + rotate((a + f + constants[i] + words[g]) >>> 0, shifts[i])) >>> 0;
      a = d; d = c; c = b; b = next;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  const output = new Uint8Array(16), view = new DataView(output.buffer);
  [a0,b0,c0,d0].forEach((value, i) => view.setUint32(i * 4, value, true));
  return output;
}
async function offlineUuid(username) {
  const bytes = md5(new TextEncoder().encode(`OfflinePlayer:${username}`));
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytesToHex(bytes);
}
function pemPublicKey(base64) {
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return '';
  const lines = base64.match(/.{1,64}/g) || [];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----\n`;
}
function bytesToBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}
async function signTextureProperty(value, env) {
  const encoded = bytesToBase64(new TextEncoder().encode(value));
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(env.PRIVATE_KEY_PKCS8), char => char.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(encoded));
  return { value: encoded, signature: bytesToBase64(new Uint8Array(signature)) };
}
function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function hasPngHeader(bytes) {
  if (bytes.length < 33 || bytes.length > MAX_SKIN_BYTES) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(16) === 64 && view.getUint32(20) === 64 && bytes[24] === 8;
}
async function readLimited(request, limit) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > limit) return undefined;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); return undefined; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
function publicOrigin(request) { return new URL(request.url).origin; }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;
    if (method === 'GET' && url.pathname === '/health') {
      if (!env.DB || !pemPublicKey(env.PUBLIC_KEY_DER) || !env.PRIVATE_KEY_PKCS8) return error('skin_service_not_configured', 503);
      try { await env.DB.prepare('SELECT 1 FROM skin_users LIMIT 1').first(); }
      catch { return error('skin_database_not_ready', 503); }
      return response({ ok: true, service: 'Raichi Skin Network', protocol: 2, vanillaResolver: true });
    }
    if (method === 'GET' && url.pathname === '/') {
      const key = pemPublicKey(env.PUBLIC_KEY_DER);
      if (!key || !env.PRIVATE_KEY_PKCS8) return error('skin_signing_key_not_configured', 503);
      return response({ meta: { serverName: 'Raichi Skin Network', implementationName: 'Raichi Skin Network', implementationVersion: '2' },
        skinDomains: [new URL(request.url).hostname], signaturePublickey: key }, 200, { 'Cache-Control': 'public, max-age=300' });
    }
    if (method === 'GET' && url.pathname === '/extra-list.json') {
      const origin = publicOrigin(request);
      return response({ name: 'Raichi Skin Network', type: 'CustomSkinAPI', root: `${origin}/csl/global/` }, 200, {
        'Cache-Control': 'public, max-age=300',
        'Content-Disposition': 'attachment; filename="RaichiSkinNetwork.json"',
      });
    }
    if (method === 'POST' && url.pathname === '/v1/link/claim') {
      const body = await readLimited(request, 2048);
      if (!body) return error('body_too_large', 413);
      const username = new URLSearchParams(new TextDecoder().decode(body)).get('username')?.trim();
      if (!validUsername(username)) return error('invalid_username', 400);
      const key = username.toLowerCase();
      const secret = token();
      const tokenHash = await sha256(new TextEncoder().encode(secret));
      try {
        const result = await env.DB.prepare('INSERT INTO skin_users (username_key, username, token_hash) VALUES (?1, ?2, ?3) ON CONFLICT(username_key) DO NOTHING')
          .bind(key, username, tokenHash).run();
        if (!result.success) return error('claim_save_failed', 500);
        if (result.meta?.changes !== 1) return error('name_already_claimed', 409);
      } catch {
        return error('claim_save_failed', 500);
      }
      return response({ username, token: secret }, 201);
    }
    if ((method === 'POST' || method === 'DELETE') && url.pathname === '/v1/activate/global') {
      const username = request.headers.get('x-raichi-username');
      const bearer = /^Bearer ([A-Za-z0-9_-]{32,256})$/.exec(request.headers.get('authorization') || '')?.[1];
      if (!validUsername(username) || !bearer) return error('invalid_credentials', 401);
      const tokenHash = await sha256(new TextEncoder().encode(bearer));
      const key = username.toLowerCase();
      const owner = await env.DB.prepare('SELECT username, token_hash FROM skin_users WHERE username_key = ?1').bind(key).first();
      if (!owner || owner.username.toLowerCase() !== username.toLowerCase() || !sameConstantTime(owner.token_hash, tokenHash)) return error('invalid_skin_token', 401);
      if (method === 'DELETE') {
        const result = await env.DB.prepare('UPDATE skin_users SET skin_hash = NULL, skin_png = NULL, updated_at = ?1 WHERE username_key = ?2 AND token_hash = ?3')
          .bind(Date.now(), key, tokenHash).run();
        if (!result.success || result.meta?.changes !== 1) return error('skin_remove_failed', 500);
        return response({ ok: true, removed: true });
      }
      if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('image/png')) return error('png_required', 415);
      const bytes = await readLimited(request, MAX_SKIN_BYTES);
      if (!bytes || !hasPngHeader(bytes)) return error('invalid_skin_png', 400);
      const skinHash = await sha256(bytes);
      const model = (request.headers.get('x-raichi-model') || '').toLowerCase() === 'slim' ? 'slim' : 'default';
      const uuid = await offlineUuid(username);
      try {
        const [published, mapped] = await env.DB.batch([
          env.DB.prepare('UPDATE skin_users SET skin_hash = ?1, model = ?2, skin_png = ?3, updated_at = ?4 WHERE username_key = ?5 AND token_hash = ?6')
            .bind(skinHash, model, bytes, Date.now(), key, tokenHash),
          env.DB.prepare('INSERT INTO skin_profile_lookup (offline_uuid, username_key) SELECT ?1, username_key FROM skin_users WHERE username_key = ?2 AND token_hash = ?3 ON CONFLICT(offline_uuid) DO UPDATE SET username_key = excluded.username_key')
            .bind(uuid, key, tokenHash),
        ]);
        if (!published.success || published.meta?.changes !== 1 || !mapped.success || mapped.meta?.changes !== 1) return error('skin_publish_failed', 500);
      } catch { return error('skin_publish_failed', 500); }
      return response({ ok: true, hash: skinHash });
    }
    if (method === 'GET') {
      const authProfile = /^\/sessionserver\/session\/minecraft\/profile\/([a-f0-9]{32})$/i.exec(url.pathname);
      if (authProfile) {
        const uuid = authProfile[1].toLowerCase();
        const mapping = await env.DB.prepare('SELECT username_key FROM skin_profile_lookup WHERE offline_uuid = ?1').bind(uuid).first();
        if (!mapping?.username_key) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
        const row = await env.DB.prepare('SELECT username, skin_hash, model FROM skin_users WHERE username_key = ?1').bind(mapping.username_key).first();
        if (!row?.skin_hash || !HASH.test(row.skin_hash)) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
        const skinUrl = `https://${url.host}/csl/global/textures/${row.skin_hash}`;
        const texture = { timestamp: Date.now(), profileId: uuid, profileName: row.username,
          textures: { SKIN: { url: skinUrl, ...(row.model === 'slim' ? { metadata: { model: 'slim' } } : {}) } } };
        let property;
        try { property = await signTextureProperty(JSON.stringify(texture), env); }
        catch { return error('skin_signing_key_not_configured', 503); }
        return response({ id: uuid, name: row.username, properties: [{ name: 'textures', ...property }] }, 200, { 'Cache-Control': 'public, max-age=20' });
      }
      const profile = /^\/csl\/global\/([^/]+)\.json$/.exec(url.pathname);
      if (profile) {
        let username;
        try { username = decodeURIComponent(profile[1]); } catch { return error('invalid_username', 400); }
        if (!validUsername(username)) return error('invalid_username', 400);
        const row = await env.DB.prepare('SELECT username, skin_hash, model FROM skin_users WHERE username_key = ?1').bind(username.toLowerCase()).first();
        if (!row?.skin_hash || !HASH.test(row.skin_hash)) return error('skin_not_found', 404);
        return response({ username: row.username, textures: { [row.model === 'slim' ? 'slim' : 'default']: row.skin_hash } }, 200, {
          'Cache-Control': 'public, max-age=20',
        });
      }
      const texture = /^\/csl\/global\/textures\/([a-f0-9]{64})$/.exec(url.pathname);
      if (texture) {
        const row = await env.DB.prepare('SELECT skin_png FROM skin_users WHERE skin_hash = ?1 LIMIT 1').bind(texture[1]).first();
        if (!row?.skin_png) return error('texture_not_found', 404);
        const stored = row.skin_png;
        const bytes = Array.isArray(stored) && stored.length <= MAX_SKIN_BYTES
          ? Uint8Array.from(stored)
          : stored instanceof ArrayBuffer ? new Uint8Array(stored)
          : ArrayBuffer.isView(stored) ? new Uint8Array(stored.buffer, stored.byteOffset, stored.byteLength)
          : undefined;
        if (!bytes || !hasPngHeader(bytes)) return error('invalid_stored_skin', 500);
        return new Response(bytes, { headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        } });
      }
    }
    return error('not_found', 404);
  },
};
