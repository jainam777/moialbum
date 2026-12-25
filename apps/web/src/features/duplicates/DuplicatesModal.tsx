import { useEffect, useRef } from 'preact/hooks';
import type { DuplicateGroup } from '../../core/duplicates.js';
import { formatBytes, formatDate } from '../../core/format.js';
import { IconClose, IconTrash } from '../../ui/Icons.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

interface DuplicatesModalProps {
  groups: DuplicateGroup[];
  busy: boolean;
  onKeepAll: (group: DuplicateGroup) => void;
  onKeepOne: (group: DuplicateGroup) => void;
  onDeleteAll: (group: DuplicateGroup) => void;
  onClose: () => void;
}

export function DuplicatesModal({
  groups,
  busy,
  onKeepAll,
  onKeepOne,
  onDeleteAll,
  onClose,
}: DuplicatesModalProps) {
  useScrollLock(true);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  return (
    <div
      class="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Duplicate review"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={cardRef} tabIndex={-1} class="modalCard">
        <header class="modalHead">
          <div>
            <h2>Duplicate Review</h2>
            <p class="metaText">
              {groups.length} duplicate group{groups.length === 1 ? '' : 's'} found
            </p>
          </div>
          <button
            type="button"
            class="btn btnIcon"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
          >
            <IconClose />
          </button>
        </header>

        <div class="modalBody">
          {groups.length === 0 ? (
            <p class="empty">No duplicate images detected.</p>
          ) : (
            groups.map((group) => (
              <div class="dupGroup" key={group.key}>
                <div class="dupStrip">
                  {group.items.map((item, idx) => (
                    <div class="dupCard" key={item.id}>
                      <img
                        src={`media/thumb/${item.id}.webp`}
                        width={110}
                        height={90}
                        decoding="async"
                        alt=""
                      />
                      <span class="metaText">
                        #{idx + 1} · {item.w}×{item.h} ·{' '}
                        {formatBytes(item.originalBytes)}
                      </span>
                      <span class="metaText">{formatDate(item.takenAt)}</span>
                    </div>
                  ))}
                </div>

                <div class="dupActions">
                  <button
                    type="button"
                    class="btn"
                    disabled={busy}
                    onClick={() => onKeepAll(group)}
                    title="Keep all copies in this group"
                  >
                    Keep duplicates
                  </button>
                  <button
                    type="button"
                    class="btn btnPrimary"
                    disabled={busy}
                    onClick={() => onKeepOne(group)}
                    title="Keep #1 and delete the other copies from server"
                  >
                    Keep only 1
                  </button>
                  <button
                    type="button"
                    class="btn btnDanger"
                    disabled={busy}
                    onClick={() => onDeleteAll(group)}
                    title="Delete all copies in this group from server"
                  >
                    <IconTrash />
                    <span>Delete all</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
