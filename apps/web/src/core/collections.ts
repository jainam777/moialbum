import type {
  Catalog,
  Collection,
  CustomCategory,
  MediaItem,
  MediaKind,
} from '@moialbum/schema';
import type { CollectionPlugin } from './ports.js';

export const DEFAULT_COLLECTION_PLUGINS: CollectionPlugin[] = [
  {
    type: 'character',
    label: 'Photos By People',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
  {
    type: 'vacation',
    label: 'Vacations',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
  {
    type: 'education',
    label: 'Education',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
  {
    type: 'occasion',
    label: 'Occasions',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
  {
    type: 'independent',
    label: 'Uncategorized',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
];

export interface CollectionWithCount extends Collection {
  count: number;
}

export interface CollectionGroup {
  type: string;
  label: string;
  collections: CollectionWithCount[];
}

export function groupCollectionsByType(
  catalog: Catalog,
  customCategories: CustomCategory[] = [],
  categoryOverrides: Record<string, string> = {},
  deletedCategories: string[] = [],
  plugins: CollectionPlugin[] = DEFAULT_COLLECTION_PLUGINS
): CollectionGroup[] {
  const deletedSet = new Set(deletedCategories);
  const counts = new Map<string, number>();
  for (const item of catalog.items) {
    for (const colId of item.collections) {
      counts.set(colId, (counts.get(colId) ?? 0) + 1);
    }
  }

  const byType = new Map<string, CollectionWithCount[]>();
  for (const col of catalog.collections) {
    if (deletedSet.has(col.type)) continue;
    const list = byType.get(col.type) ?? [];
    list.push({ ...col, count: counts.get(col.id) ?? 0 });
    byType.set(col.type, list);
  }

  const customLabelMap = new Map(customCategories.map((c) => [c.type, c.label]));
  const groups: CollectionGroup[] = [];
  const seenTypes = new Set<string>();

  for (const plugin of plugins) {
    if (deletedSet.has(plugin.type)) continue;
    seenTypes.add(plugin.type);
    const list = byType.get(plugin.type) ?? [];
    if (list.length === 0 && plugin.type !== 'character') continue;
    groups.push({
      type: plugin.type,
      label: categoryOverrides[plugin.type] ?? plugin.label,
      collections: [...list].sort(plugin.sort),
    });
  }

  for (const cat of customCategories) {
    if (seenTypes.has(cat.type) || deletedSet.has(cat.type)) continue;
    seenTypes.add(cat.type);
    const list = byType.get(cat.type) ?? [];
    groups.push({
      type: cat.type,
      label: categoryOverrides[cat.type] ?? cat.label,
      collections: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    });
  }

  for (const [type, list] of byType.entries()) {
    if (seenTypes.has(type) || list.length === 0) continue;
    groups.push({
      type,
      label:
        categoryOverrides[type] ??
        customLabelMap.get(type) ??
        type.charAt(0).toUpperCase() + type.slice(1),
      collections: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    });
  }

  return groups;
}

/**
 * Groups items into album sections for scroll bifurcation headers.
 */
export function groupItemsByAlbumSections(
  items: MediaItem[],
  collections: Collection[]
): Array<{ id: string; title: string; items: MediaItem[] }> {
  const nonPersonCols = collections.filter((c) => c.type !== 'character');
  const colById = new Map(nonPersonCols.map((c) => [c.id, c]));
  const buckets = new Map<string, { id: string; title: string; items: MediaItem[] }>();

  for (const item of items) {
    const primaryId =
      item.collections.find((cid) => colById.has(cid)) ?? 'independent';
    const col = colById.get(primaryId);
    const key = col ? col.id : 'independent';
    const title = col ? col.title : 'Uncategorized';
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { id: key, title, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(item);
  }

  return Array.from(buckets.values());
}

/**
 * Returns all Person ("character") collections that appear inside a given album/collection.
 * Powers the "Vacation -> Album by Person" sub-menu.
 */
export function getPeopleInCollection(
  catalog: Catalog,
  collectionId: string
): CollectionWithCount[] {
  const peopleCols = catalog.collections.filter((c) => c.type === 'character');
  if (peopleCols.length === 0) return [];

  const counts = new Map<string, number>();
  for (const item of catalog.items) {
    if (!item.collections.includes(collectionId)) continue;
    for (const p of peopleCols) {
      if (item.collections.includes(p.id)) {
        counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
      }
    }
  }

  return peopleCols
    .filter((p) => (counts.get(p.id) ?? 0) > 0)
    .map((p) => ({ ...p, count: counts.get(p.id) ?? 0 }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export type SortOrder = 'newest' | 'oldest';
export type GridDensity = 'compact' | 'comfortable' | 'large';

export interface MediaFilter {
  collectionId: string | null;
  typeFilter: string | null;
  kind: MediaKind | 'all';
  sortOrder?: SortOrder;
  searchQuery?: string;
  personIds?: string[];
  personMatch?: 'any' | 'all';
}

export function filterMediaItems(
  catalog: Catalog,
  filter: MediaFilter
): MediaItem[] {
  let typeCollectionIds: Set<string> | null = null;
  if (filter.typeFilter && !filter.collectionId) {
    typeCollectionIds = new Set(
      catalog.collections
        .filter((c) => c.type === filter.typeFilter)
        .map((c) => c.id)
    );
  }

  const query = filter.searchQuery?.trim().toLowerCase() ?? '';
  let matchingColIds: Set<string> | null = null;
  if (query) {
    matchingColIds = new Set(
      catalog.collections
        .filter((c) => c.title.toLowerCase().includes(query))
        .map((c) => c.id)
    );
  }

  const filtered = catalog.items.filter((item) => {
    if (filter.kind !== 'all' && item.kind !== filter.kind) {
      return false;
    }
    if (filter.collectionId && !item.collections.includes(filter.collectionId)) {
      return false;
    }
    if (
      typeCollectionIds &&
      !item.collections.some((id) => typeCollectionIds!.has(id))
    ) {
      return false;
    }
    if (filter.personIds && filter.personIds.length > 0) {
      const matchAll = filter.personMatch === 'all';
      const ok = matchAll
        ? filter.personIds.every((pid) => item.collections.includes(pid))
        : filter.personIds.some((pid) => item.collections.includes(pid));
      if (!ok) return false;
    }
    if (query) {
      const yearStr = String(new Date(item.takenAt).getFullYear());
      const matchesYear = yearStr.includes(query);
      const matchesCol = item.collections.some((id) => matchingColIds!.has(id));
      if (!matchesYear && !matchesCol) return false;
    }
    return true;
  });

  if (filter.sortOrder === 'oldest') {
    return [...filtered].sort((a, b) => a.takenAt - b.takenAt);
  }
  return [...filtered].sort((a, b) => b.takenAt - a.takenAt);
}
