import { useState } from 'preact/hooks';
import { requestOtp, verifyOtp, type AuthSession } from '../../adapters/authClient.js';

interface AuthGateProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [step, setStep] = useState<'email' | 'verify'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await requestOtp(email.trim());
      setStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await verifyOtp(
        email.trim(),
        otp.trim(),
        familyName.trim()
      );
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main class="authWrap">
      <section class="authCard">
        <h2>MoiAlbum</h2>
        <p class="authSub">
          {step === 'email'
            ? 'Private family photo & video album. Enter your email to receive a one-time code.'
            : `Enter the 6-digit code sent to ${email} and your configured Family Member Name.`}
        </p>

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} class="field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
            />
            {error && <p class="errorMsg">{error}</p>}
            <button type="submit" class="btn btnPrimary" disabled={loading}>
              {loading ? 'Sending code…' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} class="field">
            <label htmlFor="auth-otp">6-digit OTP</label>
            <input
              id="auth-otp"
              type="text"
              inputMode="numeric"
              required
              placeholder="123456"
              value={otp}
              onInput={(e) => setOtp((e.target as HTMLInputElement).value)}
            />

            <label htmlFor="auth-family">Family Member Name</label>
            <input
              id="auth-family"
              type="text"
              required
              placeholder="Configured name"
              value={familyName}
              onInput={(e) =>
                setFamilyName((e.target as HTMLInputElement).value)
              }
            />

            {error && <p class="errorMsg">{error}</p>}

            <button type="submit" class="btn btnPrimary" disabled={loading}>
              {loading ? 'Verifying…' : 'Unlock MoiAlbum'}
            </button>
            <button
              type="button"
              class="btn"
              onClick={() => {
                setStep('email');
                setError(null);
              }}
            >
              Change email
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
