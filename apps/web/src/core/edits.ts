import type { Catalog, CatalogEdits, Collection, MediaItem } from '@moialbum/schema';

export const EMPTY_EDITS: CatalogEdits = {
  customCategories: [],
  customCollections: [],
  categoryOverrides: {},
  deletedCategories: [],
  collectionOverrides: {},
  deletedCollections: [],
  itemTags: {},
  deletedIds: [],
  ignoredDuplicateGroups: [],
  manualDuplicateGroups: [],
};

export function slugifyId(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `col-${Date.now()}`
  );
}

/**
 * Merges server edits (custom categories/collections, renames, deletions, tags)
 * onto the immutable base catalog.
 */
export function applyCatalogEdits(
  catalog: Catalog,
  edits: CatalogEdits
): Catalog {
  const deleted = new Set(edits.deletedIds);
  const deletedCols = new Set(edits.deletedCollections ?? []);
  const deletedCats = new Set(edits.deletedCategories ?? []);
  const colRenames = edits.collectionOverrides ?? {};

  const colMap = new Map<string, Collection>();
  for (const c of catalog.collections) {
    if (!deletedCols.has(c.id) && !deletedCats.has(c.type)) {
      colMap.set(c.id, { ...c, title: colRenames[c.id] ?? c.title });
    }
  }
  for (const c of edits.customCollections) {
    if (!deletedCols.has(c.id) && !deletedCats.has(c.type)) {
      colMap.set(c.id, { ...c, title: colRenames[c.id] ?? c.title });
    }
  }

  const items: MediaItem[] = catalog.items
    .filter((item) => !deleted.has(item.id))
    .map((item) => {
      const rawCols = edits.itemTags[item.id] ?? item.collections;
      const validCols = rawCols.filter((cid) => colMap.has(cid));
      return {
        ...item,
        collections: validCols.length > 0 ? validCols : ['independent'],
      };
    });

  const collections = Array.from(colMap.values()).map((col) => {
    if (col.coverId && !deleted.has(col.coverId)) return col;
    const first = items.find((i) => i.collections.includes(col.id));
    return first ? { ...col, coverId: first.id } : col;
  });

  return { ...catalog, items, collections };
}

/**
 * Adds or restores a collection/person, clearing any prior deletion tombstone.
 */
export function upsertCustomCollection(
  edits: CatalogEdits,
  col: Collection
): CatalogEdits {
  const filteredCustom = edits.customCollections.filter((c) => c.id !== col.id);
  const nextDeletedCols = (edits.deletedCollections ?? []).filter(
    (id) => id !== col.id
  );
  const nextDeletedCats = (edits.deletedCategories ?? []).filter(
    (t) => t !== col.type
  );
  const nextColOverrides = { ...(edits.collectionOverrides ?? {}) };
  delete nextColOverrides[col.id];

  return {
    ...edits,
    customCollections: [...filteredCustom, col],
    deletedCollections: nextDeletedCols,
    deletedCategories: nextDeletedCats,
    collectionOverrides: nextColOverrides,
  };
}

/**
 * Deletes a collection/person and scrubs its tag ID from all itemTags metadata.
 */
export function deleteCollectionAndScrubTags(
  catalog: Catalog,
  edits: CatalogEdits,
  colId: string
): CatalogEdits {
  const nextTags = { ...edits.itemTags };
  for (const item of catalog.items) {
    const current = nextTags[item.id] ?? item.collections;
    if (current.includes(colId)) {
      const cleaned = current.filter((c) => c !== colId);
      nextTags[item.id] = cleaned.length > 0 ? cleaned : ['independent'];
    }
  }

  return {
    ...edits,
    customCollections: edits.customCollections.filter((c) => c.id !== colId),
    deletedCollections: Array.from(
      new Set([...(edits.deletedCollections ?? []), colId])
    ),
    itemTags: nextTags,
  };
}

export function copyItemsToCollection(
  catalog: Catalog,
  edits: CatalogEdits,
  itemIds: string[],
  targetColId: string
): CatalogEdits {
  const nextTags = { ...edits.itemTags };
  for (const id of itemIds) {
    const base =
      nextTags[id] ??
      catalog.items.find((i) => i.id === id)?.collections ??
      [];
    if (!base.includes(targetColId)) {
      nextTags[id] = [...base.filter((c) => c !== 'independent'), targetColId];
    }
  }
  return { ...edits, itemTags: nextTags };
}

export function moveItemsToCollection(
  catalog: Catalog,
  edits: CatalogEdits,
  itemIds: string[],
  fromColId: string | null,
  targetColId: string
): CatalogEdits {
  const nextTags = { ...edits.itemTags };
  for (const id of itemIds) {
    const base =
      nextTags[id] ??
      catalog.items.find((i) => i.id === id)?.collections ??
      [];
    const filtered = base.filter(
      (c) => c !== 'independent' && (fromColId ? c !== fromColId : true)
    );
    if (!filtered.includes(targetColId)) {
      filtered.push(targetColId);
    }
    nextTags[id] = filtered;
  }
  return { ...edits, itemTags: nextTags };
}

export function toggleItemTag(
  catalog: Catalog,
  edits: CatalogEdits,
  itemIds: string[],
  colId: string,
  add: boolean
): CatalogEdits {
  const nextTags = { ...edits.itemTags };
  for (const id of itemIds) {
    const base =
      nextTags[id] ??
      catalog.items.find((i) => i.id === id)?.collections ??
      [];
    if (add) {
      if (!base.includes(colId)) {
        nextTags[id] = [...base.filter((c) => c !== 'independent'), colId];
      }
    } else {
      const removed = base.filter((c) => c !== colId);
      nextTags[id] = removed.length > 0 ? removed : ['independent'];
    }
  }
  return { ...edits, itemTags: nextTags };
}

export function batchApplyPeopleTags(
  catalog: Catalog,
  edits: CatalogEdits,
  itemIds: string[],
  chosenPersonIds: string[],
  mode: 'add' | 'replace'
): CatalogEdits {
  const allPeopleSet = new Set(
    catalog.collections.filter((c) => c.type === 'character').map((c) => c.id)
  );
  const nextTags = { ...edits.itemTags };

  for (const id of itemIds) {
    const base =
      nextTags[id] ??
      catalog.items.find((i) => i.id === id)?.collections ??
      [];
    const nonPeople = base.filter((c) => c !== 'independent' && !allPeopleSet.has(c));

    if (mode === 'replace') {
      const merged = [...nonPeople, ...chosenPersonIds];
      nextTags[id] = merged.length > 0 ? merged : ['independent'];
    } else {
      const existingPeople = base.filter((c) => allPeopleSet.has(c));
      const mergedPeople = Array.from(
        new Set([...existingPeople, ...chosenPersonIds])
      );
      const merged = [...nonPeople, ...mergedPeople];
      nextTags[id] = merged.length > 0 ? merged : ['independent'];
    }
  }

  return { ...edits, itemTags: nextTags };
}
