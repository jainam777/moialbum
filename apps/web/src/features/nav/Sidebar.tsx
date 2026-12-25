import type { CollectionGroup } from '../../core/collections.js';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  totalCount: number;
  groups: CollectionGroup[];
  activeType: string | null;
  activeCollectionId: string | null;
  onSelectAll: () => void;
  onSelectType: (type: string) => void;
  onSelectCollection: (type: string, id: string) => void;
}

export function Sidebar({
  open,
  onClose,
  totalCount,
  groups,
  activeType,
  activeCollectionId,
  onSelectAll,
  onSelectType,
  onSelectCollection,
}: SidebarProps) {
  const isAll = activeType === null && activeCollectionId === null;

  return (
    <>
      {open && <div class="sidebarBackdrop" onClick={onClose} />}
      <aside
        class={`sidebar ${open ? 'sidebarOpen' : ''}`}
        aria-label="Albums and categories"
      >
        <div class="sidebarSection">
          <button
            type="button"
            class={`sideItem ${isAll ? 'sideItemActive' : ''}`}
            onClick={() => {
              onSelectAll();
              onClose();
            }}
          >
            <span>All Memories</span>
            <span class="sideCount">{totalCount}</span>
          </button>
        </div>

        {groups.map((group) => {
          const groupActive =
            activeType === group.type && activeCollectionId === null;
          return (
            <div class="sidebarSection" key={group.type}>
              <button
                type="button"
                class={`sideHeading ${groupActive ? 'sideHeadingActive' : ''}`}
                onClick={() => {
                  onSelectType(group.type);
                  onClose();
                }}
              >
                <span>{group.label}</span>
                <span class="sideCount">{group.collections.length}</span>
              </button>

              <div class="sideList">
                {group.collections.map((col) => {
                  const active = activeCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      class={`sideItem ${active ? 'sideItemActive' : ''}`}
                      onClick={() => {
                        onSelectCollection(group.type, col.id);
                        onClose();
                      }}
                    >
                      <span class="sideLabel">
                        <img
                          src={`media/thumb/${col.coverId}.webp`}
                          width={22}
                          height={22}
                          decoding="async"
                          alt=""
                        />
                        <span class="truncate">{col.title}</span>
                      </span>
                      <span class="sideCount">{col.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </aside>
    </>
  );
}
