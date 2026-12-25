import { useState } from 'preact/hooks';
import type { Collection } from '@moialbum/schema';

interface BatchBarProps {
  selectedCount: number;
  collections: Collection[];
  onCopyTo: (targetColId: string) => void;
  onMoveTo: (targetColId: string) => void;
  onMarkDuplicate: () => void;
  onClear: () => void;
}

export function BatchBar({
  selectedCount,
  collections,
  onCopyTo,
  onMoveTo,
  onMarkDuplicate,
  onClear,
}: BatchBarProps) {
  const [targetId, setTargetId] = useState(collections[0]?.id ?? '');

  if (selectedCount === 0) return null;

  const effectiveTarget = targetId || collections[0]?.id || '';

  return (
    <div class="batchBar" role="region" aria-label="Selection actions">
      <strong>{selectedCount} selected</strong>

      {collections.length > 0 && (
        <div class="batchControls">
          <select
            class="selectCtrl"
            aria-label="Target album or person"
            value={effectiveTarget}
            onChange={(e) =>
              setTargetId((e.target as HTMLSelectElement).value)
            }
          >
            {collections.map((c) => (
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

      {selectedCount >= 2 && (
        <button type="button" class="btn" onClick={onMarkDuplicate}>
          Mark Duplicate
        </button>
      )}

      <button type="button" class="btn" onClick={onClear}>
        Clear
      </button>
    </div>
  );
}
