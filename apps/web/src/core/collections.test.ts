import { describe, expect, it } from 'vitest';
import type { Catalog } from '@moialbum/schema';
import { filterMediaItems, groupCollectionsByType } from './collections.js';

const sampleCatalog: Catalog = {
  schemaVersion: 1,
  generatedAt: 1735000000000,
  collections: [
    { id: 'goa', type: 'vacation', title: 'Goa 2025', coverId: 'p1' },
    { id: 'asha', type: 'character', title: 'Asha', coverId: 'p1' },
    { id: 'diwali', type: 'occasion', title: 'Diwali', coverId: 'v1' },
    { id: 'independent', type: 'independent', title: 'Uncategorized', coverId: 'p2' },
    { id: 'recipes', type: 'custom', title: 'Family Recipes', coverId: 'p2' },
  ],
  items: [
    {
      id: 'p1',
      kind: 'photo',
      w: 1600,
      h: 1200,
      takenAt: Date.parse('2025-01-10T10:00:00Z'),
      thumbHash: new Uint8Array([1]),
      originalExt: '.jpg',
      originalBytes: 1000,
      collections: ['goa', 'asha'],
    },
    {
      id: 'v1',
      kind: 'video',
      w: 1920,
      h: 1080,
      takenAt: Date.parse('2024-11-01T10:00:00Z'),
      duration: 15,
      thumbHash: new Uint8Array([2]),
      originalExt: '.mp4',
      originalBytes: 5000,
      collections: ['diwali'],
    },
    {
      id: 'p2',
      kind: 'photo',
      w: 1200,
      h: 1600,
      takenAt: Date.parse('2023-05-01T10:00:00Z'),
      thumbHash: new Uint8Array([3]),
      originalExt: '.jpg',
      originalBytes: 800,
      collections: ['independent', 'recipes'],
    },
  ],
};

describe('collection grouping and filtering', () => {
  it('groups built-in and custom collection types with counts', () => {
    const groups = groupCollectionsByType(sampleCatalog);
    expect(groups.map((g) => g.type)).toEqual([
      'character',
      'vacation',
      'occasion',
      'independent',
      'custom',
    ]);
    expect(groups[0].collections[0].count).toBe(1);
  });

  it('filters by collection, type, media kind, searchQuery, and sortOrder', () => {
    expect(
      filterMediaItems(sampleCatalog, {
        collectionId: null,
        typeFilter: null,
        kind: 'video',
      }).map((i) => i.id)
    ).toEqual(['v1']);

    expect(
      filterMediaItems(sampleCatalog, {
        collectionId: null,
        typeFilter: 'vacation',
        kind: 'all',
      }).map((i) => i.id)
    ).toEqual(['p1']);

    expect(
      filterMediaItems(sampleCatalog, {
        collectionId: null,
        typeFilter: null,
        kind: 'all',
        searchQuery: '2023',
      }).map((i) => i.id)
    ).toEqual(['p2']);

    expect(
      filterMediaItems(sampleCatalog, {
        collectionId: null,
        typeFilter: null,
        kind: 'all',
        sortOrder: 'oldest',
      }).map((i) => i.id)
    ).toEqual(['p2', 'v1', 'p1']);
  });
});
