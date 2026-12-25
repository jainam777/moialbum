import { useState } from 'preact/hooks';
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
  onCreateCategory: (label: string) => void;
  onCreateCollection: (type: string, title: string, parentId?: string) => void;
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
  onCreateCategory,
  onCreateCollection,
  onOpenDuplicates,
}: SidebarProps) {
  const [addingCat, setAddingCat] = useState(false);
  const [catName, setCatName] = useState('');
  const [addingColType, setAddingColType] = useState<string | null>(null);
  const [colName, setColName] = useState('');

  const isAll =
    activeType === null &&
    activeCollectionId === null &&
    selectedPersonIds.length === 0;

  const submitCategory = (e: Event) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    onCreateCategory(trimmed);
    setCatName('');
    setAddingCat(false);
  };

  const submitCollection = (e: Event, type: string) => {
    e.preventDefault();
    const trimmed = colName.trim();
    if (!trimmed) return;
    onCreateCollection(type, trimmed);
    setColName('');
    setAddingColType(null);
  };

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
              onClick={() => setAddingCat((v) => !v)}
            >
              + Category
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

          {addingCat && (
            <form onSubmit={submitCategory} class="inlineForm">
              <input
                type="text"
                placeholder="Category name…"
                value={catName}
                onInput={(e) => setCatName((e.target as HTMLInputElement).value)}
                required
              />
              <button type="submit" class="miniBtn miniBtnPrimary">
                Add
              </button>
            </form>
          )}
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
                  <span>{group.label}</span>
                </button>
                <button
                  type="button"
                  class="miniBtn"
                  title={`Add to ${group.label}`}
                  onClick={() =>
                    setAddingColType((t) =>
                      t === group.type ? null : group.type
                    )
                  }
                >
                  +
                </button>
              </div>

              {addingColType === group.type && (
                <form
                  onSubmit={(e) => submitCollection(e, group.type)}
                  class="inlineForm"
                >
                  <input
                    type="text"
                    placeholder={
                      isPeople ? 'Person name…' : 'Album / subcategory…'
                    }
                    value={colName}
                    onInput={(e) =>
                      setColName((e.target as HTMLInputElement).value)
                    }
                    required
                  />
                  <button type="submit" class="miniBtn miniBtnPrimary">
                    Add
                  </button>
                </form>
              )}

              <div class="sideList">
                {group.collections.map((col) => {
                  const active = isPeople
                    ? selectedPersonIds.includes(col.id)
                    : activeCollectionId === col.id;

                  return (
                    <div key={col.id}>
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
