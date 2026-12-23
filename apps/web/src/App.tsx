import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Catalog, MediaKind } from '@moialbum/schema';
import { getSession, logout, type AuthSession } from './adapters/authClient.js';
import { clearOfflineData } from './adapters/idbCache.js';
import {
  bootCatalog,
  scheduleIdleThumbPrefetch,
} from './adapters/offlineCatalogRepo.js';
import { filterMediaItems, groupCollectionsByType } from './core/collections.js';
import { formatBytes } from './core/format.js';
import { AuthGate } from './features/auth/AuthGate.js';
import { CollectionBar } from './features/collections/CollectionBar.js';
import { JustifiedGrid } from './features/grid/JustifiedGrid.js';
import { MediaViewer } from './features/viewer/MediaViewer.js';

export function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<MediaKind | 'all'>('all');
  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSession()
      .then(setSession)
      .catch(() => setSession({ authenticated: false }));
  }, []);

  useEffect(() => {
    if (!session?.authenticated) {
      setCatalog(null);
      return;
    }

    const ac = new AbortController();
    navigator.storage?.persist?.().catch(() => {});

    const refreshEstimate = () => {
      navigator.storage
        ?.estimate?.()
        .then((est) => {
          if (typeof est.usage === 'number') setStorageUsed(est.usage);
        })
        .catch(() => {});
    };

    bootCatalog((_version, nextCatalog, updated) => {
      setCatalog(nextCatalog);
      refreshEstimate();

      if (updated && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'PRUNE_MEDIA',
          activeIds: nextCatalog.items.map((i) => i.id),
        });
      }

      scheduleIdleThumbPrefetch(
        nextCatalog.items.map((i) => i.id),
        ac.signal
      );
    }).catch((err) => {
      setError(err instanceof Error ? err.message : 'Failed to load album.');
    });

    return () => ac.abort();
  }, [session?.authenticated]);

  const groups = useMemo(
    () => (catalog ? groupCollectionsByType(catalog) : []),
    [catalog]
  );

  const visibleItems = useMemo(() => {
    if (!catalog) return [];
    return filterMediaItems(catalog, {
      collectionId: activeCollectionId,
      typeFilter: activeType,
      kind: kindFilter,
    });
  }, [catalog, activeCollectionId, activeType, kindFilter]);

  const handleClearOffline = async () => {
    await clearOfflineData();
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHE' });
    setStorageUsed(0);
  };

  const handleLogout = async () => {
    await clearOfflineData();
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHE' });
    await logout();
    setSession({ authenticated: false });
    setViewerIndex(null);
  };

  if (session === null) {
    return (
      <main class="authWrap">
        <p class="count">Checking session…</p>
      </main>
    );
  }

  if (!session.authenticated) {
    return <AuthGate onAuthenticated={setSession} />;
  }

  return (
    <>
      <header class="topbar">
        <div class="brand">
          <h1>MoiAlbum</h1>
          {catalog && (
            <span class="count">
              {visibleItems.length}
              {visibleItems.length !== catalog.items.length
                ? ` / ${catalog.items.length}`
                : ''}{' '}
              items
            </span>
          )}
        </div>
        <div class="actions">
          {session.familyName && <span class="count">{session.familyName}</span>}
          <button
            type="button"
            class="btn"
            onClick={handleClearOffline}
            title={
              storageUsed !== null
                ? `Offline cache: ${formatBytes(storageUsed)}`
                : 'Clear cached photos'
            }
          >
            Clear offline
            {storageUsed !== null && storageUsed > 0
              ? ` (${formatBytes(storageUsed)})`
              : ''}
          </button>
          <button type="button" class="btn" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      {catalog && (
        <CollectionBar
          groups={groups}
          activeType={activeType}
          activeCollectionId={activeCollectionId}
          kindFilter={kindFilter}
          onSelectType={(t) => {
            setActiveType(t);
            setViewerIndex(null);
          }}
          onSelectCollection={(id) => {
            setActiveCollectionId(id);
            setViewerIndex(null);
          }}
          onSelectKind={(k) => {
            setKindFilter(k);
            setViewerIndex(null);
          }}
        />
      )}

      {error && <p class="empty errorMsg">{error}</p>}
      {!error && !catalog && <p class="empty">Loading catalog…</p>}
      {catalog && (
        <JustifiedGrid items={visibleItems} onSelect={setViewerIndex} />
      )}

      {catalog && viewerIndex !== null && (
        <MediaViewer
          items={visibleItems}
          index={viewerIndex}
          onChangeIndex={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </>
  );
}
