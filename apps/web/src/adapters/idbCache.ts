import type { Catalog } from '@moialbum/schema';

const DB_NAME = 'moialbum-db';
const DB_VERSION = 1;
const STORE_NAME = 'catalog';
const CURRENT_KEY = 'current';

export interface CachedCatalogRecord {
  version: string;
  catalog: Catalog;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCachedCatalog(): Promise<CachedCatalogRecord | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(CURRENT_KEY);
    req.onsuccess = () =>
      resolve((req.result as CachedCatalogRecord | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCachedCatalog(
  version: string,
  catalog: Catalog
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ version, catalog }, CURRENT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOfflineData(): Promise<void> {
  if (typeof indexedDB !== 'undefined') {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  if (typeof caches !== 'undefined') {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith('moialbum-'))
        .map((k) => caches.delete(k))
    );
  }
}
