import type { CollectionGroup, CollectionWithCount } from '../../core/collections.js';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  totalCount: number;
  groups: CollectionGroup[];
  activeType: string | null;
  activeCollectionId: string | null;
  peopleInActiveAlbum: CollectionWithCount[];
  selectedPersonIds: string[];
  personMatch: 'any' | 'all';
  duplicateCount: number;
  onSelectAll: () => void;
  onSelectType: (type: string) => void;
  onSelectCollection: (type: string, id: string) => void;
  onTogglePerson: (personId: string) => void;
  onTogglePersonMatch: () => void;
  onOpenCreateCategory: () => void;
  onOpenEditCategory: (type: string, label: string) => void;
  onOpenCreateCollection: (type: string, categoryLabel: string) => void;
  onOpenEditCollection: (id: string, title: string, type: string) => void;
  onOpenDuplicates: () => void;
}

export function Sidebar({
  open,
  onClose,
  totalCount,
  groups,
  activeType,
  activeCollectionId,
  peopleInActiveAlbum,
  selectedPersonIds,
  personMatch,
  duplicateCount,
  onSelectAll,
  onSelectType,
  onSelectCollection,
  onTogglePerson,
  onTogglePersonMatch,
  onOpenCreateCategory,
  onOpenEditCategory,
  onOpenCreateCollection,
  onOpenEditCollection,
  onOpenDuplicates,
}: SidebarProps) {
  const isAll =
    activeType === null &&
    activeCollectionId === null &&
    selectedPersonIds.length === 0;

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

          <button
            type="button"
            class="sideItem"
            onClick={() => {
              onOpenDuplicates();
              onClose();
            }}
          >
            <span>Duplicates</span>
            {duplicateCount > 0 && (
              <span class="pillBadge">{duplicateCount}</span>
            )}
          </button>

          <div class="sideToolbar">
            <button
              type="button"
              class="miniBtn"
              onClick={onOpenCreateCategory}
            >
              + New Category
            </button>
            {selectedPersonIds.length > 1 && (
              <button
                type="button"
                class="miniBtn"
                onClick={onTogglePersonMatch}
                title="Match any or all selected people"
              >
                Match: {personMatch.toUpperCase()}
              </button>
            )}
          </div>
        </div>

        {groups.map((group) => {
          const groupActive =
            activeType === group.type && activeCollectionId === null;
          const isPeople = group.type === 'character';

          return (
            <div class="sidebarSection" key={group.type}>
              <div class="sideHeadingRow">
                <button
                  type="button"
                  class={`sideHeading ${groupActive ? 'sideHeadingActive' : ''}`}
                  onClick={() => {
                    onSelectType(group.type);
                    onClose();
                  }}
                >
                  <span class="truncate">{group.label}</span>
                </button>
                <div class="sideIconGroup">
                  <button
                    type="button"
                    class="miniIconBtn"
                    title={`Edit ${group.label}`}
                    aria-label={`Edit ${group.label}`}
                    onClick={() => onOpenEditCategory(group.type, group.label)}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    class="miniIconBtn"
                    title={`Add to ${group.label}`}
                    aria-label={`Add to ${group.label}`}
                    onClick={() =>
                      onOpenCreateCollection(group.type, group.label)
                    }
                  >
                    +
                  </button>
                </div>
              </div>

              <div class="sideList">
                {group.collections.map((col) => {
                  const active = isPeople
                    ? selectedPersonIds.includes(col.id)
                    : activeCollectionId === col.id;

                  return (
                    <div key={col.id}>
                      <div class="sideItemRow">
                        <button
                          type="button"
                          class={`sideItem ${active ? 'sideItemActive' : ''}`}
                          onClick={() => {
                            if (isPeople) {
                              onTogglePerson(col.id);
                            } else {
                              onSelectCollection(group.type, col.id);
                              onClose();
                            }
                          }}
                        >
                          <span class="sideLabel">
                            {col.coverId ? (
                              <img
                                src={`media/thumb/${col.coverId}.webp`}
                                width={22}
                                height={22}
                                decoding="async"
                                alt=""
                              />
                            ) : (
                              <span class="avatarMini">
                                {col.title.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span class="truncate">{col.title}</span>
                          </span>
                          <span class="sideCount">{col.count}</span>
                        </button>
                        {col.id !== 'independent' && (
                          <button
                            type="button"
                            class="miniIconBtn sideRowEdit"
                            title={`Edit ${col.title}`}
                            aria-label={`Edit ${col.title}`}
                            onClick={() =>
                              onOpenEditCollection(col.id, col.title, col.type)
                            }
                          >
                            ✎
                          </button>
                        )}
                      </div>

                      {/* Sub-menu: Album by Person inside active Vacation/Album */}
                      {!isPeople &&
                        activeCollectionId === col.id &&
                        peopleInActiveAlbum.length > 0 && (
                          <div class="subMenu" aria-label="By Person">
                            <span class="subMenuLabel">By Person</span>
                            {peopleInActiveAlbum.map((person) => {
                              const pActive = selectedPersonIds.includes(
                                person.id
                              );
                              return (
                                <button
                                  key={person.id}
                                  type="button"
                                  class={`sideItem sideSubItem ${pActive ? 'sideItemActive' : ''}`}
                                  onClick={() => {
                                    onTogglePerson(person.id);
                                    onClose();
                                  }}
                                >
                                  <span class="truncate">{person.title}</span>
                                  <span class="sideCount">{person.count}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                    </div>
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
