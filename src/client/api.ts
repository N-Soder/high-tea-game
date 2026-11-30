import type { RoomCredentials } from '../protocol/messages';

async function post<T>(path: string, body: object): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({ error: 'bad_request' }))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? 'request_failed');
  return json;
}

export const createRoom = (name: string) => post<RoomCredentials>('/api/rooms', { name });
export const joinRoom = (code: string, name: string) =>
  post<RoomCredentials>(`/api/rooms/${encodeURIComponent(code.toUpperCase())}/join`, { name });

// Does the room still exist? Only an explicit 404 counts as "no": network hiccups, 5xx and
// rate limiting must never destroy credentials (or stop reconnecting).
export async function roomExists(code: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(code.toUpperCase())}`);
    return res.status !== 404;
  } catch {
    return true;
  }
}

const CREDS_KEY = 'hightea:room';
const NAME_KEY = 'hightea:name';
export type StoredCreds = RoomCredentials & { name: string };

// Storage can be unavailable (blocked site data). The game still works; only rejoin is lost.
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* storage unavailable */ }
}

export function saveCreds(c: StoredCreds): void { write(CREDS_KEY, JSON.stringify(c)); }
export function loadCreds(): StoredCreds | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(CREDS_KEY) ?? 'null') as StoredCreds | null;
    if (
      !parsed || typeof parsed.code !== 'string' || typeof parsed.token !== 'string' ||
      (parsed.seat !== 'A' && parsed.seat !== 'B') || typeof parsed.name !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
// Storage is shared between tabs: only clear the seat we mean to, never a newer room's.
export function clearCreds(token: string): void {
  if (loadCreds()?.token === token) write(CREDS_KEY, null);
}
export function saveName(name: string): void { write(NAME_KEY, name); }
export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}
