import { useState } from 'preact/hooks';
import type { Collection } from '@moialbum/schema';

interface TagPeopleModalProps {
  itemCount: number;
  peopleCols: Collection[];
  initialSelectedIds: string[];
  onApply: (selectedPersonIds: string[]) => void;
  onCreatePerson: (name: string) => void;
  onClose: () => void;
}

export function TagPeopleModal({
  itemCount,
  peopleCols,
  initialSelectedIds,
  onApply,
  onCreatePerson,
  onClose,
}: TagPeopleModalProps) {
  const [selected, setSelected] = useState<string[]>(initialSelectedIds);
  const [newName, setNewName] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddPerson = (e: Event) => {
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
    onCreatePerson(trimmed);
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
      <section class="modalCard modalSm">
        <header class="modalHead">
          <h2>
            Tag People ({itemCount} item{itemCount === 1 ? '' : 's'})
          </h2>
          <button
            type="button"
            class="btn btnIcon"
            onClick={onClose}
            aria-label="Cancel"
          >
            ✕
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
            <button type="submit" class="btn">
              + Add
            </button>
          </form>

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
                  <label key={p.id} class="tagRow">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(p.id)}
                    />
                    <span>{p.title}</span>
                  </label>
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
              onClick={() => onApply(selected)}
            >
              Save Tags
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
