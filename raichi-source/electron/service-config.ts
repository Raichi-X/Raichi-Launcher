import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { OnlineSetup } from '../src/shared/contracts';

interface PublicConfiguration { schema: 1; microsoftClientId: string; serviceOrigin: string; skinNetworkOrigin: string }
const empty: PublicConfiguration = { schema: 1, microsoftClientId: '', serviceOrigin: '', skinNetworkOrigin: '' };
export const setupLinks = Object.freeze({
  registration: 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
  registrationHelp: 'https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app',
  publicClientHelp: 'https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-app-registration',
  javaGraphics: 'https://help.minecraft.net/hc/en-us/articles/4409137348877-Minecraft-Performance-Issues-and-Glitches-FAQ',
});

export function clientId(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Enter the public Application (client) ID.');
  const id = value.trim().toLowerCase();
  if (id && (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id))) {
    throw new Error('Use the Application (client) ID from Microsoft’s Overview page. It has five groups separated by dashes.');
  }
  return id;
}
function configuration(value: unknown): PublicConfiguration {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid public service configuration.');
  const row = value as Record<string, unknown>;
  if (row.schema !== 1 || Object.keys(row).some(key => !['schema', 'microsoftClientId', 'serviceOrigin', 'skinNetworkOrigin'].includes(key))) {
    throw new Error('Only public IDs and the service origin belong in service-config.json.');
  }
  if (typeof row.serviceOrigin !== 'string' || row.serviceOrigin.length > 250) throw new Error('Invalid Raichi service origin.');
  let origin = '';
  if (row.serviceOrigin.trim()) {
    const url = new URL(row.serviceOrigin.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port ||
      !url.hostname.includes('.') || url.hostname.endsWith('.') || url.hostname === 'localhost' || /^\d+(?:\.\d+){3}$/.test(url.hostname) || url.hostname.includes(':')) {
      throw new Error('Use the HTTPS origin of Raichi’s deployed service, without a path, credentials or query.');
    }
    origin = url.origin;
  }
  const skinNetworkOrigin = parseSkinOrigin(row.skinNetworkOrigin);
  return { schema: 1, microsoftClientId: clientId(row.microsoftClientId), serviceOrigin: origin, skinNetworkOrigin };
}
function parseSkinOrigin(value: unknown): string {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || value.length > 250) throw new Error('Invalid Raichi skin network origin.');
  const trimmed = value.trim();
  if (!trimmed) return '';
  const url = new URL(trimmed);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port ||
    !url.hostname.includes('.') || url.hostname.endsWith('.') || url.hostname === 'localhost' || /^\d+(?:\.\d+){3}$/.test(url.hostname) || url.hostname.includes(':')) {
    throw new Error('Use the HTTPS origin of Raichi’s skin network, without a path, credentials or query.');
  }
  return url.origin;
}
async function readPublic(file: string): Promise<unknown> {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16_384) throw new Error('The public configuration file cannot be read.');
  const raw = await fs.readFile(file, 'utf8');
  if (Buffer.byteLength(raw) > 16_384) throw new Error('The public configuration is too large.');
  return JSON.parse(raw.replace(/^\uFEFF/,''));
}

