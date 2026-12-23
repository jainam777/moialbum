import { decodeCatalog, type Catalog, type VersionManifest } from '@moialbum/schema';
import type { CatalogRepository } from '../core/ports.js';

export class StaticCatalogRepo implements CatalogRepository {
  async getVersion(): Promise<string> {
    const manifest = await this.fetchManifest();
    return manifest.version;
  }

  async load(): Promise<{ version: string; catalog: Catalog }> {
    const manifest = await this.fetchManifest();
    const res = await fetch(`/data/${manifest.catalogFile}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) {
      throw new Error(`Failed to load catalog (${res.status})`);
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    return {
      version: manifest.version,
      catalog: decodeCatalog(buf),
    };
  }

  private async fetchManifest(): Promise<VersionManifest> {
    const res = await fetch('/data/version.json', {
      credentials: 'same-origin',
      cache: 'no-cache',
    });
    if (!res.ok) {
      throw new Error(`Failed to load version manifest (${res.status})`);
    }
    return (await res.json()) as VersionManifest;
  }
}
