import { useEffect, useRef, useState } from 'preact/hooks';
import type { Collection, MediaItem } from '@moialbum/schema';
import { formatBytes, formatDate, formatDuration } from '../../core/format.js';
import {
  IconClose,
  IconDownload,
  IconInfo,
  IconShare,
  IconTag,
  IconTrash,
} from '../../ui/Icons.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

interface MediaViewerProps {
  items: MediaItem[];
  collections: Collection[];
  index: number;
  guestMode?: boolean;
  watermarkText?: string;
  onChangeIndex: (next: number) => void;
  onOpenTagPeople: (item: MediaItem) => void;
  onDeleteItem: (item: MediaItem) => void;
  onToggleTag: (itemId: string, colId: string, add: boolean) => void;
  onClose: () => void;
}

export function MediaViewer({
  items,
  collections,
  index,
  guestMode = false,
  watermarkText = '',
  onChangeIndex,
  onOpenTagPeople,
  onDeleteItem,
  onToggleTag,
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
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [swipeDx, setSwipeDx] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [shielded, setShielded] = useState(false);
  const [interacting, setInteracting] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLImageElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchPanStart = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null
  );
  const lastTapTime = useRef<number>(0);
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef<number>(1);
  const dragStart = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null
  );

  // Lock background page scroll while viewer is open (reference-counted)
  useScrollLock(true);

  // Guest mode screenshot / focus-loss / multi-finger gesture deterrence shield
  useEffect(() => {
    if (!guestMode) return;
    const hide = () => setShielded(true);
    const show = () => {
      if (document.visibilityState === 'visible') setShielded(false);
    };
    const onVis = () => {
      if (document.visibilityState !== 'visible') hide();
      else show();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        setShielded(true);
        setTimeout(() => setShielded(false), 2000);
      }
    };
    window.addEventListener('blur', hide);
    window.addEventListener('focus', show);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('focus', show);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keyup', onKey);
    };
  }, [guestMode]);

  // Reset zoom/pan/swipe when changing item
  useEffect(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeDx(0);
  }, [item.id]);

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
      if (e.key === '+' || e.key === '=') adjustZoom(0.5);
      if (e.key === '-') adjustZoom(-0.5);
      if (e.key === '0') resetZoom();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onChangeIndex, onClose]);

  const clampPan = (p: { x: number; y: number }, s: number) => {
    if (s <= 1) return { x: 0, y: 0 };
    const vp = viewportRef.current;
    const media = mediaRef.current;
    if (!vp || !media) return p;
    const maxX = Math.max(0, (media.offsetWidth * s - vp.clientWidth) / 2);
    const maxY = Math.max(0, (media.offsetHeight * s - vp.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, p.x)),
      y: Math.max(-maxY, Math.min(maxY, p.y)),
    };
  };

  const applyScale = (nextScale: number) => {
    const clamped = Math.min(4, Math.max(1, nextScale));
    setScale(clamped);
    setPan((prev) => clampPan(prev, clamped));
  };

  const adjustZoom = (delta: number) => {
    setScale((prev) => {
      const next = Math.min(4, Math.max(1, Math.round((prev + delta) * 4) / 4));
      setPan((p) => clampPan(p, next));
      return next;
    });
  };

  const resetZoom = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: WheelEvent) => {
    if (item.kind !== 'photo') return;
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.25 : -0.25);
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || scale <= 1 || item.kind !== 'photo') return;
    setInteracting(true);
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragStart.current || e.pointerType === 'touch') return;
    setPan(
      clampPan(
        {
          x: dragStart.current.px + (e.clientX - dragStart.current.x),
          y: dragStart.current.py + (e.clientY - dragStart.current.y),
        },
        scale
      )
    );
  };

  const handlePointerUp = () => {
    dragStart.current = null;
    setInteracting(false);
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (guestMode && e.touches.length >= 3) {
      setShielded(true);
      setTimeout(() => setShielded(false), 2000);
      return;
    }
    if (e.touches.length === 2 && item.kind === 'photo') {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist.current = Math.hypot(dx, dy);
      pinchStartScale.current = scale;
      touchStartX.current = null;
      touchPanStart.current = null;
      setInteracting(true);
      setSwipeDx(0);
      return;
    }
    if (e.touches.length === 1 && scale > 1 && item.kind === 'photo') {
      touchPanStart.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        px: pan.x,
        py: pan.y,
      };
      setInteracting(true);
      return;
    }
    if (e.touches.length === 1 && scale === 1) {
      touchStartX.current = e.touches[0]?.clientX ?? null;
      setInteracting(true);
      setSwipeDx(0);
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDist.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.min(
        4,
        Math.max(1, pinchStartScale.current * (dist / pinchStartDist.current))
      );
      applyScale(next);
      return;
    }
    if (e.touches.length === 1 && scale > 1 && touchPanStart.current) {
      setPan(
        clampPan(
          {
            x: touchPanStart.current.px + (e.touches[0].clientX - touchPanStart.current.x),
            y: touchPanStart.current.py + (e.touches[0].clientY - touchPanStart.current.y),
          },
          scale
        )
      );
      return;
    }
    if (e.touches.length === 1 && scale === 1 && touchStartX.current !== null) {
      const dx = e.touches[0].clientX - touchStartX.current;
      setSwipeDx(Math.max(-180, Math.min(180, dx)));
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    pinchStartDist.current = null;
    touchPanStart.current = null;
    setInteracting(false);

    if (e.touches.length === 0 && e.changedTouches.length === 1 && item.kind === 'photo') {
      const now = Date.now();
      const moved =
        touchStartX.current !== null
          ? Math.abs((e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current)
          : 0;
      if (moved < 12 && now - lastTapTime.current < 280) {
        lastTapTime.current = 0;
        touchStartX.current = null;
        setSwipeDx(0);
        if (scale > 1) resetZoom();
        else applyScale(2.5);
        return;
      }
      if (moved < 12) lastTapTime.current = now;
    }

    if (touchStartX.current === null || scale > 1) {
      setSwipeDx(0);
      return;
    }
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    setSwipeDx(0);
    if (Math.abs(dx) < 50) return;
    if (dx > 0 && index > 0) onChangeIndex(index - 1);
    if (dx < 0 && index < items.length - 1) onChangeIndex(index + 1);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?photo=${item.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MoiAlbum',
          text: 'Checkout MoiAlbum',
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`Checkout MoiAlbum ${shareUrl}`);
      setShareToast('Link copied!');
      setTimeout(() => setShareToast(null), 2000);
    } catch {
      setShareToast('Unable to copy');
      setTimeout(() => setShareToast(null), 2000);
    }
  };

  const itemCols = collections.filter((c) => item.collections.includes(c.id));
  const peopleCols = collections.filter((c) => c.type === 'character');

  const swipeRot = Math.max(-5, Math.min(5, swipeDx * 0.025));
  const swipeOpacity = 1 - Math.min(0.35, Math.abs(swipeDx) / 420);

  return (
    <div
      class={`viewer ${guestMode ? 'protectedMedia' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      onContextMenu={guestMode ? (e) => e.preventDefault() : undefined}
    >
      <header class="viewerBar">
        <div class="viewerMeta">
          <span class="viewerCounter">
            {index + 1} / {items.length}
          </span>
          <span class="viewerDate hideSm">{formatDate(item.takenAt)}</span>
        </div>

        <div class="viewerActions">
          {item.kind === 'photo' && (
            <div class="zoomGroup" role="group" aria-label="Zoom controls">
              <button
                type="button"
                class="vBtn"
                onClick={() => adjustZoom(-0.5)}
                disabled={scale <= 1}
                aria-label="Zoom out"
                title="Zoom out"
              >
                −
              </button>
              <button
                type="button"
                class="vBtn"
                onClick={resetZoom}
                aria-label="Reset zoom"
                title="Reset zoom (100%)"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                class="vBtn"
                onClick={() => adjustZoom(0.5)}
                disabled={scale >= 4}
                aria-label="Zoom in"
                title="Zoom in"
              >
                +
              </button>
            </div>
          )}

          <button
            type="button"
            class="vBtn"
            onClick={onClose}
            aria-label="Close viewer"
            title="Close viewer (Esc)"
          >
            <IconClose />
          </button>
        </div>
      </header>

      <div class="viewerBody">
        <div
          class={`viewerStage ${shielded ? 'viewerShielded' : ''}`}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div class="viewerViewport" ref={viewportRef}>
            {item.kind === 'video' ? (
              <video
                key={item.id}
                class="viewerMedia"
                controls
                controlsList={guestMode ? 'nodownload' : undefined}
                disablePictureInPicture={guestMode}
                autoPlay
                playsInline
                poster={thumbSrc}
                src={viewSrc}
                style={
                  swipeDx !== 0
                    ? {
                        transform: `translate3d(${swipeDx}px, 0, 0) rotate(${swipeRot}deg)`,
                        opacity: swipeOpacity,
                      }
                    : undefined
                }
              />
            ) : (
              <img
                ref={mediaRef}
                class="viewerMedia"
                src={photoSrc}
                alt=""
                draggable={false}
                onDblClick={() => (scale > 1 ? resetZoom() : applyScale(2.5))}
                style={{
                  transform:
                    scale > 1
                      ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`
                      : `translate3d(${swipeDx}px, 0, 0) rotate(${swipeRot}deg)`,
                  opacity: scale > 1 ? 1 : swipeOpacity,
                  transition:
                    interacting || swipeDx !== 0
                      ? 'none'
                      : 'transform 0.18s ease-out, opacity 0.18s ease-out',
                  cursor: scale > 1 ? 'grab' : 'zoom-in',
                }}
              />
            )}
          </div>

          {index > 0 && (
            <button
              type="button"
              class="navBtn navPrev hideSmNav"
              onClick={() => onChangeIndex(index - 1)}
              aria-label="Previous"
            >
              ‹
            </button>
          )}
          {index < items.length - 1 && (
            <button
              type="button"
              class="navBtn navNext hideSmNav"
              onClick={() => onChangeIndex(index + 1)}
              aria-label="Next"
            >
              ›
            </button>
          )}

          {guestMode && watermarkText && (
            <div class="watermarkOverlay" aria-hidden="true">
              <span>{watermarkText}</span>
              <span>{watermarkText}</span>
              <span>{watermarkText}</span>
              <span>{watermarkText}</span>
              <span>{watermarkText}</span>
            </div>
          )}
        </div>

        {infoOpen && (
          <aside class="infoDrawer" aria-label="Media information">
            <h3>Details</h3>
            <dl class="infoList">
              <dt>Date</dt>
              <dd>{formatDate(item.takenAt)}</dd>
              <dt>Resolution</dt>
              <dd>
                {item.w} × {item.h}
              </dd>
              <dt>Original Size</dt>
              <dd>
                {formatBytes(item.originalBytes)} ({item.originalExt})
              </dd>
              {item.duration !== undefined && (
                <>
                  <dt>Duration</dt>
                  <dd>{formatDuration(item.duration)}</dd>
                </>
              )}
              <dt>Albums</dt>
              <dd>
                {itemCols.length > 0
                  ? itemCols.map((c) => c.title).join(', ')
                  : 'Uncategorized'}
              </dd>
            </dl>

            {peopleCols.length > 0 && (
              <div class="tagSection">
                <h4>Tag People</h4>
                <div class="tagChips">
                  {peopleCols.map((p) => {
                    const tagged = item.collections.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        class={`tagChip ${tagged ? 'tagChipActive' : ''}`}
                        onClick={() => onToggleTag(item.id, p.id, !tagged)}
                      >
                        {tagged ? '✓ ' : '+ '}
                        {p.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      <footer class="viewerBottomBar">
        <button
          type="button"
          class="vBtn"
          disabled={index <= 0}
          onClick={() => onChangeIndex(index - 1)}
          aria-label="Previous"
          title="Previous (←)"
        >
          ‹
        </button>

        {!guestMode && (
          <div class="viewerBottomCenter">
            <button
              type="button"
              class="vBtn"
              onClick={() => onOpenTagPeople(item)}
              aria-label="Tag people"
              title="Tag people in this image"
            >
              <IconTag />
              <span class="hideSm">Tag</span>
            </button>

            <button
              type="button"
              class="vBtn"
              onClick={handleShare}
              aria-label="Share"
              title="Share image link (Checkout MoiAlbum)"
            >
              <IconShare />
              <span class="hideSm">{shareToast ?? 'Share'}</span>
            </button>

            <button
              type="button"
              class={`vBtn ${infoOpen ? 'vBtnActive' : ''}`}
              onClick={() => setInfoOpen((v) => !v)}
              aria-label="Details"
              title="Toggle media details & tags"
            >
              <IconInfo />
            </button>

            <a
              class="vBtn vBtnAccent"
              href={originalHref}
              download={`moialbum-${item.id}${item.originalExt}`}
              title="Download GPS-stripped original file"
            >
              <IconDownload />
              <span>{formatBytes(item.originalBytes)}</span>
            </a>

            <button
              type="button"
              class="vBtn vBtnDanger"
              onClick={() => onDeleteItem(item)}
              aria-label="Delete image"
              title="Delete image permanently"
            >
              <IconTrash />
            </button>
          </div>
        )}

        <button
          type="button"
          class="vBtn"
          disabled={index >= items.length - 1}
          onClick={() => onChangeIndex(index + 1)}
          aria-label="Next"
          title="Next (→)"
        >
          ›
        </button>
      </footer>
    </div>
  );
}
