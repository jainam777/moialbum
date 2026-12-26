import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AlbumEvent, Catalog, CatalogEdits, MediaItem, MediaKind } from '@moialbum/schema';
import { getSession, logout, type AuthSession } from './adapters/authClient.js';
import { fetchCatalogEdits, saveCatalogEdits } from './adapters/editsClient.js';
import {
  deleteEvent,
  fetchEventView,
  listEvents,
  saveEvent,
} from './adapters/eventsClient.js';
import { clearOfflineData } from './adapters/idbCache.js';
import {
  bootCatalog,
  scheduleIdleThumbPrefetch,
} from './adapters/offlineCatalogRepo.js';
import {
  filterMediaItems,
  getPeopleInCollection,
  groupCollectionsByType,
  groupItemsByAlbumSections,
  type GridDensity,
  type SortOrder,
} from './core/collections.js';
import { findDuplicateGroups, type DuplicateGroup } from './core/duplicates.js';
import {
  applyCatalogEdits,
  batchApplyPeopleTags,
  copyItemsToCollection,
  deleteCollectionAndScrubTags,
  EMPTY_EDITS,
  moveItemsToCollection,
  slugifyId,
  toggleItemTag,
  upsertCustomCollection,
} from './core/edits.js';
import { AuthGate } from './features/auth/AuthGate.js';
import { GuestGate } from './features/auth/GuestGate.js';
import { BatchBar } from './features/collections/BatchBar.js';
import { FilterBar } from './features/collections/FilterBar.js';
import { DuplicatesModal } from './features/duplicates/DuplicatesModal.js';
import { JustifiedGrid } from './features/grid/JustifiedGrid.js';
import { EventModal } from './features/modals/EventModal.js';
import {
  ManageModal,
  type ManageModalState,
} from './features/modals/ManageModal.js';
import { TagPeopleModal } from './features/modals/TagPeopleModal.js';
import { Navbar } from './features/nav/Navbar.js';
import { Sidebar } from './features/nav/Sidebar.js';
import { MediaViewer } from './features/viewer/MediaViewer.js';
import { Logo } from './ui/Logo.js';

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
  const [manageModal, setManageModal] = useState<ManageModalState | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);
  const [tagTargetIds, setTagTargetIds] = useState<string[] | null>(null);
  const [events, setEvents] = useState<AlbumEvent[]>([]);
  const [guestEvent, setGuestEvent] = useState<AlbumEvent | null>(null);
  const [eventModal, setEventModal] = useState<{ open: boolean; event: AlbumEvent | null } | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [savingEdits, setSavingEdits] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(
    null
  );
  const [updateSeconds, setUpdateSeconds] = useState<number | null>(null);

  const [activeType, setActiveType] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([]);
  const [kindFilter, setKindFilter] = useState<MediaKind | 'all'>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [density, setDensity] = useState<GridDensity>('comfortable');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notify = (msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('moialbum-theme', theme);
    } catch {}
  }, [theme]);

  // Global Esc key cancels active modal, viewer, selection, or drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (eventModal) {
        setEventModal(null);
        return;
      }
      if (tagTargetIds) {
        setTagTargetIds(null);
        return;
      }
      if (manageModal) {
        setManageModal(null);
        setManageError(null);
        return;
      }
      if (dupsOpen) {
        setDupsOpen(false);
        return;
      }
      if (viewerIndex !== null) {
        setViewerIndex(null);
        return;
      }
      if (selectedIds.length > 0) {
        setSelectedIds([]);
        return;
      }
      if (sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    eventModal,
    tagTargetIds,
    manageModal,
    dupsOpen,
    viewerIndex,
    selectedIds.length,
    sidebarOpen,
  ]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let cancelled = false;

    const triggerUpdateBanner = (nextVer?: string) => {
      const guardKey = 'moialbum-reloaded-ver';
      if (nextVer && sessionStorage.getItem(guardKey) === nextVer) return;
      if (nextVer) sessionStorage.setItem(guardKey, nextVer);
      if (!cancelled) {
        setUpdateSeconds((prev) => (prev === null ? 5 : prev));
      }
    };

    const checkRelease = async () => {
      try {
        const res = await fetch(`./release.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (data.version && data.version !== __APP_VERSION__) {
          triggerUpdateBanner(data.version);
        }
      } catch {}
    };

    checkRelease();
    const onVis = () => {
      if (document.visibilityState === 'visible') checkRelease();
    };
    document.addEventListener('visibilitychange', onVis);

    const onCtrlChange = () => triggerUpdateBanner();
    const onSwMsg = (e: MessageEvent) => {
      if (e.data?.type === 'SW_UPDATED') triggerUpdateBanner();
    };
    navigator.serviceWorker?.addEventListener('controllerchange', onCtrlChange);
    navigator.serviceWorker?.addEventListener('message', onSwMsg);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      navigator.serviceWorker?.removeEventListener(
        'controllerchange',
        onCtrlChange
      );
      navigator.serviceWorker?.removeEventListener('message', onSwMsg);
    };
  }, []);

  useEffect(() => {
    if (updateSeconds === null) return;
    if (updateSeconds <= 0) {
      const doReload = async () => {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.startsWith('moialbum-shell-'))
              .map((k) => caches.delete(k))
          );
        }
        const reg = await navigator.serviceWorker?.getRegistration?.();
        await reg?.update().catch(() => {});
        window.location.reload();
      };
      doReload();
      return;
    }
    const timer = window.setTimeout(
      () => setUpdateSeconds((s) => (s !== null ? s - 1 : null)),
      1000
    );
    return () => clearTimeout(timer);
  }, [updateSeconds]);

  useEffect(() => {
    getSession()
      .then(setSession)
      .catch(() => setSession({ authenticated: false }));
  }, []);

  useEffect(() => {
    if (!session?.authenticated) {
      setBaseCatalog(null);
      setGuestEvent(null);
      return;
    }

    if (session.role === 'guest' && session.eventId) {
      fetchEventView(session.eventId)
        .then(setGuestEvent)
        .catch((err) =>
          setError(err instanceof Error ? err.message : 'Unable to load event.')
        );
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
    listEvents().then(setEvents).catch(() => {});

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
        ? groupCollectionsByType(
            catalog,
            edits.customCategories,
            edits.categoryOverrides ?? {},
            edits.deletedCategories ?? []
          )
        : [],
    [
      catalog,
      edits.customCategories,
      edits.categoryOverrides,
      edits.deletedCategories,
    ]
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
    if (activeEventId) {
      const ev = events.find((e) => e.id === activeEventId);
      const idSet = new Set(ev?.items.map((i) => i.id) ?? []);
      return catalog.items.filter((i) => idSet.has(i.id));
    }
    return filterMediaItems(catalog, {
      collectionId: activeCollectionId,
      typeFilter: activeType,
      kind: kindFilter,
      sortOrder,
      searchQuery,
      personIds: selectedPersonIds,
      personMatch: 'any',
    });
  }, [
    catalog,
    activeEventId,
    events,
    activeCollectionId,
    activeType,
    kindFilter,
    sortOrder,
    searchQuery,
    selectedPersonIds,
  ]);

  // Bifurcate into album sections when browsing All Memories or a Category
  const albumSections = useMemo(() => {
    if (
      !catalog ||
      activeEventId ||
      activeCollectionId ||
      selectedPersonIds.length > 0
    ) {
      return null;
    }
    const secs = groupItemsByAlbumSections(visibleItems, catalog.collections);
    return secs.length > 1 ? secs : null;
  }, [
    catalog,
    activeEventId,
    activeCollectionId,
    selectedPersonIds.length,
    visibleItems,
  ]);

  const orderedItems = useMemo(
    () =>
      albumSections ? albumSections.flatMap((s) => s.items) : visibleItems,
    [albumSections, visibleItems]
  );

  const viewTitle = useMemo(() => {
    if (!catalog) return 'All Memories';
    if (activeEventId) {
      return `Event: ${events.find((e) => e.id === activeEventId)?.title ?? 'Event'}`;
    }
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
    const prev = edits;
    setEdits(nextEdits);
    setSavingEdits(true);
    try {
      const saved = await saveCatalogEdits(nextEdits, deleteMediaIds);
      setEdits(saved);
    } catch (err) {
      setEdits(prev);
      const msg =
        err instanceof Error ? err.message : 'Operation not permitted or failed.';
      notify(msg, true);
      throw err;
    } finally {
      setSavingEdits(false);
    }
  };

  const handleManageSubmit = async (value: string) => {
    if (!manageModal) return;
    setManageError(null);

    if (manageModal.kind === 'create-category') {
      const type = slugifyId(value);
      if (groups.some((g) => g.type === type || g.label.toLowerCase() === value.toLowerCase())) {
        setManageError(`Category "${value}" already exists.`);
        return;
      }
      await persistEdits({
        ...edits,
        customCategories: [...edits.customCategories, { type, label: value }],
      });
      setManageModal(null);
      notify(`Created category "${value}".`);
      return;
    }

    if (manageModal.kind === 'edit-category') {
      await persistEdits({
        ...edits,
        categoryOverrides: {
          ...(edits.categoryOverrides ?? {}),
          [manageModal.type]: value,
        },
      });
      setManageModal(null);
      notify(`Renamed category to "${value}".`);
      return;
    }

    if (manageModal.kind === 'create-collection') {
      const id = slugifyId(`${manageModal.type}-${value}`);
      if (
        catalog?.collections.some(
          (c) =>
            c.id === id ||
            (c.type === manageModal.type &&
              c.title.toLowerCase() === value.toLowerCase())
        )
      ) {
        setManageError(`"${value}" already exists in ${manageModal.categoryLabel}.`);
        return;
      }
      await persistEdits(
        upsertCustomCollection(edits, {
          id,
          type: manageModal.type,
          title: value,
          coverId: '',
        })
      );
      setManageModal(null);
      notify(`Created "${value}".`);
      return;
    }

    if (manageModal.kind === 'edit-collection') {
      await persistEdits({
        ...edits,
        collectionOverrides: {
          ...(edits.collectionOverrides ?? {}),
          [manageModal.id]: value,
        },
      });
      setManageModal(null);
      notify(`Renamed to "${value}".`);
    }
  };

  const handleManageDelete = async () => {
    if (!manageModal) return;

    if (manageModal.kind === 'edit-category') {
      if (manageModal.type === 'independent') {
        setManageError('Uncategorized cannot be deleted.');
        return;
      }
      await persistEdits({
        ...edits,
        deletedCategories: Array.from(
          new Set([...(edits.deletedCategories ?? []), manageModal.type])
        ),
      });
      if (activeType === manageModal.type) {
        setActiveType(null);
        setActiveCollectionId(null);
      }
      setManageModal(null);
      notify(`Deleted category "${manageModal.label}".`);
      return;
    }

    if (manageModal.kind === 'edit-collection') {
      if (manageModal.id === 'independent') {
        setManageError('Uncategorized cannot be deleted.');
        return;
      }
      if (catalog) {
        await persistEdits(
          deleteCollectionAndScrubTags(catalog, edits, manageModal.id)
        );
      }
      if (activeCollectionId === manageModal.id) {
        setActiveCollectionId(null);
      }
      setSelectedPersonIds((prev) => prev.filter((id) => id !== manageModal.id));
      setManageModal(null);
      notify(`Deleted "${manageModal.title}" and cleaned up tags.`);
      return;
    }

    if (manageModal.kind === 'confirm-delete-items') {
      const delIds = manageModal.itemIds;
      await persistEdits(
        {
          ...edits,
          deletedIds: Array.from(new Set([...edits.deletedIds, ...delIds])),
        },
        delIds
      );
      setManageModal(null);
      setViewerIndex(null);
      setSelectedIds([]);
      notify(`Deleted ${delIds.length} item${delIds.length === 1 ? '' : 's'}.`);
    }
  };

  const handleCopyTo = (targetColId: string) => {
    if (!catalog || selectedIds.length === 0) {
      notify('Select at least one image first.', true);
      return;
    }
    const next = copyItemsToCollection(catalog, edits, selectedIds, targetColId);
    persistEdits(next);
    setSelectedIds([]);
    notify(`Copied ${selectedIds.length} item(s).`);
  };

  const handleMoveTo = (targetColId: string) => {
    if (!catalog || selectedIds.length === 0) {
      notify('Select at least one image first.', true);
      return;
    }
    const next = moveItemsToCollection(
      catalog,
      edits,
      selectedIds,
      activeCollectionId,
      targetColId
    );
    persistEdits(next);
    setSelectedIds([]);
    notify(`Moved ${selectedIds.length} item(s).`);
  };

  const handleMarkDuplicate = () => {
    if (selectedIds.length < 2) {
      notify('Select at least 2 images to mark as duplicates.', true);
      return;
    }
    persistEdits({
      ...edits,
      manualDuplicateGroups: [...edits.manualDuplicateGroups, selectedIds],
    });
    setSelectedIds([]);
    setDupsOpen(true);
  };

  const handleApplyPeopleTags = async (
    chosenPersonIds: string[],
    mode: 'add' | 'replace'
  ) => {
    if (!catalog || !tagTargetIds) return;
    const next = batchApplyPeopleTags(
      catalog,
      edits,
      tagTargetIds,
      chosenPersonIds,
      mode
    );
    await persistEdits(next);
    setTagTargetIds(null);
    setSelectedIds([]);
    notify('Updated person tags.');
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

  const handleAddToEvent = async (eventId: string) => {
    if (!catalog || selectedIds.length === 0) return;
    const ev = events.find((e) => e.id === eventId);
    if (!ev) return;

    const map = new Map(ev.items.map((i) => [i.id, i]));
    for (const id of selectedIds) {
      const item = catalog.items.find((i) => i.id === id);
      if (item) {
        map.set(item.id, {
          id: item.id,
          kind: item.kind,
          w: item.w,
          h: item.h,
          takenAt: item.takenAt,
          ...(item.duration !== undefined ? { duration: item.duration } : {}),
        });
      }
    }
    const updated = await saveEvent({
      id: ev.id,
      title: ev.title,
      expiresAt: ev.expiresAt,
      items: Array.from(map.values()),
    });
    setEvents((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    setSelectedIds([]);
    notify(`Added ${selectedIds.length} item(s) to "${ev.title}".`);
  };

  const handleClearOffline = async () => {
    await clearOfflineData();
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHE' });
    setStorageUsed(0);
    notify('Offline cache cleared.');
  };

  const handleLogout = async () => {
    await clearOfflineData();
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHE' });
    await logout();
    setSession({ authenticated: false });
    setViewerIndex(null);
  };

  const eventQueryId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('event')
      : null;

  if (session === null) {
    return (
      <main class="authWrap">
        <p class="metaText">Checking session…</p>
      </main>
    );
  }

  if (!session.authenticated) {
    if (eventQueryId) {
      return <GuestGate eventId={eventQueryId} onAuthenticated={setSession} />;
    }
    return <AuthGate onAuthenticated={setSession} />;
  }

  if (session.role === 'guest') {
    const guestItems: MediaItem[] = (guestEvent?.items ?? []).map((i) => ({
      ...i,
      thumbHash: new Uint8Array(0),
      originalExt: '',
      originalBytes: 0,
      collections: [],
    }));
    const wmText = `${session.familyName || 'Guest'} · ${guestEvent?.title || 'MoiAlbum'}`;

    return (
      <div class="appShell protectedMedia">
        <header class="navbar">
          <div class="navLeft">
            <Logo size={26} />
            <span class="pillBadge">{guestEvent?.title ?? 'Event'}</span>
          </div>
          <div class="navRight" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span class="metaText hideSm">{session.familyName}</span>
            <button type="button" class="btn" onClick={handleLogout}>
              Exit
            </button>
          </div>
        </header>

        <main class="mainContent">
          {error && <p class="empty errorMsg">{error}</p>}
          {!error && !guestEvent && <p class="empty">Loading event…</p>}
          {guestEvent && (
            <JustifiedGrid
              items={guestItems}
              density="comfortable"
              guestMode={true}
              onSelect={setViewerIndex}
            />
          )}
        </main>

        {guestEvent && viewerIndex !== null && guestItems[viewerIndex] && (
          <MediaViewer
            items={guestItems}
            collections={[]}
            index={viewerIndex}
            guestMode={true}
            watermarkText={wmText}
            onChangeIndex={setViewerIndex}
            onOpenTagPeople={() => {}}
            onDeleteItem={() => {}}
            onToggleTag={() => {}}
            onClose={() => setViewerIndex(null)}
          />
        )}
      </div>
    );
  }

  const peopleCols =
    catalog?.collections.filter((c) => c.type === 'character') ?? [];

  const initialTagSelection =
    tagTargetIds && tagTargetIds.length === 1 && catalog
      ? catalog.items
          .find((i) => i.id === tagTargetIds[0])
          ?.collections.filter((cid) =>
            peopleCols.some((p) => p.id === cid)
          ) ?? []
      : [];

  return (
    <div class="appShell">
      <Navbar
        session={session}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setViewerIndex(null);
        }}
        onToggleSidebar={() => {
          setSidebarOpen((v) => {
            const next = !v;
            if (next) setSelectedIds([]);
            return next;
          });
        }}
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
            activeEventId={activeEventId}
            events={events}
            peopleInActiveAlbum={peopleInActiveAlbum}
            selectedPersonIds={selectedPersonIds}
            duplicateCount={duplicateGroups.length}
            onSelectAll={() => {
              setActiveType(null);
              setActiveCollectionId(null);
              setActiveEventId(null);
              setSelectedPersonIds([]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onSelectType={(t) => {
              setActiveType(t);
              setActiveCollectionId(null);
              setActiveEventId(null);
              setSelectedPersonIds([]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onSelectCollection={(t, id) => {
              setActiveType(t);
              setActiveCollectionId(id);
              setActiveEventId(null);
              setSelectedPersonIds([]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onSelectEvent={(evId) => {
              setActiveType(null);
              setActiveCollectionId(null);
              setActiveEventId(evId);
              setSelectedPersonIds([]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onSelectPerson={(pid) => {
              setActiveType(null);
              setActiveCollectionId(null);
              setActiveEventId(null);
              setSelectedPersonIds([pid]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onSelectAlbumPerson={(pid) => {
              setSelectedPersonIds([pid]);
              setSelectedIds([]);
              setViewerIndex(null);
            }}
            onOpenCreateEvent={() => {
              setSidebarOpen(false);
              setEventModal({ open: true, event: null });
            }}
            onOpenEditEvent={(ev) => {
              setSidebarOpen(false);
              setEventModal({ open: true, event: ev });
            }}
            onOpenCreateCategory={() => {
              setSidebarOpen(false);
              setManageError(null);
              setManageModal({ kind: 'create-category' });
            }}
            onOpenEditCategory={(type, label) => {
              setSidebarOpen(false);
              setManageError(null);
              setManageModal({ kind: 'edit-category', type, label });
            }}
            onOpenCreateCollection={(type, categoryLabel) => {
              setSidebarOpen(false);
              setManageError(null);
              setManageModal({
                kind: 'create-collection',
                type,
                categoryLabel,
              });
            }}
            onOpenEditCollection={(id, title, type) => {
              setSidebarOpen(false);
              setManageError(null);
              setManageModal({ kind: 'edit-collection', id, title, type });
            }}
            onOpenDuplicates={() => {
              setSidebarOpen(false);
              setDupsOpen(true);
            }}
          />
        )}

        <main class="mainContent">
          {catalog && (
            <FilterBar
              title={viewTitle}
              count={orderedItems.length}
              selectedCount={selectedIds.length}
              kindFilter={kindFilter}
              sortOrder={sortOrder}
              density={density}
              allSelected={
                orderedItems.length > 0 &&
                selectedIds.length === orderedItems.length
              }
              onToggleSelectAll={() => {
                if (selectedIds.length === orderedItems.length) {
                  setSelectedIds([]);
                } else {
                  setSelectedIds(orderedItems.map((i) => i.id));
                }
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
              items={orderedItems}
              sections={albumSections}
              density={density}
              selectedIds={selectedIds}
              onToggleSelect={(id) => {
                setSidebarOpen(false);
                setSelectedIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id]
                );
              }}
              onToggleSelectGroup={(groupIds) => {
                setSidebarOpen(false);
                setSelectedIds((prev) => {
                  const set = new Set(prev);
                  const allIn = groupIds.every((id) => set.has(id));
                  if (allIn) {
                    return prev.filter((id) => !groupIds.includes(id));
                  }
                  for (const id of groupIds) set.add(id);
                  return Array.from(set);
                });
              }}
              onSelect={(idx) => {
                setSidebarOpen(false);
                setViewerIndex(idx);
              }}
            />
          )}
        </main>
      </div>

      {catalog && (
        <BatchBar
          selectedCount={selectedIds.length}
          collections={catalog.collections}
          events={events}
          onCopyTo={handleCopyTo}
          onMoveTo={handleMoveTo}
          onAddToEvent={handleAddToEvent}
          onOpenTagPeople={() => setTagTargetIds(selectedIds)}
          onMarkDuplicate={handleMarkDuplicate}
          onDeleteSelected={() =>
            setManageModal({
              kind: 'confirm-delete-items',
              itemIds: selectedIds,
            })
          }
          onClear={() => setSelectedIds([])}
        />
      )}

      {eventModal?.open && (
        <EventModal
          event={eventModal.event}
          onSave={async (payload) => {
            const saved = await saveEvent(payload);
            setEvents((prev) => {
              const exists = prev.some((e) => e.id === saved.id);
              return exists
                ? prev.map((e) => (e.id === saved.id ? saved : e))
                : [...prev, saved];
            });
            setEventModal({ open: true, event: saved });
            notify(`Saved event "${saved.title}".`);
          }}
          onDelete={async (id) => {
            await deleteEvent(id);
            setEvents((prev) => prev.filter((e) => e.id !== id));
            if (activeEventId === id) setActiveEventId(null);
            setEventModal(null);
            notify('Event deleted.');
          }}
          onClose={() => setEventModal(null)}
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

      {manageModal && (
        <ManageModal
          state={manageModal}
          error={manageError}
          onSubmitName={handleManageSubmit}
          onDelete={handleManageDelete}
          onClose={() => {
            setManageModal(null);
            setManageError(null);
          }}
        />
      )}

      {tagTargetIds && catalog && (
        <TagPeopleModal
          itemCount={tagTargetIds.length}
          peopleCols={peopleCols}
          initialSelectedIds={initialTagSelection}
          onApply={handleApplyPeopleTags}
          onCreatePerson={async (name) => {
            const id = slugifyId(`character-${name}`);
            await persistEdits(
              upsertCustomCollection(edits, {
                id,
                type: 'character',
                title: name,
                coverId: '',
              })
            );
            notify(`Added person "${name}".`);
            return id;
          }}
          onRenamePerson={(id, title) => {
            setManageError(null);
            setManageModal({
              kind: 'edit-collection',
              id,
              title,
              type: 'character',
            });
          }}
          onDeletePerson={(id, title) => {
            persistEdits(deleteCollectionAndScrubTags(catalog, edits, id));
            setSelectedPersonIds((prev) => prev.filter((x) => x !== id));
            notify(`Deleted "${title}" and cleaned up tags.`);
          }}
          onClose={() => setTagTargetIds(null)}
        />
      )}

      {catalog && viewerIndex !== null && orderedItems[viewerIndex] && (
        <MediaViewer
          items={orderedItems}
          collections={catalog.collections}
          index={viewerIndex}
          onChangeIndex={setViewerIndex}
          onOpenTagPeople={(item) => setTagTargetIds([item.id])}
          onDeleteItem={(item) =>
            setManageModal({
              kind: 'confirm-delete-items',
              itemIds: [item.id],
            })
          }
          onToggleTag={(itemId, colId, add) =>
            persistEdits(toggleItemTag(catalog, edits, [itemId], colId, add))
          }
          onClose={() => setViewerIndex(null)}
        />
      )}

      {toast && (
        <div class={`toast ${toast.isError ? 'toastErr' : ''}`} role="status">
          <span>{toast.msg}</span>
          <button
            type="button"
            class="miniIconBtn"
            onClick={() => setToast(null)}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {updateSeconds !== null && (
        <div class="updateBanner" role="status" aria-live="polite">
          <span>
            Page refreshing in {updateSeconds}s to roll out new features for you…
          </span>
          <button
            type="button"
            class="miniBtn miniBtnPrimary"
            onClick={() => setUpdateSeconds(0)}
          >
            Refresh now
          </button>
        </div>
      )}
    </div>
  );
}
