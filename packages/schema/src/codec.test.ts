import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  decodeCatalog,
  encodeCatalog,
  migrateCatalog,
  type Catalog,
} from './index.js';

describe('@moialbum/schema', () => {
  it('round-trips a v1 catalog with photo and video items', () => {
    const sample: Catalog = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      generatedAt: 1735000000000,
      items: [
        {
          id: 'abc123def4567890',
          kind: 'photo',
          w: 1920,
          h: 1080,
          takenAt: 1734990000000,
          thumbHash: new Uint8Array([1, 2, 3, 4, 5]),
          originalExt: '.jpg',
          originalBytes: 2450000,
          collections: ['goa-2025'],
        },
        {
          id: 'fedcba9876543210',
          kind: 'video',
          w: 1080,
          h: 1920,
          takenAt: 1734995000000,
          duration: 12.4,
          thumbHash: new Uint8Array([9, 8, 7, 6]),
          originalExt: '.mov',
          originalBytes: 18500000,
          collections: ['independent'],
        },
      ],
      collections: [
        {
          id: 'goa-2025',
          type: 'vacation',
          title: 'Goa 2025',
          coverId: 'abc123def4567890',
        },
      ],
    };

    const bytes = encodeCatalog(sample);
    const decoded = decodeCatalog(bytes);

    expect(decoded.schemaVersion).toBe(1);
    expect(decoded.items).toHaveLength(2);
    expect(decoded.items[0].thumbHash).toBeInstanceOf(Uint8Array);
    expect(decoded.items[1].kind).toBe('video');
    expect(decoded.items[1].duration).toBe(12.4);
    expect(decoded.collections[0].title).toBe('Goa 2025');
  });

  it('rejects unsupported schema versions', () => {
    expect(() => migrateCatalog({ schemaVersion: 99 })).toThrow(
      /Unsupported catalog schemaVersion/
    );
  });
});
