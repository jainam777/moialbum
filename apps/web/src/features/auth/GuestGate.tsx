import { useState } from 'preact/hooks';
import { guestLogin, type AuthSession } from '../../adapters/authClient.js';
import { Logo } from '../../ui/Logo.js';

interface GuestGateProps {
  eventId: string;
  onAuthenticated: (session: AuthSession) => void;
}

export function GuestGate({ eventId, onAuthenticated }: GuestGateProps) {
  const [guestName, setGuestName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await guestLogin(
        eventId,
        guestName.trim(),
        passcode.trim()
      );
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join event.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main class="authWrap">
      <section class="authCard" aria-labelledby="guest-title">
        <header class="authHeader">
          <div class="authTopRow">
            <Logo size={32} />
            <span class="pillBadge">Event Guest Access</span>
          </div>
          <h1 id="guest-title" class="authTitle">
            View Shared Event
          </h1>
          <p class="authSub">
            Enter your name and the event passcode shared with you to view the
            photos. Downloads are disabled for this event.
          </p>
        </header>

        <form onSubmit={handleSubmit} class="authForm">
          <div class="field">
            <label htmlFor="guest-name">Your Name</label>
            <input
              id="guest-name"
              type="text"
              required
              placeholder="e.g. Rahul"
              value={guestName}
              onInput={(e) =>
                setGuestName((e.target as HTMLInputElement).value)
              }
            />
          </div>

          <div class="field">
            <label htmlFor="guest-pass">Event Passcode</label>
            <input
              id="guest-pass"
              type="password"
              required
              placeholder="Enter passcode"
              value={passcode}
              onInput={(e) => setPasscode((e.target as HTMLInputElement).value)}
            />
          </div>

          {error && (
            <p class="errorMsg" role="alert">
              {error}
            </p>
          )}

          <div class="authActions">
            <button
              type="submit"
              class="btn btnPrimary btnFull"
              disabled={loading}
            >
              {loading ? 'Unlocking Event…' : 'View Event Photos'}
            </button>
          </div>
        </form>

        <footer class="authFooter">
          View-only access. Only photos in this event are visible.
        </footer>
      </section>
    </main>
  );
}
