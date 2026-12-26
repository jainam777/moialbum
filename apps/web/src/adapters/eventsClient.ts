import type { AlbumEvent, EventItemMeta } from '@moialbum/schema';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export async function listEvents(): Promise<AlbumEvent[]> {
  const res = await fetch('api/events?action=list', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await parseJson<{ events: AlbumEvent[] }>(res);
  return data.events;
}

export async function fetchEventView(id: string): Promise<AlbumEvent> {
  const res = await fetch(`api/events?action=view&id=${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await parseJson<{ event: AlbumEvent }>(res);
  return data.event;
}

export async function saveEvent(payload: {
  id?: string;
  title: string;
  passcode?: string;
  expiresAt?: number | null;
  items?: EventItemMeta[];
}): Promise<AlbumEvent> {
  const res = await fetch('api/events?action=save', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ ok: boolean; event: AlbumEvent }>(res);
  return data.event;
}

export async function deleteEvent(id: string): Promise<void> {
  const res = await fetch('api/events?action=delete', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  await parseJson<{ ok: boolean }>(res);
}
