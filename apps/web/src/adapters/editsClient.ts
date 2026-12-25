import type { CatalogEdits } from '@moialbum/schema';
import { EMPTY_EDITS } from '../core/edits.js';

export async function fetchCatalogEdits(): Promise<CatalogEdits> {
  const res = await fetch('api/catalog/edits', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok) return EMPTY_EDITS;
  const data = (await res.json()) as Partial<CatalogEdits>;
  return {
    customCategories: Array.isArray(data.customCategories) ? data.customCategories : [],
    customCollections: Array.isArray(data.customCollections) ? data.customCollections : [],
    categoryOverrides:
      data.categoryOverrides && typeof data.categoryOverrides === 'object'
        ? data.categoryOverrides
        : {},
    deletedCategories: Array.isArray(data.deletedCategories)
      ? data.deletedCategories
      : [],
    collectionOverrides:
      data.collectionOverrides && typeof data.collectionOverrides === 'object'
        ? data.collectionOverrides
        : {},
    deletedCollections: Array.isArray(data.deletedCollections)
      ? data.deletedCollections
      : [],
    itemTags: data.itemTags && typeof data.itemTags === 'object' ? data.itemTags : {},
    deletedIds: Array.isArray(data.deletedIds) ? data.deletedIds : [],
    ignoredDuplicateGroups: Array.isArray(data.ignoredDuplicateGroups)
      ? data.ignoredDuplicateGroups
      : [],
    manualDuplicateGroups: Array.isArray(data.manualDuplicateGroups)
      ? data.manualDuplicateGroups
      : [],
  };
}

export async function saveCatalogEdits(
  edits: CatalogEdits,
  deleteMediaIds: string[] = []
): Promise<CatalogEdits> {
  const res = await fetch('api/catalog/edits', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ edits, deleteMediaIds }),
  });
  const data = (await res.json()) as { ok?: boolean; edits?: CatalogEdits; error?: string };
  if (!res.ok || !data.edits) {
    throw new Error(data.error ?? 'Failed to save changes.');
  }
  return data.edits;
}
