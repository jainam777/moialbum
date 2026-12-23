import { promises as fs } from 'node:fs';
import YAML from 'yaml';
import { minimatch } from 'minimatch';
import type {
  AlbumManifestConfig,
  Collection,
  CollectionRule,
  MediaItem,
} from '@moialbum/schema';

export interface ItemWithRelPath {
  relPath: string;
  item: MediaItem;
}

export async function loadAlbumConfig(
  yamlPath: string | null
): Promise<AlbumManifestConfig> {
  if (!yamlPath) return { collections: [] };
  try {
    const text = await fs.readFile(yamlPath, 'utf8');
    const parsed = YAML.parse(text) as Partial<AlbumManifestConfig> | null;
    if (!parsed || !Array.isArray(parsed.collections)) {
      return { collections: [] };
    }
    return { collections: parsed.collections };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { collections: [] };
    }
    throw err;
  }
}

function matchesRule(
  relPath: string,
  takenAt: number,
  rule: CollectionRule
): boolean {
  const normRel = relPath.replace(/\\/g, '/');

  if (rule.folder) {
    const prefix = rule.folder.replace(/\\/g, '/').replace(/\/+$/, '') + '/';
    if (normRel.startsWith(prefix)) return true;
  }

  if (rule.files && rule.files.length > 0) {
    for (const pattern of rule.files) {
      if (minimatch(normRel, pattern, { matchBase: false })) {
        return true;
      }
    }
  }

  if (rule.dateRange) {
    const fromMs = Date.parse(rule.dateRange.from);
    const toMs = Date.parse(rule.dateRange.to);
    if (!Number.isNaN(fromMs) && !Number.isNaN(toMs)) {
      // Include full end day if date-only string
      const endMs =
        rule.dateRange.to.length <= 10 ? toMs + 86_400_000 - 1 : toMs;
      if (takenAt >= fromMs && takenAt <= endMs) return true;
    }
  }

  return false;
}

/**
 * Assigns collections to all media items and builds Collection metadata.
 * Items matching no rules are placed in the automatic "independent" collection.
 */
export function resolveCollections(
  entries: ItemWithRelPath[],
  config: AlbumManifestConfig
): { items: MediaItem[]; collections: Collection[] } {
  const coverByCol = new Map<string, string>();
  const rules = config.collections;

  const items: MediaItem[] = entries.map(({ relPath, item }) => {
    const matched: string[] = [];
    for (const rule of rules) {
      if (matchesRule(relPath, item.takenAt, rule)) {
        matched.push(rule.id);
        if (!coverByCol.has(rule.id)) {
          coverByCol.set(rule.id, item.id);
        }
      }
    }

    if (matched.length === 0) {
      matched.push('independent');
      if (!coverByCol.has('independent')) {
        coverByCol.set('independent', item.id);
      }
    }

    return { ...item, collections: matched };
  });

  const collections: Collection[] = [];
  for (const rule of rules) {
    const coverId = coverByCol.get(rule.id);
    if (coverId) {
      collections.push({
        id: rule.id,
        type: rule.type,
        title: rule.title,
        coverId,
      });
    }
  }

  const independentCover = coverByCol.get('independent');
  if (independentCover) {
    collections.push({
      id: 'independent',
      type: 'independent',
      title: 'Uncategorized',
      coverId: independentCover,
    });
  }

  return { items, collections };
}
