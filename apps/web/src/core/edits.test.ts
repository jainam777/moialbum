import { describe, expect, it } from 'vitest';
import type { Catalog } from '@moialbum/schema';
import { getPeopleInCollection } from './collections.js';
import { findDuplicateGroups } from './duplicates.js';
import {
  applyCatalogEdits,
  batchApplyPeopleTags,
  copyItemsToCollection,
  deleteCollectionAndScrubTags,
  EMPTY_EDITS,
  moveItemsToCollection,
  toggleItemTag,
  upsertCustomCollection,
} from './edits.js';

const baseCatalog: Catalog = {
  schemaVersion: 1,
  generatedAt: 1735000000000,
  collections: [
    { id: 'alibaug', type: 'vacation', title: 'Alibaug', coverId: 'p1' },
    { id: 'jaipur', type: 'vacation', title: 'Jaipur', coverId: 'p2' },
  ],
  items: [
    {
      id: 'p1',
      kind: 'photo',
      w: 1600,
      h: 1200,
      takenAt: 1735000000000,
      thumbHash: new Uint8Array([1, 2, 3]),
      originalExt: '.jpg',
      originalBytes: 1000,
      collections: ['alibaug'],
    },
    {
      id: 'p2',
      kind: 'photo',
      w: 1600,
      h: 1200,
      takenAt: 1735000000500,
      thumbHash: new Uint8Array([1, 2, 3]),
      originalExt: '.jpg',
      originalBytes: 1000,
      collections: ['jaipur'],
    },
  ],
};

describe('edits, person sub-menu, copy/move, and duplicate detection', () => {
  it('creates person album, tags multiple people, and computes By-Person in Alibaug', () => {
    let edits = {
      ...EMPTY_EDITS,
      customCollections: [
        { id: 'character-asha', type: 'character', title: 'Asha', coverId: '' },
      ],
    };
    edits = toggleItemTag(baseCatalog, edits, ['p1'], 'character-asha', true);
    const merged = applyCatalogEdits(baseCatalog, edits);

    const peopleInAlibaug = getPeopleInCollection(merged, 'alibaug');
    expect(peopleInAlibaug.map((p) => p.title)).toEqual(['Asha']);
    expect(peopleInAlibaug[0].count).toBe(1);
  });

  it('copies and moves items between collections', () => {
    const copied = copyItemsToCollection(baseCatalog, EMPTY_EDITS, ['p1'], 'jaipur');
    expect(copied.itemTags.p1).toEqual(['alibaug', 'jaipur']);

    const moved = moveItemsToCollection(
      baseCatalog,
      EMPTY_EDITS,
      ['p1'],
      'alibaug',
      'jaipur'
    );
    expect(moved.itemTags.p1).toEqual(['jaipur']);
  });

  it('detects near-duplicates and supports Keep All / deletedIds', () => {
    const groups = findDuplicateGroups(baseCatalog.items, EMPTY_EDITS);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((i) => i.id)).toEqual(['p1', 'p2']);

    const ignored = findDuplicateGroups(baseCatalog.items, {
      ...EMPTY_EDITS,
      ignoredDuplicateGroups: [groups[0].key],
    });
    expect(ignored).toHaveLength(0);
  });

  it('scrubs deleted tag from itemTags and allows re-creating deleted person', () => {
    let edits = upsertCustomCollection(EMPTY_EDITS, {
      id: 'character-jainam',
      type: 'character',
      title: 'Jainam',
      coverId: '',
    });
    edits = batchApplyPeopleTags(
      baseCatalog,
      edits,
      ['p1', 'p2'],
      ['character-jainam'],
      'add'
    );
    expect(edits.itemTags.p1).toContain('character-jainam');

    edits = deleteCollectionAndScrubTags(baseCatalog, edits, 'character-jainam');
    expect(edits.itemTags.p1).not.toContain('character-jainam');
    expect(edits.deletedCollections).toContain('character-jainam');

    edits = upsertCustomCollection(edits, {
      id: 'character-jainam',
      type: 'character',
      title: 'Jainam',
      coverId: '',
    });
    expect(edits.deletedCollections).not.toContain('character-jainam');
    const merged = applyCatalogEdits(baseCatalog, edits);
    expect(merged.collections.some((c) => c.id === 'character-jainam')).toBe(true);
  });
});
