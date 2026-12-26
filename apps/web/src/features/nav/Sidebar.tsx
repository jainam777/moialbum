import type { AlbumEvent } from '@moialbum/schema';
import type { CollectionGroup, CollectionWithCount } from '../../core/collections.js';
import { IconClose, IconEdit, IconPlus } from '../../ui/Icons.js';
import { Logo } from '../../ui/Logo.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  totalCount: number;
  groups: CollectionGroup[];
  activeType: string | null;
  activeCollectionId: string | null;
  activeEventId: string | null;
  events: AlbumEvent[];
  peopleInActiveAlbum: CollectionWithCount[];
  selectedPersonIds: string[];
  duplicateCount: number;
  onSelectAll: () => void;
  onSelectType: (type: string) => void;
  onSelectCollection: (type: string, id: string) => void;
  onSelectEvent: (eventId: string) => void;
  onSelectPerson: (personId: string) => void;
  onSelectAlbumPerson: (personId: string) => void;
  onOpenCreateEvent: () => void;
  onOpenEditEvent: (ev: AlbumEvent) => void;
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
  activeEventId,
  events,
  peopleInActiveAlbum,
  selectedPersonIds,
  duplicateCount,
  onSelectAll,
  onSelectType,
  onSelectCollection,
  onSelectEvent,
  onSelectPerson,
  onSelectAlbumPerson,
  onOpenCreateEvent,
  onOpenEditEvent,
  onOpenCreateCategory,
  onOpenEditCategory,
  onOpenCreateCollection,
  onOpenEditCollection,
  onOpenDuplicates,
}: SidebarProps) {
  const isAll =
    activeType === null &&
    activeCollectionId === null &&
    activeEventId === null &&
    selectedPersonIds.length === 0;

  useScrollLock(open);

  return (
    <>
      {open && <div class="sidebarBackdrop" onClick={onClose} />}
      <aside
        class={`sidebar ${open ? 'sidebarOpen' : ''}`}
        aria-label="Albums and categories"
      >
        <div class="sidebarHeader">
          <Logo size={24} />
          <button
            type="button"
            class="btn btnIcon"
            onClick={onClose}
            aria-label="Close menu"
            title="Close menu (Esc)"
          >
            <IconClose />
          </button>
        </div>
        <div class="sidebarSection">
          <button
            type="button"
            class={`sideItem ${isAll ? 'sideItemActive' : ''}`}
            onClick={() => {
              onSelectAll();
              onClose();
            }}
            title="Show all photos and videos"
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
            title="Review and clean up duplicate photos"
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
              onClick={() => {
                onClose();
                onOpenCreateCategory();
              }}
              title="Create a new category"
            >
              <IconPlus />
              <span>New Category</span>
            </button>
          </div>
        </div>

        <div class="sidebarSection">
          <div class="sideHeadingRow">
            <span class="sideHeading">Shared Events</span>
            <button
              type="button"
              class="miniIconBtn"
              title="Create a new shared Event for friends"
              aria-label="New Event"
              onClick={() => {
                onClose();
                onOpenCreateEvent();
              }}
            >
              <IconPlus />
            </button>
          </div>
          {events.length === 0 ? (
            <p class="metaText" style={{ padding: '0 10px', margin: 0 }}>
              No events yet
            </p>
          ) : (
            <div class="sideList">
              {events.map((ev) => (
                <div class="sideItemRow" key={ev.id}>
                  <button
                    type="button"
                    class={`sideItem ${activeEventId === ev.id ? 'sideItemActive' : ''}`}
                    title={`Preview event "${ev.title}"`}
                    onClick={() => {
                      onSelectEvent(ev.id);
                      onClose();
                    }}
                  >
                    <span class="truncate">{ev.title}</span>
                    <span class="sideCount">{ev.items.length}</span>
                  </button>
                  <button
                    type="button"
                    class="miniIconBtn sideRowEdit"
                    title={`Manage / Copy link for "${ev.title}"`}
                    aria-label={`Manage ${ev.title}`}
                    onClick={() => {
                      onClose();
                      onOpenEditEvent(ev);
                    }}
                  >
                    <IconEdit />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {groups.map((group) => {
          const groupActive =
            activeType === group.type &&
            activeCollectionId === null &&
            selectedPersonIds.length === 0;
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
                  title={`View all in ${group.label}`}
                >
                  <span class="truncate">{group.label}</span>
                </button>
                <div class="sideIconGroup">
                  <button
                    type="button"
                    class="miniIconBtn"
                    title={`Rename or delete ${group.label}`}
                    aria-label={`Edit ${group.label}`}
                    onClick={() => {
                      onClose();
                      onOpenEditCategory(group.type, group.label);
                    }}
                  >
                    <IconEdit />
                  </button>
                  <button
                    type="button"
                    class="miniIconBtn"
                    title={
                      isPeople
                        ? 'Add a new person tag'
                        : `Create album in ${group.label}`
                    }
                    aria-label={`Add to ${group.label}`}
                    onClick={() => {
                      onClose();
                      onOpenCreateCollection(group.type, group.label);
                    }}
                  >
                    <IconPlus />
                  </button>
                </div>
              </div>

              <div class="sideList">
                {group.collections.map((col) => {
                  const active = isPeople
                    ? activeCollectionId === null &&
                      selectedPersonIds.includes(col.id)
                    : activeCollectionId === col.id &&
                      selectedPersonIds.length === 0;

                  return (
                    <div key={col.id}>
                      <div class="sideItemRow">
                        <button
                          type="button"
                          class={`sideItem ${active ? 'sideItemActive' : ''}`}
                          title={
                            isPeople
                              ? `Show photos tagged with ${col.title}`
                              : `Open ${col.title}`
                          }
                          onClick={() => {
                            if (isPeople) {
                              onSelectPerson(col.id);
                            } else {
                              onSelectCollection(group.type, col.id);
                            }
                            onClose();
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
                            title={`Rename or delete "${col.title}"`}
                            aria-label={`Edit ${col.title}`}
                            onClick={() => {
                              onClose();
                              onOpenEditCollection(col.id, col.title, col.type);
                            }}
                          >
                            <IconEdit />
                          </button>
                        )}
                      </div>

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
                                  title={`Filter ${col.title} by ${person.title}`}
                                  onClick={() => {
                                    onSelectAlbumPerson(person.id);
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
