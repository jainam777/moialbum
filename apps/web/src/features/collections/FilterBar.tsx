import type { MediaKind } from '@moialbum/schema';
import type { GridDensity, SortOrder } from '../../core/collections.js';

interface FilterBarProps {
  title: string;
  count: number;
  kindFilter: MediaKind | 'all';
  sortOrder: SortOrder;
  density: GridDensity;
  selectMode: boolean;
  allSelected: boolean;
  onToggleSelectMode: () => void;
  onToggleSelectAll: () => void;
  onSelectKind: (k: MediaKind | 'all') => void;
  onSelectSort: (s: SortOrder) => void;
  onSelectDensity: (d: GridDensity) => void;
}

export function FilterBar({
  title,
  count,
  kindFilter,
  sortOrder,
  density,
  selectMode,
  allSelected,
  onToggleSelectMode,
  onToggleSelectAll,
  onSelectKind,
  onSelectSort,
  onSelectDensity,
}: FilterBarProps) {
  return (
    <section class="filterBar" aria-label="View filters">
      <div class="filterTitle">
        <h2>{title}</h2>
        <span class="pillCount">{count}</span>
      </div>

      <div class="filterControls">
        {selectMode && count > 0 && (
          <button
            type="button"
            class="btn"
            onClick={onToggleSelectAll}
            title={
              allSelected
                ? 'Deselect all visible items'
                : 'Select all visible items for bulk tagging or delete'
            }
          >
            {allSelected ? 'Deselect All' : 'Select All'}
          </button>
        )}

        <button
          type="button"
          class={`btn ${selectMode ? 'btnPrimary' : ''}`}
          onClick={onToggleSelectMode}
          title={
            selectMode
              ? 'Exit selection mode (Esc)'
              : 'Select multiple items for bulk tag, copy, move, or delete'
          }
        >
          {selectMode ? 'Done' : 'Select'}
        </button>

        <div class="segGroup" role="group" aria-label="Media type">
          {(['all', 'photo', 'video'] as const).map((k) => (
            <button
              key={k}
              type="button"
              class={`segBtn ${kindFilter === k ? 'segBtnActive' : ''}`}
              onClick={() => onSelectKind(k)}
              title={`Show ${k === 'all' ? 'all media' : k + 's'}`}
            >
              {k === 'all' ? 'All' : k === 'photo' ? 'Photos' : 'Videos'}
            </button>
          ))}
        </div>

        <select
          class="selectCtrl"
          aria-label="Sort order"
          title="Sort order"
          value={sortOrder}
          onChange={(e) =>
            onSelectSort((e.target as HTMLSelectElement).value as SortOrder)
          }
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
        </select>

        <select
          class="selectCtrl"
          aria-label="Grid density"
          title="Grid thumbnail density"
          value={density}
          onChange={(e) =>
            onSelectDensity(
              (e.target as HTMLSelectElement).value as GridDensity
            )
          }
        >
          <option value="compact">Compact</option>
          <option value="comfortable">Comfortable</option>
          <option value="large">Large</option>
        </select>
      </div>
    </section>
  );
}
