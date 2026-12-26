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
  guestMode?: boolean;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onToggleSelectGroup?: (ids: string[]) => void;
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
  guestMode = false,
  selectedIds = [],
  onToggleSelect,
  onToggleSelectGroup,
  onSelect,
}: JustifiedGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);

  const [width, setWidth] = useState(960);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  const hasSelection = selectedIds.length > 0;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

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

  const sectionIdsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    if (sections) {
      for (const s of sections) {
        map.set(
          s.id,
          s.items.map((i) => i.id)
        );
      }
    }
    return map;
  }, [sections]);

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
    <div
      class={`gridShell ${guestMode ? 'protectedMedia' : ''}`}
      onContextMenu={guestMode ? (e) => e.preventDefault() : undefined}
    >
      <div
        ref={containerRef}
        class={`gridCanvas ${hasSelection ? 'gridSelecting' : ''}`}
        style={{ height: `${totalHeight}px` }}
      >
        {visibleHeaders.map((h) => {
          const groupIds = sectionIdsMap.get(h.id) ?? [];
          const groupAllSelected =
            groupIds.length > 0 && groupIds.every((id) => selectedSet.has(id));
          return (
            <div
              key={`hdr-${h.id}`}
              class="albumDivider"
              style={{ top: `${h.y}px` }}
            >
              {onToggleSelectGroup && groupIds.length > 0 && (
                <button
                  type="button"
                  class={`radioCircle ${groupAllSelected ? 'radioCircleOn' : ''}`}
                  onClick={() => onToggleSelectGroup(groupIds)}
                  title={
                    groupAllSelected
                      ? `Deselect all in ${h.title}`
                      : `Select all ${h.count} in ${h.title}`
                  }
                  aria-label={`Select all in ${h.title}`}
                >
                  {groupAllSelected ? '✓' : ''}
                </button>
              )}
              <span class="albumDividerTitle">{h.title}</span>
              <span class="pillCount">{h.count}</span>
              <span class="albumDividerLine" />
            </div>
          );
        })}

        {visibleRows.flatMap((row) =>
          row.tiles.map((tile) => {
            const placeholder = getPlaceholderUrl(tile.item);
            const isSelected = selectedSet.has(tile.item.id);
            return (
              <div
                key={tile.item.id}
                role="button"
                tabIndex={0}
                class={`tile ${isSelected ? 'tileSelected' : ''}`}
                onTouchStart={
                  guestMode
                    ? undefined
                    : () => {
                        longPressed.current = false;
                        longPressTimer.current = window.setTimeout(() => {
                          longPressed.current = true;
                          onToggleSelect?.(tile.item.id);
                        }, 380);
                      }
                }
                onTouchMove={() => {
                  if (longPressTimer.current) {
                    clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onTouchEnd={() => {
                  if (longPressTimer.current) {
                    clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onClick={() => {
                  if (longPressed.current) {
                    longPressed.current = false;
                    return;
                  }
                  if (hasSelection && onToggleSelect) {
                    onToggleSelect(tile.item.id);
                  } else {
                    onSelect(tile.index);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (hasSelection && onToggleSelect) {
                      onToggleSelect(tile.item.id);
                    } else {
                      onSelect(tile.index);
                    }
                  }
                }}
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
                  draggable={false}
                  alt=""
                />
                {!guestMode && (
                  <button
                    type="button"
                    class={`selectCheck ${isSelected ? 'selectCheckOn' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect?.(tile.item.id);
                    }}
                    aria-label={isSelected ? 'Deselect item' : 'Select item'}
                    title={isSelected ? 'Deselect' : 'Select'}
                  >
                    {isSelected ? '✓' : ''}
                  </button>
                )}
                {tile.item.kind === 'video' && (
                  <span class="videoBadge">
                    ▶ {formatDuration(tile.item.duration ?? 0)}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