/** Public release configuration only. This service never reads account/token stores. */
export class ServiceConfiguration {
  private bundled = { ...empty };
  private selected = '';
  private source: OnlineSetup['clientIdSource'] = 'missing';
  private selectedSkinNetworkOrigin = '';
  private skinOriginIsBundled = false;
  private warnings: string[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly directory: string, readonly bundledFile: string, readonly packaged: boolean, readonly environmentId?: string) {}
  private file() { return path.join(this.directory, 'online-setup-v1.json'); }
  async initialize() {
    try { this.bundled = configuration(await readPublic(this.bundledFile)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.warnings.push('The bundled public configuration is invalid. Online features remain unconfigured.');
    }
    if (this.bundled.microsoftClientId) { this.selected = this.bundled.microsoftClientId; this.source = 'release'; }
    this.selectedSkinNetworkOrigin = this.bundled.skinNetworkOrigin;
    this.skinOriginIsBundled = Boolean(this.bundled.skinNetworkOrigin);
    // Released service origins always come from the build. Renderer preferences
    // cannot redirect future account/store requests to another service.
    if (!this.packaged && this.environmentId) {
      try { this.selected = clientId(this.environmentId); this.source = this.selected ? 'environment' : 'missing'; }
      catch { this.warnings.push('RAICHI_MICROSOFT_CLIENT_ID is invalid and was ignored.'); }
    }
    if (!this.packaged || !this.bundled.microsoftClientId || !this.bundled.skinNetworkOrigin) {
      try {
        const value = await readPublic(this.file()) as Record<string, unknown>;
        if (value.schema !== 1 || Object.keys(value).some(key => !['schema', 'microsoftClientId', 'skinNetworkOrigin'].includes(key))) throw new Error('Invalid saved setup.');
        if (!this.selected && (!this.packaged || !this.bundled.microsoftClientId)) {
          this.selected = clientId(value.microsoftClientId); this.source = this.selected ? 'local' : 'missing';
        }
        if (!this.skinOriginIsBundled) this.selectedSkinNetworkOrigin = parseSkinOrigin(value.skinNetworkOrigin);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.warnings.push('A saved online setup value is invalid. Correct the skin-network URL in Online Setup.');
      }
    }
    return this.view();
  }
  async refreshLocal():Promise<OnlineSetup>{
    const saved=await this.savedValues();
    if(!this.skinOriginIsBundled)this.selectedSkinNetworkOrigin=saved.skinNetworkOrigin;
    if(!this.selected&&!this.bundled.microsoftClientId&&!this.environmentId&&saved.microsoftClientId){this.selected=saved.microsoftClientId;this.source='local';}
    return this.view();
  }
  view(): OnlineSetup {
    return { microsoftClientId: this.selected, clientIdSource: this.source, editable: !this.bundled.microsoftClientId && this.source !== 'environment',
      serviceOrigin: this.bundled.serviceOrigin, skinNetworkOrigin: this.selectedSkinNetworkOrigin, skinNetworkEditable: !this.skinOriginIsBundled, warnings: [...this.warnings],
      signIn: this.selected ? 'id-configured' : 'not-configured', services: this.bundled.serviceOrigin || this.selectedSkinNetworkOrigin ? 'origin-configured' : 'not-configured' };
  }
  private async savedValues(): Promise<{schema:1;microsoftClientId:string;skinNetworkOrigin:string}> {
    try {
      const value = await readPublic(this.file()) as Record<string, unknown>;
      if (value.schema !== 1 || Object.keys(value).some(key => !['schema', 'microsoftClientId', 'skinNetworkOrigin'].includes(key))) throw new Error('Invalid saved setup.');
      return { schema: 1, microsoftClientId: clientId(value.microsoftClientId), skinNetworkOrigin: parseSkinOrigin(value.skinNetworkOrigin) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { schema: 1, microsoftClientId: '', skinNetworkOrigin: '' };
      throw error;
    }
  }
  private async saveValues(value:{schema:1;microsoftClientId:string;skinNetworkOrigin:string}) {
    await fs.mkdir(this.directory, { recursive: true });
    const temporary = path.join(this.directory, `online-setup-${randomUUID()}.tmp`);
    try { await fs.writeFile(temporary, JSON.stringify(value, null, 2), { flag: 'wx' }); await fs.rename(temporary, this.file()); }
    finally { await fs.rm(temporary, { force: true }); }
  }
  setClientId(value: unknown): Promise<OnlineSetup> {
    const operation = this.queue.then(async () => {
      if (!this.view().editable) throw new Error('This build’s application ID is managed by its release configuration.');
      const id = clientId(value);
      const existing = await this.savedValues();
      await this.saveValues({ ...existing, microsoftClientId: id });
      this.selected = id; this.source = id ? 'local' : 'missing';
      this.warnings = this.warnings.filter(value => !value.startsWith('The saved sign-in setup'));
      return this.view();
    });
    this.queue = operation.catch(() => undefined); return operation;
  }
  setSkinNetworkOrigin(value: unknown): Promise<OnlineSetup> {
    const operation = this.queue.then(async () => {
      if (this.skinOriginIsBundled) throw new Error('This build’s skin-network address is managed by its release configuration.');
      if (typeof value !== 'string') throw new Error('Enter the HTTPS origin of the free skin network.');
      const origin = parseSkinOrigin(value);
      const existing = await this.savedValues();
      await this.saveValues({ ...existing, skinNetworkOrigin: origin });
      this.selectedSkinNetworkOrigin = origin;
      this.warnings = this.warnings.filter(warning => !warning.startsWith('A saved online setup value'));
      return this.view();
    });
    this.queue = operation.catch(() => undefined); return operation;
  }
}
