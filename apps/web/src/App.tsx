import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Catalog, CatalogEdits, MediaKind } from '@moialbum/schema';
import { getSession, logout, type AuthSession } from './adapters/authClient.js';
import { fetchCatalogEdits, saveCatalogEdits } from './adapters/editsClient.js';
import { clearOfflineData } from './adapters/idbCache.js';
import {
  bootCatalog,
  scheduleIdleThumbPrefetch,
} from './adapters/offlineCatalogRepo.js';
import {
  filterMediaItems,
  getPeopleInCollection,
  groupCollectionsByType,
  type GridDensity,
  type SortOrder,
} from './core/collections.js';
import { findDuplicateGroups, type DuplicateGroup } from './core/duplicates.js';
import {
  applyCatalogEdits,
  copyItemsToCollection,
  EMPTY_EDITS,
  moveItemsToCollection,
  slugifyId,
  toggleItemTag,
} from './core/edits.js';
import { AuthGate } from './features/auth/AuthGate.js';
import { BatchBar } from './features/collections/BatchBar.js';
import { FilterBar } from './features/collections/FilterBar.js';
import { DuplicatesModal } from './features/duplicates/DuplicatesModal.js';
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
  const [baseCatalog, setBaseCatalog] = useState<Catalog | null>(null);
  const [edits, setEdits] = useState<CatalogEdits>(EMPTY_EDITS);

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dupsOpen, setDupsOpen] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);

  const [activeType, setActiveType] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([]);
  const [personMatch, setPersonMatch] = useState<'any' | 'all'>('any');
  const [kindFilter, setKindFilter] = useState<MediaKind | 'all'>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [density, setDensity] = useState<GridDensity>('comfortable');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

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
      setBaseCatalog(null);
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

    fetchCatalogEdits().then(setEdits).catch(() => {});

    bootCatalog((_version, nextCatalog, updated) => {
      setBaseCatalog(nextCatalog);
      refreshEstimate();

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

  const catalog = useMemo(
    () => (baseCatalog ? applyCatalogEdits(baseCatalog, edits) : null),
    [baseCatalog, edits]
  );

  const groups = useMemo(
    () =>
      catalog
        ? groupCollectionsByType(catalog, edits.customCategories)
        : [],
    [catalog, edits.customCategories]
  );

  const peopleInActiveAlbum = useMemo(
    () =>
      catalog && activeCollectionId
        ? getPeopleInCollection(catalog, activeCollectionId)
        : [],
    [catalog, activeCollectionId]
  );

  const duplicateGroups = useMemo(
    () => (catalog ? findDuplicateGroups(catalog.items, edits) : []),
    [catalog, edits]
  );

  const visibleItems = useMemo(() => {
    if (!catalog) return [];
    return filterMediaItems(catalog, {
      collectionId: activeCollectionId,
      typeFilter: activeType,
      kind: kindFilter,
      sortOrder,
      searchQuery,
      personIds: selectedPersonIds,
      personMatch,
    });
  }, [
    catalog,
    activeCollectionId,
    activeType,
    kindFilter,
    sortOrder,
    searchQuery,
    selectedPersonIds,
    personMatch,
  ]);

  const viewTitle = useMemo(() => {
    if (!catalog) return 'All Memories';
    const base = activeCollectionId
      ? catalog.collections.find((c) => c.id === activeCollectionId)?.title ??
        'Album'
      : activeType
        ? groups.find((g) => g.type === activeType)?.label ?? activeType
        : 'All Memories';

    if (selectedPersonIds.length > 0) {
      const names = selectedPersonIds
        .map((id) => catalog.collections.find((c) => c.id === id)?.title ?? id)
        .join(', ');
      return activeCollectionId ? `${base} · ${names}` : names;
    }
    return base;
  }, [catalog, activeCollectionId, activeType, groups, selectedPersonIds]);

  const persistEdits = async (
    nextEdits: CatalogEdits,
    deleteMediaIds: string[] = []
  ) => {
    setEdits(nextEdits);
    setSavingEdits(true);
    try {
      const saved = await saveCatalogEdits(nextEdits, deleteMediaIds);
      setEdits(saved);
    } finally {
      setSavingEdits(false);
    }
  };

  const handleCreateCategory = (label: string) => {
    const type = slugifyId(label);
    if (edits.customCategories.some((c) => c.type === type)) return;
    persistEdits({
      ...edits,
      customCategories: [...edits.customCategories, { type, label }],
    });
  };

  const handleCreateCollection = (
    type: string,
    title: string,
    parentId?: string
  ) => {
    const id = slugifyId(`${type}-${title}`);
    if (catalog?.collections.some((c) => c.id === id)) return;
    persistEdits({
      ...edits,
      customCollections: [
        ...edits.customCollections,
        { id, type, title, coverId: '', ...(parentId ? { parentId } : {}) },
      ],
    });
  };

  const handleCopyTo = (targetColId: string) => {
    if (!catalog) return;
    const next = copyItemsToCollection(catalog, edits, selectedIds, targetColId);
    persistEdits(next);
    setSelectedIds([]);
    setSelectMode(false);
  };

  const handleMoveTo = (targetColId: string) => {
    if (!catalog) return;
    const next = moveItemsToCollection(
      catalog,
      edits,
      selectedIds,
      activeCollectionId,
      targetColId
    );
    persistEdits(next);
    setSelectedIds([]);
    setSelectMode(false);
  };

  const handleMarkDuplicate = () => {
    if (selectedIds.length < 2) return;
    persistEdits({
      ...edits,
      manualDuplicateGroups: [...edits.manualDuplicateGroups, selectedIds],
    });
    setSelectedIds([]);
    setSelectMode(false);
    setDupsOpen(true);
  };

  const handleKeepAllDups = (group: DuplicateGroup) => {
    persistEdits({
      ...edits,
      ignoredDuplicateGroups: [...edits.ignoredDuplicateGroups, group.key],
    });
  };

  const handleKeepOneDup = (group: DuplicateGroup) => {
    const [, ...toDelete] = group.items;
    const delIds = toDelete.map((i) => i.id);
    persistEdits(
      {
        ...edits,
        deletedIds: Array.from(new Set([...edits.deletedIds, ...delIds])),
      },
      delIds
    );
  };

  const handleDeleteAllDups = (group: DuplicateGroup) => {
    const delIds = group.items.map((i) => i.id);
    persistEdits(
      {
        ...edits,
        deletedIds: Array.from(new Set([...edits.deletedIds, ...delIds])),
      },
      delIds
    );
  };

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
            peopleInActiveAlbum={peopleInActiveAlbum}
            selectedPersonIds={selectedPersonIds}
            personMatch={personMatch}
            duplicateCount={duplicateGroups.length}
            onSelectAll={() => {
              setActiveType(null);
              setActiveCollectionId(null);
              setSelectedPersonIds([]);
              setViewerIndex(null);
            }}
            onSelectType={(t) => {
              setActiveType(t);
              setActiveCollectionId(null);
              setSelectedPersonIds([]);
              setViewerIndex(null);
            }}
            onSelectCollection={(t, id) => {
              setActiveType(t);
              setActiveCollectionId(id);
              setSelectedPersonIds([]);
              setViewerIndex(null);
            }}
            onTogglePerson={(pid) => {
              setSelectedPersonIds((prev) =>
                prev.includes(pid)
                  ? prev.filter((x) => x !== pid)
                  : [...prev, pid]
              );
              setViewerIndex(null);
            }}
            onTogglePersonMatch={() =>
              setPersonMatch((m) => (m === 'any' ? 'all' : 'any'))
            }
            onCreateCategory={handleCreateCategory}
            onCreateCollection={handleCreateCollection}
            onOpenDuplicates={() => setDupsOpen(true)}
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
              selectMode={selectMode}
              onToggleSelectMode={() => {
                setSelectMode((v) => !v);
                setSelectedIds([]);
              }}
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
              selectMode={selectMode}
              selectedIds={selectedIds}
              onToggleSelect={(id) =>
                setSelectedIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id]
                )
              }
              onSelect={setViewerIndex}
            />
          )}
        </main>
      </div>

      {catalog && (
        <BatchBar
          selectedCount={selectedIds.length}
          collections={catalog.collections}
          onCopyTo={handleCopyTo}
          onMoveTo={handleMoveTo}
          onMarkDuplicate={handleMarkDuplicate}
          onClear={() => {
            setSelectedIds([]);
            setSelectMode(false);
          }}
        />
      )}

      {dupsOpen && (
        <DuplicatesModal
          groups={duplicateGroups}
          busy={savingEdits}
          onKeepAll={handleKeepAllDups}
          onKeepOne={handleKeepOneDup}
          onDeleteAll={handleDeleteAllDups}
          onClose={() => setDupsOpen(false)}
        />
      )}

      {catalog && viewerIndex !== null && visibleItems[viewerIndex] && (
        <MediaViewer
          items={visibleItems}
          collections={catalog.collections}
          index={viewerIndex}
          onChangeIndex={setViewerIndex}
          onToggleTag={(itemId, colId, add) =>
            persistEdits(toggleItemTag(catalog, edits, [itemId], colId, add))
          }
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  );
}
