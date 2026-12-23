import type { Catalog, Collection, MediaItem, MediaKind } from '@moialbum/schema';
import type { CollectionPlugin } from './ports.js';

export const DEFAULT_COLLECTION_PLUGINS: CollectionPlugin[] = [
  {
    type: 'character',
    label: 'People & Pets',
    sort: (a, b) => a.title.localeCompare(b.title),
  },
  {
    type: 'vacation',
    label: 'Vacations',
    sort: (a, b) => b.title.localeCompare(a.title),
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
  plugins: CollectionPlugin[] = DEFAULT_COLLECTION_PLUGINS
): CollectionGroup[] {
  const counts = new Map<string, number>();
  for (const item of catalog.items) {
    for (const colId of item.collections) {
      counts.set(colId, (counts.get(colId) ?? 0) + 1);
    }
  }

  const byType = new Map<string, CollectionWithCount[]>();
  for (const col of catalog.collections) {
    const list = byType.get(col.type) ?? [];
    list.push({ ...col, count: counts.get(col.id) ?? 0 });
    byType.set(col.type, list);
  }

  const groups: CollectionGroup[] = [];
  const seenTypes = new Set<string>();

  for (const plugin of plugins) {
    seenTypes.add(plugin.type);
    const list = byType.get(plugin.type);
    if (!list || list.length === 0) continue;
    groups.push({
      type: plugin.type,
      label: plugin.label,
      collections: [...list].sort(plugin.sort),
    });
  }

  // Support any custom open collection type without schema changes
  for (const [type, list] of byType.entries()) {
    if (seenTypes.has(type) || list.length === 0) continue;
    groups.push({
      type,
      label: type.charAt(0).toUpperCase() + type.slice(1),
      collections: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    });
  }

  return groups;
}

export interface MediaFilter {
  collectionId: string | null;
  typeFilter: string | null;
  kind: MediaKind | 'all';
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

  return catalog.items.filter((item) => {
    if (filter.kind !== 'all' && item.kind !== filter.kind) {
      return false;
    }
    if (filter.collectionId) {
      return item.collections.includes(filter.collectionId);
    }
    if (typeCollectionIds) {
      return item.collections.some((id) => typeCollectionIds!.has(id));
    }
    return true;
  });
}
