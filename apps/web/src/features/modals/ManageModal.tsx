import { useEffect, useRef, useState } from 'preact/hooks';
import { IconClose, IconTrash } from '../../ui/Icons.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

export type ManageModalState =
  | { kind: 'create-category' }
  | { kind: 'edit-category'; type: string; label: string }
  | { kind: 'create-collection'; type: string; categoryLabel: string }
  | { kind: 'edit-collection'; id: string; title: string; type: string }
  | { kind: 'confirm-delete-items'; itemIds: string[] };

interface ManageModalProps {
  state: ManageModalState;
  error: string | null;
  onSubmitName: (value: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function ManageModal({
  state,
  error,
  onSubmitName,
  onDelete,
  onClose,
}: ManageModalProps) {
  useScrollLock(true);
  const cardRef = useRef<HTMLElement>(null);

  const initialVal =
    state.kind === 'edit-category'
      ? state.label
      : state.kind === 'edit-collection'
        ? state.title
        : '';

  const [value, setValue] = useState(initialVal);
  const [localErr, setLocalErr] = useState<string | null>(null);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const isDeleteConfirm = state.kind === 'confirm-delete-items';
  const isEdit =
    state.kind === 'edit-category' || state.kind === 'edit-collection';

  const heading =
    state.kind === 'create-category'
      ? 'New Category'
      : state.kind === 'edit-category'
        ? 'Manage Category'
        : state.kind === 'create-collection'
          ? state.type === 'character'
            ? 'New Person Tag'
            : `New Album in ${state.categoryLabel}`
          : state.kind === 'edit-collection'
            ? state.type === 'character'
              ? 'Manage Person Tag'
              : 'Manage Album'
            : `Delete ${state.itemIds.length} item${state.itemIds.length === 1 ? '' : 's'}?`;

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setLocalErr('Name cannot be empty.');
      return;
    }
    setLocalErr(null);
    onSubmitName(trimmed);
  };

  return (
    <div
      class="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={cardRef} tabIndex={-1} class="modalCard modalSm">
        <header class="modalHead">
          <h2>{heading}</h2>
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
          {isDeleteConfirm ? (
            <>
              <p class="metaText">
                This will permanently remove the selected photo(s)/video(s) from
                MoiAlbum and delete their files from the server.
              </p>
              {(error || localErr) && (
                <p class="errorMsg" role="alert">
                  {error ?? localErr}
                </p>
              )}
              <div class="modalActions">
                <button type="button" class="btn" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  class="btn btnDanger"
                  onClick={onDelete}
                  title="Permanently delete selected items"
                >
                  <IconTrash />
                  <span>Delete permanently</span>
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} class="authForm">
              <div class="field">
                <label htmlFor="manage-name">Name</label>
                <input
                  id="manage-name"
                  type="text"
                  autoFocus
                  placeholder="Enter name…"
                  value={value}
                  onInput={(e) =>
                    setValue((e.target as HTMLInputElement).value)
                  }
                />
              </div>

              {(error || localErr) && (
                <p class="errorMsg" role="alert">
                  {error ?? localErr}
                </p>
              )}

              <div class="modalActions">
                {isEdit && (
                  <button
                    type="button"
                    class="btn btnDanger"
                    onClick={onDelete}
                    title="Delete and clean up metadata"
                  >
                    <IconTrash />
                    <span>Delete</span>
                  </button>
                )}
                <button type="button" class="btn" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" class="btn btnPrimary">
                  {isEdit ? 'Save' : 'Create'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
