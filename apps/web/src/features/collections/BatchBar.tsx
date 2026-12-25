import { useState } from 'preact/hooks';
import type { Collection } from '@moialbum/schema';

interface BatchBarProps {
  selectedCount: number;
  collections: Collection[];
  onCopyTo: (targetColId: string) => void;
  onMoveTo: (targetColId: string) => void;
  onOpenTagPeople: () => void;
  onMarkDuplicate: () => void;
  onDeleteSelected: () => void;
  onClear: () => void;
}

export function BatchBar({
  selectedCount,
  collections,
  onCopyTo,
  onMoveTo,
  onOpenTagPeople,
  onMarkDuplicate,
  onDeleteSelected,
  onClear,
}: BatchBarProps) {
  const nonPeople = collections.filter((c) => c.type !== 'character');
  const [targetId, setTargetId] = useState(nonPeople[0]?.id ?? '');

  if (selectedCount === 0) return null;

  const effectiveTarget = targetId || nonPeople[0]?.id || '';

  return (
    <div class="batchBar" role="region" aria-label="Selection actions">
      <strong>{selectedCount} selected</strong>

      {nonPeople.length > 0 && (
        <div class="batchControls">
          <select
            class="selectCtrl"
            aria-label="Target album"
            value={effectiveTarget}
            onChange={(e) =>
              setTargetId((e.target as HTMLSelectElement).value)
            }
          >
            {nonPeople.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.type})
              </option>
            ))}
          </select>

          <button
            type="button"
            class="btn"
            onClick={() => effectiveTarget && onCopyTo(effectiveTarget)}
          >
            Copy to
          </button>
          <button
            type="button"
            class="btn"
            onClick={() => effectiveTarget && onMoveTo(effectiveTarget)}
          >
            Move to
          </button>
        </div>
      )}

      <button type="button" class="btn" onClick={onOpenTagPeople}>
        Tag People
      </button>

      <button type="button" class="btn" onClick={onMarkDuplicate}>
        Mark Duplicate
      </button>

      <button type="button" class="btn btnDanger" onClick={onDeleteSelected}>
        Delete
      </button>

      <button
        type="button"
        class="btn btnIcon"
        onClick={onClear}
        aria-label="Cancel selection"
        title="Cancel (Esc)"
      >
        ✕
      </button>
    </div>
  );
}
