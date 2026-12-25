import type { DuplicateGroup } from '../../core/duplicates.js';
import { formatBytes, formatDate } from '../../core/format.js';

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
  return (
    <div class="modalBackdrop" role="dialog" aria-modal="true" aria-label="Duplicate review">
      <section class="modalCard">
        <header class="modalHead">
          <div>
            <h2>Duplicate Review</h2>
            <p class="metaText">
              {groups.length} duplicate group{groups.length === 1 ? '' : 's'} found
            </p>
          </div>
          <button type="button" class="btn btnIcon" onClick={onClose} aria-label="Close">
            ✕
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
                        #{idx + 1} · {item.w}×{item.h} · {formatBytes(item.originalBytes)}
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
                  >
                    Keep duplicates
                  </button>
                  <button
                    type="button"
                    class="btn btnPrimary"
                    disabled={busy}
                    onClick={() => onKeepOne(group)}
                  >
                    Keep only 1
                  </button>
                  <button
                    type="button"
                    class="btn menuDanger"
                    disabled={busy}
                    onClick={() => onDeleteAll(group)}
                  >
                    Delete all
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
