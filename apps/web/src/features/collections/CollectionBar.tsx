import type { MediaKind } from '@moialbum/schema';
import type { CollectionGroup } from '../../core/collections.js';

interface CollectionBarProps {
  groups: CollectionGroup[];
  activeType: string | null;
  activeCollectionId: string | null;
  kindFilter: MediaKind | 'all';
  onSelectType: (type: string | null) => void;
  onSelectCollection: (id: string | null) => void;
  onSelectKind: (kind: MediaKind | 'all') => void;
}

export function CollectionBar({
  groups,
  activeType,
  activeCollectionId,
  kindFilter,
  onSelectType,
  onSelectCollection,
  onSelectKind,
}: CollectionBarProps) {
  const activeGroup = groups.find((g) => g.type === activeType) ?? null;

  return (
    <section class="collectionNav" aria-label="Collections">
      <div class="tabRow">
        <div class="tabs">
          <button
            type="button"
            class={`tab ${activeType === null ? 'tabActive' : ''}`}
            onClick={() => {
              onSelectType(null);
              onSelectCollection(null);
            }}
          >
            All
          </button>
          {groups.map((g) => (
            <button
              key={g.type}
              type="button"
              class={`tab ${activeType === g.type ? 'tabActive' : ''}`}
              onClick={() => {
                onSelectType(g.type);
                onSelectCollection(null);
              }}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div class="tabs" role="group" aria-label="Media type">
          {(['all', 'photo', 'video'] as const).map((k) => (
            <button
              key={k}
              type="button"
              class={`tab ${kindFilter === k ? 'tabActive' : ''}`}
              onClick={() => onSelectKind(k)}
            >
              {k === 'all' ? 'All' : k === 'photo' ? 'Photos' : 'Videos'}
            </button>
          ))}
        </div>
      </div>

      {activeGroup && activeGroup.collections.length > 0 && (
        <div class="collectionStrip">
          <button
            type="button"
            class={`colChip ${activeCollectionId === null ? 'colChipActive' : ''}`}
            onClick={() => onSelectCollection(null)}
          >
            All {activeGroup.label}
          </button>
          {activeGroup.collections.map((col) => (
            <button
              key={col.id}
              type="button"
              class={`colChip ${activeCollectionId === col.id ? 'colChipActive' : ''}`}
              onClick={() =>
                onSelectCollection(
                  activeCollectionId === col.id ? null : col.id
                )
              }
            >
              <img
                src={`/media/thumb/${col.coverId}.webp`}
                width={28}
                height={28}
                decoding="async"
                alt=""
              />
              <span>{col.title}</span>
              <span class="count">{col.count}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
