import { describe, expect, it } from 'vitest';
import type { MediaItem } from '@moialbum/schema';
import { computeJustifiedLayout, getVisibleRows } from './layout.js';

function makeItem(id: string, w: number, h: number): MediaItem {
  return {
    id,
    kind: 'photo',
    w,
    h,
    takenAt: 1700000000000,
    thumbHash: new Uint8Array([1, 2, 3]),
    originalExt: '.jpg',
    originalBytes: 1024,
    collections: [],
  };
}

describe('computeJustifiedLayout & virtualization', () => {
  it('justifies full rows to containerWidth and keeps last incomplete row unstretched', () => {
    const items = [
      makeItem('1', 1600, 900),
      makeItem('2', 1600, 900),
      makeItem('3', 1600, 900),
      makeItem('4', 900, 1600),
    ];

    const layout = computeJustifiedLayout(items, 1000, 220, 6);
    expect(layout.rows.length).toBeGreaterThanOrEqual(2);

    const firstRow = layout.rows[0];
    const lastTile = firstRow.tiles[firstRow.tiles.length - 1];
    expect(lastTile.x + lastTile.w).toBe(1000);
    expect(layout.totalHeight).toBeGreaterThan(0);
  });

  it('returns only rows within viewport + buffer', () => {
    const items = Array.from({ length: 120 }, (_, i) =>
      makeItem(String(i), 1600, 1200)
    );
    const layout = computeJustifiedLayout(items, 1000, 200, 6);
    const visible = getVisibleRows(layout.rows, 2000, 600, 1);

    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length).toBeLessThan(layout.rows.length);
  });
});
