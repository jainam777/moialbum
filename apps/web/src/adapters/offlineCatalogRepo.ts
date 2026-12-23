import type { Catalog } from '@moialbum/schema';
import { loadCachedCatalog, saveCachedCatalog } from './idbCache.js';
import { StaticCatalogRepo } from './staticCatalogRepo.js';

const networkRepo = new StaticCatalogRepo();

/**
 * Boot-sequence loader:
 * 1. Returns IndexedDB catalog immediately if present.
 * 2. Checks version.json in background and fetches new catalog if changed.
 */
export async function bootCatalog(
  onUpdate: (version: string, catalog: Catalog, updated: boolean) => void
): Promise<void> {
  const cached = await loadCachedCatalog().catch(() => null);
  if (cached) {
    onUpdate(cached.version, cached.catalog, false);
  }

  try {
    const remoteVersion = await networkRepo.getVersion();
    if (!cached || cached.version !== remoteVersion) {
      const fresh = await networkRepo.load();
      await saveCachedCatalog(fresh.version, fresh.catalog);
      onUpdate(fresh.version, fresh.catalog, true);
    }
  } catch (err) {
    // If offline and we already rendered cached catalog, stay usable
    if (!cached) {
      throw err;
    }
  }
}

/**
 * Prefetches thumbnails during browser idle time so repeat visits are instant.
 */
export function scheduleIdleThumbPrefetch(
  ids: string[],
  signal?: AbortSignal
): void {
  let idx = 0;
  const BATCH = 4;

  const scheduleNext = () => {
    if (signal?.aborted || idx >= ids.length) return;
    const ric =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? window.requestIdleCallback
        : (cb: () => void) => setTimeout(cb, 150);

    ric(async () => {
      if (signal?.aborted) return;
      const slice = ids.slice(idx, idx + BATCH);
      idx += BATCH;
      await Promise.allSettled(
        slice.map((id) =>
          fetch(`/media/thumb/${id}.webp`, { credentials: 'same-origin' })
        )
      );
      scheduleNext();
    });
  };

  scheduleNext();
}
