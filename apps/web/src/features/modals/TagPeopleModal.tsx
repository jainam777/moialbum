import { useEffect, useRef, useState } from 'preact/hooks';
import type { Collection } from '@moialbum/schema';
import { IconClose, IconEdit, IconPlus, IconTrash } from '../../ui/Icons.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

interface TagPeopleModalProps {
  itemCount: number;
  peopleCols: Collection[];
  initialSelectedIds: string[];
  onApply: (selectedPersonIds: string[], mode: 'add' | 'replace') => void;
  onCreatePerson: (name: string) => Promise<string | null>;
  onRenamePerson: (id: string, title: string) => void;
  onDeletePerson: (id: string, title: string) => void;
  onClose: () => void;
}

export function TagPeopleModal({
  itemCount,
  peopleCols,
  initialSelectedIds,
  onApply,
  onCreatePerson,
  onRenamePerson,
  onDeletePerson,
  onClose,
}: TagPeopleModalProps) {
  useScrollLock(true);
  const cardRef = useRef<HTMLElement>(null);

  const [selected, setSelected] = useState<string[]>(initialSelectedIds);
  const [mode, setMode] = useState<'add' | 'replace'>(
    itemCount > 1 ? 'add' : 'replace'
  );
  const [newName, setNewName] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddPerson = async (e: Event) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setErr('Enter a person name.');
      return;
    }
    if (peopleCols.some((p) => p.title.toLowerCase() === trimmed.toLowerCase())) {
      setErr(`"${trimmed}" already exists.`);
      return;
    }
    setErr(null);
    const createdId = await onCreatePerson(trimmed);
    if (createdId) {
      setSelected((prev) =>
        prev.includes(createdId) ? prev : [...prev, createdId]
      );
    }
    setNewName('');
  };

  return (
    <div
      class="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Tag people"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={cardRef} tabIndex={-1} class="modalCard modalSm">
        <header class="modalHead">
          <h2>
            Tag People ({itemCount} item{itemCount === 1 ? '' : 's'})
          </h2>
          <button
            type="button"
            class="btn btnIcon"
            onClick={onClose}
            aria-label="Cancel"
            title="Cancel (Esc)"
          >
            <IconClose />
          </button>
        </header>

        <div class="modalBody">
          <form onSubmit={handleAddPerson} class="inlineForm">
            <input
              type="text"
              placeholder="New person name…"
              value={newName}
              onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
            />
            <button
              type="submit"
              class="btn"
              title="Create new person tag"
            >
              <IconPlus />
              <span>Add</span>
            </button>
          </form>

          {itemCount > 1 && (
            <div class="segGroup" role="group" aria-label="Bulk tag mode">
              <button
                type="button"
                class={`segBtn ${mode === 'add' ? 'segBtnActive' : ''}`}
                onClick={() => setMode('add')}
                title="Keep existing people on each photo and add selected"
              >
                Add to existing
              </button>
              <button
                type="button"
                class={`segBtn ${mode === 'replace' ? 'segBtnActive' : ''}`}
                onClick={() => setMode('replace')}
                title="Replace all person tags on selected photos"
              >
                Replace tags
              </button>
            </div>
          )}

          {err && (
            <p class="errorMsg" role="alert">
              {err}
            </p>
          )}

          {peopleCols.length === 0 ? (
            <p class="metaText">No people created yet. Add one above.</p>
          ) : (
            <div class="tagList">
              {peopleCols.map((p) => {
                const checked = selected.includes(p.id);
                return (
                  <div key={p.id} class="tagRowWrap">
                    <label class="tagRow">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(p.id)}
                      />
                      <span class="truncate">{p.title}</span>
                    </label>
                    <div class="sideIconGroup">
                      <button
                        type="button"
                        class="miniIconBtn"
                        title={`Rename "${p.title}"`}
                        aria-label={`Rename ${p.title}`}
                        onClick={() => onRenamePerson(p.id, p.title)}
                      >
                        <IconEdit />
                      </button>
                      <button
                        type="button"
                        class="miniIconBtn"
                        title={`Delete "${p.title}" tag`}
                        aria-label={`Delete ${p.title}`}
                        onClick={() => onDeletePerson(p.id, p.title)}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div class="modalActions">
            <button type="button" class="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              class="btn btnPrimary"
              onClick={() => onApply(selected, mode)}
            >
              Save Tags
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
