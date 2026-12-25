import { useState } from 'preact/hooks';
import { requestOtp, verifyOtp, type AuthSession } from '../../adapters/authClient.js';
import { Logo } from '../../ui/Logo.js';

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
      <section class="authCard" aria-labelledby="auth-title">
        <header class="authHeader">
          <div class="authTopRow">
            <Logo size={32} />
            <span class="pillBadge">Private Vault</span>
          </div>

          <div class="stepPills" aria-label="Sign-in steps">
            <span class={`stepPill ${step === 'email' ? 'stepPillActive' : ''}`}>
              1. Email
            </span>
            <span class={`stepPill ${step === 'verify' ? 'stepPillActive' : ''}`}>
              2. OTP & Family Name
            </span>
          </div>

          <h1 id="auth-title" class="authTitle">
            {step === 'email' ? 'Sign in to your memories' : 'Verify your identity'}
          </h1>
          <p class="authSub">
            {step === 'email'
              ? 'Enter your email address to receive a one-time 6-digit access code.'
              : `Enter the code sent to ${email} and your configured Family Member Name.`}
          </p>
        </header>

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} class="authForm">
            <div class="field">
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
            </div>

            {error && (
              <p class="errorMsg" role="alert">
                {error}
              </p>
            )}

            <div class="authActions">
              <button type="submit" class="btn btnPrimary btnFull" disabled={loading}>
                {loading ? 'Sending verification code…' : 'Continue with Email'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerify} class="authForm">
            <div class="field">
              <label htmlFor="auth-otp">6-digit OTP</label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                placeholder="123456"
                value={otp}
                onInput={(e) => setOtp((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="field">
              <label htmlFor="auth-family">Family Member Name</label>
              <input
                id="auth-family"
                type="text"
                required
                placeholder="Enter configured name"
                value={familyName}
                onInput={(e) =>
                  setFamilyName((e.target as HTMLInputElement).value)
                }
              />
            </div>

            {error && (
              <p class="errorMsg" role="alert">
                {error}
              </p>
            )}

            <div class="authActions">
              <button type="submit" class="btn btnPrimary btnFull" disabled={loading}>
                {loading ? 'Verifying…' : 'Unlock MoiAlbum'}
              </button>
              <button
                type="button"
                class="btn btnFull"
                onClick={() => {
                  setStep('email');
                  setError(null);
                }}
              >
                Change email
              </button>
            </div>
          </form>
        )}

        <footer class="authFooter">
          Protected by Email OTP & family verification. Zero media is exposed before sign-in.
        </footer>
      </section>
    </main>
  );
}
