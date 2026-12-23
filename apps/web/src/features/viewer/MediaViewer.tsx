import { useEffect, useRef, useState } from 'preact/hooks';
import type { MediaItem } from '@moialbum/schema';
import { formatBytes, formatDate } from '../../core/format.js';

interface MediaViewerProps {
  items: MediaItem[];
  index: number;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
}

export function MediaViewer({
  items,
  index,
  onChangeIndex,
  onClose,
}: MediaViewerProps) {
  const item = items[index];
  const thumbSrc = `media/thumb/${item.id}.webp`;
  const viewSrc =
    item.kind === 'video'
      ? `media/view/${item.id}.mp4`
      : `media/view/${item.id}.webp`;
  const originalHref = `media/original/${item.id}${item.originalExt}?download=1`;

  const [photoSrc, setPhotoSrc] = useState(thumbSrc);
  const touchStartX = useRef<number | null>(null);

  // Show thumbnail immediately, then swap to full view after img.decode()
  useEffect(() => {
    if (item.kind !== 'photo') return;
    let cancelled = false;
    setPhotoSrc(thumbSrc);

    const img = new Image();
    img.src = viewSrc;
    img
      .decode()
      .then(() => {
        if (!cancelled) setPhotoSrc(viewSrc);
      })
      .catch(() => {
        if (!cancelled) setPhotoSrc(viewSrc);
      });

    // Prefetch +-2 neighbor photo views
    for (const offset of [-2, -1, 1, 2]) {
      const neighbor = items[index + offset];
      if (neighbor && neighbor.kind === 'photo') {
        const pre = new Image();
        pre.src = `media/view/${neighbor.id}.webp`;
      }
    }

    return () => {
      cancelled = true;
    };
  }, [item.id, item.kind, thumbSrc, viewSrc, index, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && index > 0) onChangeIndex(index - 1);
      if (e.key === 'ArrowRight' && index < items.length - 1) {
        onChangeIndex(index + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onChangeIndex, onClose]);

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx > 0 && index > 0) onChangeIndex(index - 1);
    if (dx < 0 && index < items.length - 1) onChangeIndex(index + 1);
  };

  return (
    <div class="viewer" role="dialog" aria-modal="true" aria-label="Media viewer">
      <header class="viewerBar">
        <div class="viewerMeta">
          <span class="viewerCounter">
            {index + 1} / {items.length}
          </span>
          <span class="count">
            {formatDate(item.takenAt)} · {item.w}×{item.h}
          </span>
        </div>
        <div class="actions">
          <a
            class="btn btnPrimary"
            href={originalHref}
            download={`moialbum-${item.id}${item.originalExt}`}
          >
            <span class="hideSm">Download </span>
            {formatBytes(item.originalBytes)}
          </a>
          <button
            type="button"
            class="btn btnIcon"
            onClick={onClose}
            aria-label="Close viewer"
          >
            ✕
          </button>
        </div>
      </header>

      <div
        class="viewerStage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {item.kind === 'video' ? (
          <video
            key={item.id}
            class="viewerMedia"
            controls
            autoPlay
            playsInline
            poster={thumbSrc}
            src={viewSrc}
          />
        ) : (
          <img class="viewerMedia" src={photoSrc} alt="" />
        )}

        {index > 0 && (
          <button
            type="button"
            class="navBtn navPrev"
            onClick={() => onChangeIndex(index - 1)}
            aria-label="Previous"
          >
            ‹
          </button>
        )}
        {index < items.length - 1 && (
          <button
            type="button"
            class="navBtn navNext"
            onClick={() => onChangeIndex(index + 1)}
            aria-label="Next"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}
