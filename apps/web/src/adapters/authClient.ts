export interface AuthSession {
  authenticated: boolean;
  role?: 'family' | 'guest';
  eventId?: string | null;
  email?: string;
  familyName?: string;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export async function getSession(): Promise<AuthSession> {
  const res = await fetch('api/auth/session', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  return parseJson<AuthSession>(res);
}

export async function requestOtp(email: string): Promise<void> {
  const res = await fetch('api/auth/request-otp', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function verifyOtp(
  email: string,
  otp: string,
  familyName: string
): Promise<AuthSession> {
  const res = await fetch('api/auth/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp, familyName }),
  });
  return parseJson<AuthSession>(res);
}

export async function guestLogin(
  eventId: string,
  guestName: string,
  passcode: string
): Promise<AuthSession> {
  const res = await fetch('api/auth/guest-login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, guestName, passcode }),
  });
  return parseJson<AuthSession>(res);
}

export async function logout(): Promise<void> {
  await fetch('api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}
