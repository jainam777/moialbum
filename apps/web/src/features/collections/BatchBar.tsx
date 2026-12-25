import { useState } from 'preact/hooks';
import type { Collection } from '@moialbum/schema';
import { IconClose, IconCopy, IconTag, IconTrash } from '../../ui/Icons.js';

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
      <div class="batchHead">
        <strong>{selectedCount} selected</strong>
        <button
          type="button"
          class="btn btnIcon"
          onClick={onClear}
          aria-label="Cancel selection"
          title="Cancel selection (Esc)"
        >
          <IconClose />
        </button>
      </div>

      {nonPeople.length > 0 && (
        <div class="batchControls">
          <select
            class="selectCtrl batchSelect"
            aria-label="Target album"
            title="Choose target album"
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
            title="Copy selected items into target album"
          >
            <IconCopy />
            <span>Copy</span>
          </button>
          <button
            type="button"
            class="btn"
            onClick={() => effectiveTarget && onMoveTo(effectiveTarget)}
            title="Move selected items to target album"
          >
            Move
          </button>
        </div>
      )}

      <div class="batchActions">
        <button
          type="button"
          class="btn btnPrimary"
          onClick={onOpenTagPeople}
          title="Bulk tag people on selected items"
        >
          <IconTag />
          <span>Tag People</span>
        </button>

        <button
          type="button"
          class="btn"
          onClick={onMarkDuplicate}
          title="Group selected items for duplicate review"
        >
          Duplicate
        </button>

        <button
          type="button"
          class="btn btnDanger"
          onClick={onDeleteSelected}
          title="Bulk delete selected items permanently"
        >
          <IconTrash />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
}
