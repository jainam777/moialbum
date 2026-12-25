import type { CatalogEdits, MediaItem } from '@moialbum/schema';

export interface DuplicateGroup {
  key: string;
  reason: 'near-duplicate' | 'manual';
  items: MediaItem[];
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Detects near-duplicate media (identical ThumbHash or matching dimensions + timestamp)
 * and combines with manually marked duplicate groups.
 */
export function findDuplicateGroups(
  items: MediaItem[],
  edits: CatalogEdits
): DuplicateGroup[] {
  const ignored = new Set(edits.ignoredDuplicateGroups);
  const byId = new Map(items.map((i) => [i.id, i]));
  const groups: DuplicateGroup[] = [];
  const seenKeys = new Set<string>();

  // 1. Manual duplicate groups
  for (const rawIds of edits.manualDuplicateGroups) {
    const valid = rawIds.map((id) => byId.get(id)).filter(Boolean) as MediaItem[];
    if (valid.length < 2) continue;
    const key = valid.map((i) => i.id).sort().join(',');
    if (ignored.has(key) || seenKeys.has(key)) continue;
    seenKeys.add(key);
    groups.push({ key, reason: 'manual', items: valid });
  }

  // 2. Automatic near-duplicate detection (same ThumbHash or same w*h + ~2s takenAt)
  const buckets = new Map<string, MediaItem[]>();
  for (const item of items) {
    const sig =
      item.thumbHash.length > 0
        ? `th:${toHex(item.thumbHash)}`
        : `dim:${item.w}x${item.h}:${Math.round(item.takenAt / 2000)}`;
    const list = buckets.get(sig) ?? [];
    list.push(item);
    buckets.set(sig, list);
  }

  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const key = list.map((i) => i.id).sort().join(',');
    if (ignored.has(key) || seenKeys.has(key)) continue;
    seenKeys.add(key);
    groups.push({ key, reason: 'near-duplicate', items: list });
  }

  return groups;
}
