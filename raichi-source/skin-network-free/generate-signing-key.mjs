import { generateKeyPairSync } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const destination = process.argv[2];
if (!destination) throw new Error('A private key output path is required.');
const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'der' },
});
await writeFile(destination, JSON.stringify({
  publicKeyDer: publicKey.toString('base64'),
  privateKeyPkcs8: privateKey.toString('base64'),
}), { flag: 'wx', mode: 0o600 });
