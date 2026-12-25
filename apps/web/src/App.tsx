import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Catalog, MediaKind } from '@moialbum/schema';
import { getSession, logout, type AuthSession } from './adapters/authClient.js';
import { clearOfflineData } from './adapters/idbCache.js';
import {
  bootCatalog,
  scheduleIdleThumbPrefetch,
} from './adapters/offlineCatalogRepo.js';
import {
  filterMediaItems,
  groupCollectionsByType,
  type GridDensity,
  type SortOrder,
} from './core/collections.js';
import { AuthGate } from './features/auth/AuthGate.js';
import { FilterBar } from './features/collections/FilterBar.js';
import { JustifiedGrid } from './features/grid/JustifiedGrid.js';
import { Navbar } from './features/nav/Navbar.js';
import { Sidebar } from './features/nav/Sidebar.js';
import { MediaViewer } from './features/viewer/MediaViewer.js';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('moialbum-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return 'light';
}

export function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [activeType, setActiveType] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<MediaKind | 'all'>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [density, setDensity] = useState<GridDensity>('comfortable');
  const [searchQuery, setSearchQuery] = useState('');

  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('moialbum-theme', theme);
    } catch {}
  }, [theme]);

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

      // Open deep-linked ?photo=<id> automatically once authenticated
      const photoParam = new URLSearchParams(window.location.search).get('photo');
      if (photoParam) {
        const idx = nextCatalog.items.findIndex((i) => i.id === photoParam);
        if (idx !== -1) setViewerIndex(idx);
      }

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
      sortOrder,
      searchQuery,
    });
  }, [catalog, activeCollectionId, activeType, kindFilter, sortOrder, searchQuery]);

  const viewTitle = useMemo(() => {
    if (!catalog) return 'All Memories';
    if (activeCollectionId) {
      return (
        catalog.collections.find((c) => c.id === activeCollectionId)?.title ??
        'Album'
      );
    }
    if (activeType) {
      return groups.find((g) => g.type === activeType)?.label ?? activeType;
    }
    return 'All Memories';
  }, [catalog, activeCollectionId, activeType, groups]);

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
        <p class="metaText">Checking session…</p>
      </main>
    );
  }

  if (!session.authenticated) {
    return <AuthGate onAuthenticated={setSession} />;
  }

  return (
    <div class="appShell">
      <Navbar
        session={session}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setViewerIndex(null);
        }}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === 'light' ? 'dark' : 'light'))
        }
        storageUsed={storageUsed}
        onClearOffline={handleClearOffline}
        onLogout={handleLogout}
      />

      <div class="appBody">
        {catalog && (
          <Sidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            totalCount={catalog.items.length}
            groups={groups}
            activeType={activeType}
            activeCollectionId={activeCollectionId}
            onSelectAll={() => {
              setActiveType(null);
              setActiveCollectionId(null);
              setViewerIndex(null);
            }}
            onSelectType={(t) => {
              setActiveType(t);
              setActiveCollectionId(null);
              setViewerIndex(null);
            }}
            onSelectCollection={(t, id) => {
              setActiveType(t);
              setActiveCollectionId(id);
              setViewerIndex(null);
            }}
          />
        )}

        <main class="mainContent">
          {catalog && (
            <FilterBar
              title={viewTitle}
              count={visibleItems.length}
              kindFilter={kindFilter}
              sortOrder={sortOrder}
              density={density}
              onSelectKind={(k) => {
                setKindFilter(k);
                setViewerIndex(null);
              }}
              onSelectSort={(s) => {
                setSortOrder(s);
                setViewerIndex(null);
              }}
              onSelectDensity={setDensity}
            />
          )}

          {error && <p class="empty errorMsg">{error}</p>}
          {!error && !catalog && <p class="empty">Loading catalog…</p>}
          {catalog && (
            <JustifiedGrid
              items={visibleItems}
              density={density}
              onSelect={setViewerIndex}
            />
          )}
        </main>
      </div>

      {catalog && viewerIndex !== null && visibleItems[viewerIndex] && (
        <MediaViewer
          items={visibleItems}
          collections={catalog.collections}
          index={viewerIndex}
          onChangeIndex={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  );
}
