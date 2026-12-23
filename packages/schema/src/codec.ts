import { encode, decode } from '@msgpack/msgpack';
import type { Catalog, MediaItem } from './types.js';

export const CURRENT_SCHEMA_VERSION = 1 as const;

/**
 * Encodes a Catalog to compact MessagePack binary format.
 */
export function encodeCatalog(catalog: Catalog): Uint8Array {
  return encode(catalog);
}

/**
 * Decodes and migrates a MessagePack binary buffer into a v1 Catalog.
 */
export function decodeCatalog(bytes: Uint8Array): Catalog {
  const raw = decode(bytes);
  return migrateCatalog(raw);
}

/**
 * Validates and migrates any supported catalog payload to schemaVersion 1.
 */
export function migrateCatalog(raw: unknown): Catalog {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid catalog payload: expected object');
  }

  const record = raw as Record<string, unknown>;
  const version = record.schemaVersion;

  if (version !== 1) {
    throw new Error(`Unsupported catalog schemaVersion: ${String(version)}`);
  }

  const rawItems = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.photos)
      ? record.photos
      : [];

  const items: MediaItem[] = rawItems.map((entry) => {
    const item = entry as Record<string, unknown>;
    return {
      id: String(item.id),
      kind: item.kind === 'video' ? 'video' : 'photo',
      w: Number(item.w),
      h: Number(item.h),
      takenAt: Number(item.takenAt),
      ...(item.duration !== undefined ? { duration: Number(item.duration) } : {}),
      thumbHash: toUint8Array(item.thumbHash),
      ...(item.rawExif !== undefined ? { rawExif: toUint8Array(item.rawExif) } : {}),
      originalExt: typeof item.originalExt === 'string' ? item.originalExt : '.jpg',
      originalBytes: typeof item.originalBytes === 'number' ? item.originalBytes : 0,
      collections: Array.isArray(item.collections) ? item.collections.map(String) : [],
    };
  });

  const collections = Array.isArray(record.collections)
    ? record.collections.map((c) => {
        const col = c as Record<string, unknown>;
        return {
          id: String(col.id),
          type: String(col.type),
          title: String(col.title),
          coverId: String(col.coverId),
        };
      })
    : [];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    generatedAt: typeof record.generatedAt === 'number' ? record.generatedAt : Date.now(),
    items,
    collections,
  };
}

function toUint8Array(val: unknown): Uint8Array {
  if (val instanceof Uint8Array) return val;
  if (Array.isArray(val)) return new Uint8Array(val);
  throw new Error('Expected Uint8Array for binary catalog field');
}
