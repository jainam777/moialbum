import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { thumbHashToDataURL } from 'thumbhash';
import type { MediaItem } from '@moialbum/schema';
import type { GridDensity } from '../../core/collections.js';
import {
  computeJustifiedLayout,
  computeSectionedLayout,
  getVisibleHeaders,
  getVisibleRows,
  type LayoutSection,
} from '../../core/layout.js';
import { formatDuration } from '../../core/format.js';

interface JustifiedGridProps {
  items: MediaItem[];
  sections?: LayoutSection[] | null;
  density?: GridDensity;
  selectMode?: boolean;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelect: (index: number) => void;
}

const thumbUrlCache = new Map<string, string>();
function getPlaceholderUrl(item: MediaItem): string {
  let url = thumbUrlCache.get(item.id);
  if (!url && item.thumbHash.length > 0) {
    url = thumbHashToDataURL(item.thumbHash);
    thumbUrlCache.set(item.id, url);
  }
  return url ?? '';
}

function getTargetHeight(width: number, density: GridDensity): number {
  const mobile = width < 640;
  if (density === 'compact') return mobile ? 115 : 165;
  if (density === 'large') return mobile ? 210 : 300;
  return mobile ? 150 : 220;
}

export function JustifiedGrid({
  items,
  sections = null,
  density = 'comfortable',
  selectMode = false,
  selectedIds = [],
  onToggleSelect,
  onSelect,
}: JustifiedGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      const nextW = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (nextW > 0) setWidth(nextW);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScrollOrResize = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = containerRef.current;
        const topOffset = el ? el.getBoundingClientRect().top + window.scrollY : 0;
        setScrollTop(Math.max(0, window.scrollY - topOffset));
        setViewportH(window.innerHeight);
      });
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    onScrollOrResize();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  const targetHeight = getTargetHeight(width, density);

  const sectioned = useMemo(() => {
    if (!sections || sections.length <= 1) return null;
    return computeSectionedLayout(sections, width, targetHeight, 6, 44);
  }, [sections, width, targetHeight]);

  const flatLayout = useMemo(() => {
    if (sectioned) return null;
    return computeJustifiedLayout(items, width, targetHeight, 6);
  }, [sectioned, items, width, targetHeight]);

  const rows = sectioned ? sectioned.rows : flatLayout!.rows;
  const totalHeight = sectioned ? sectioned.totalHeight : flatLayout!.totalHeight;

  const visibleRows = useMemo(
    () => getVisibleRows(rows, scrollTop, viewportH, 2),
    [rows, scrollTop, viewportH]
  );

  const visibleHeaders = useMemo(
    () =>
      sectioned ? getVisibleHeaders(sectioned.headers, scrollTop, viewportH, 2) : [],
    [sectioned, scrollTop, viewportH]
  );

  if (items.length === 0) {
    return <p class="empty">No photos or videos match this filter.</p>;
  }

  return (
    <div class="gridShell">
      <div
        ref={containerRef}
        class="gridCanvas"
        style={{ height: `${totalHeight}px` }}
      >
        {visibleHeaders.map((h) => (
          <div
            key={`hdr-${h.id}`}
            class="albumDivider"
            style={{ top: `${h.y}px` }}
          >
            <span class="albumDividerTitle">{h.title}</span>
            <span class="pillCount">{h.count}</span>
            <span class="albumDividerLine" />
          </div>
        ))}

        {visibleRows.flatMap((row) =>
          row.tiles.map((tile) => {
            const placeholder = getPlaceholderUrl(tile.item);
            const isSelected = selectMode && selectedIds.includes(tile.item.id);
            return (
              <button
                key={tile.item.id}
                type="button"
                class={`tile ${isSelected ? 'tileSelected' : ''}`}
                onClick={() =>
                  selectMode && onToggleSelect
                    ? onToggleSelect(tile.item.id)
                    : onSelect(tile.index)
                }
                style={{
                  left: `${tile.x}px`,
                  top: `${tile.y}px`,
                  width: `${tile.w}px`,
                  height: `${tile.h}px`,
                  backgroundImage: placeholder ? `url(${placeholder})` : undefined,
                }}
                aria-label={
                  tile.item.kind === 'video' ? 'Open video' : 'Open photo'
                }
              >
                <img
                  src={`media/thumb/${tile.item.id}.webp`}
                  width={tile.w}
                  height={tile.h}
                  decoding="async"
                  loading="lazy"
                  alt=""
                />
                {selectMode && (
                  <span class={`selectCheck ${isSelected ? 'selectCheckOn' : ''}`}>
                    {isSelected ? '✓' : ''}
                  </span>
                )}
                {tile.item.kind === 'video' && (
                  <span class="videoBadge">
                    ▶ {formatDuration(tile.item.duration ?? 0)}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
