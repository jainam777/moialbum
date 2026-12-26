import { useEffect, useRef, useState } from 'preact/hooks';
import type { AlbumEvent } from '@moialbum/schema';
import { IconClose, IconCopy, IconTrash } from '../../ui/Icons.js';
import { useScrollLock } from '../../ui/useScrollLock.js';

interface EventModalProps {
  event: AlbumEvent | null;
  onSave: (payload: {
    id?: string;
    title: string;
    passcode?: string;
    expiresAt: number | null;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

export function EventModal({
  event,
  onSave,
  onDelete,
  onClose,
}: EventModalProps) {
  useScrollLock(true);
  const cardRef = useRef<HTMLElement>(null);

  const [title, setTitle] = useState(event?.title ?? '');
  const [passcode, setPasscode] = useState('');
  const [expiryDate, setExpiryDate] = useState(
    event?.expiresAt ? new Date(event.expiresAt).toISOString().slice(0, 10) : ''
  );
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const inviteUrl = event
    ? `${window.location.origin}${window.location.pathname}?event=${event.id}`
    : null;

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErr('Event title is required.');
      return;
    }
    if (!event && !passcode.trim()) {
      setErr('Please set a passcode for guests.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const expiresAt = expiryDate
        ? Date.parse(`${expiryDate}T23:59:59`)
        : null;
      await onSave({
        id: event?.id,
        title: trimmed,
        ...(passcode.trim() ? { passcode: passcode.trim() } : {}),
        expiresAt: Number.isNaN(expiresAt as number) ? null : expiresAt,
      });
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save event.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div
      class="modalBackdrop"
      role="dialog"
      aria-modal="true"
      aria-label={event ? 'Manage Event' : 'Create Event'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={cardRef} tabIndex={-1} class="modalCard modalSm">
        <header class="modalHead">
          <h2>{event ? 'Manage Event' : 'New Shared Event'}</h2>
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
          {inviteUrl && (
            <div class="inviteBox">
              <span class="metaText truncate">{inviteUrl}</span>
              <button
                type="button"
                class="miniBtn miniBtnPrimary"
                onClick={handleCopyLink}
                title="Copy guest invite link"
              >
                <IconCopy />
                <span>{copied ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} class="authForm">
            <div class="field">
              <label htmlFor="ev-title">Event Title</label>
              <input
                id="ev-title"
                type="text"
                autoFocus
                placeholder="e.g. Rohan's Birthday"
                value={title}
                onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="field">
              <label htmlFor="ev-pass">
                {event ? 'New Passcode (leave blank to keep)' : 'Guest Passcode'}
              </label>
              <input
                id="ev-pass"
                type="text"
                placeholder="Enter passcode for friends"
                value={passcode}
                onInput={(e) =>
                  setPasscode((e.target as HTMLInputElement).value)
                }
              />
            </div>

            <div class="field">
              <label htmlFor="ev-exp">Expiry Date (optional)</label>
              <input
                id="ev-exp"
                type="date"
                value={expiryDate}
                onInput={(e) =>
                  setExpiryDate((e.target as HTMLInputElement).value)
                }
              />
            </div>

            {err && (
              <p class="errorMsg" role="alert">
                {err}
              </p>
            )}

            <div class="modalActions">
              {event && onDelete && (
                <button
                  type="button"
                  class="btn btnDanger"
                  disabled={busy}
                  onClick={() => onDelete(event.id)}
                  title="Delete event"
                >
                  <IconTrash />
                  <span>Delete</span>
                </button>
              )}
              <button type="button" class="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" class="btn btnPrimary" disabled={busy}>
                {busy ? 'Saving…' : event ? 'Save' : 'Create Event'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
