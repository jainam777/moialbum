import type { MediaItem } from '@moialbum/schema';

export interface LayoutTile {
  item: MediaItem;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutRow {
  y: number;
  h: number;
  tiles: LayoutTile[];
}

export interface JustifiedLayout {
  rows: LayoutRow[];
  totalHeight: number;
}

/**
 * Pure justified row layout (Google Photos style).
 * Scales each completed row to exactly fill containerWidth.
 */
export function computeJustifiedLayout(
  items: MediaItem[],
  containerWidth: number,
  targetRowHeight = 220,
  gap = 6
): JustifiedLayout {
  if (containerWidth <= 0 || items.length === 0) {
    return { rows: [], totalHeight: 0 };
  }

  const rows: LayoutRow[] = [];
  let rowItems: Array<{ item: MediaItem; index: number; ratio: number }> = [];
  let rowWidthAtTarget = 0;
  let y = 0;

  const flushRow = (justify: boolean) => {
    if (rowItems.length === 0) return;

    const totalGaps = (rowItems.length - 1) * gap;
    const sumRatios = rowItems.reduce((acc, r) => acc + r.ratio, 0);
    const rowHeight = justify
      ? Math.max(80, Math.round((containerWidth - totalGaps) / sumRatios))
      : targetRowHeight;

    let x = 0;
    const tiles: LayoutTile[] = rowItems.map((entry, idx) => {
      const isLast = justify && idx === rowItems.length - 1;
      const w = isLast
        ? Math.max(40, containerWidth - x)
        : Math.round(entry.ratio * rowHeight);
      const tile: LayoutTile = {
        item: entry.item,
        index: entry.index,
        x,
        y,
        w,
        h: rowHeight,
      };
      x += w + gap;
      return tile;
    });

    rows.push({ y, h: rowHeight, tiles });
    y += rowHeight + gap;
    rowItems = [];
    rowWidthAtTarget = 0;
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const ratio = item.w > 0 && item.h > 0 ? item.w / item.h : 1.333;
    const itemWidth = ratio * targetRowHeight;

    rowItems.push({ item, index: i, ratio });
    rowWidthAtTarget += itemWidth + (rowItems.length > 1 ? gap : 0);

    if (rowWidthAtTarget >= containerWidth) {
      flushRow(true);
    }
  }

  // Last incomplete row: keep targetRowHeight without stretching awkwardly
  flushRow(false);

  return {
    rows,
    totalHeight: Math.max(0, y - gap),
  };
}

/**
 * Binary-searches visible row slice for a scroll viewport + buffer.
 */
export function getVisibleRows(
  rows: LayoutRow[],
  scrollTop: number,
  viewportHeight: number,
  bufferScreens = 2
): LayoutRow[] {
  if (rows.length === 0) return [];
  const minY = Math.max(0, scrollTop - viewportHeight * bufferScreens);
  const maxY = scrollTop + viewportHeight * (1 + bufferScreens);

  // Find first row whose bottom >= minY
  let lo = 0;
  let hi = rows.length - 1;
  let startIdx = rows.length;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].y + rows[mid].h >= minY) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  const visible: LayoutRow[] = [];
  for (let i = startIdx; i < rows.length; i++) {
    if (rows[i].y > maxY) break;
    visible.push(rows[i]);
  }
  return visible;
}
