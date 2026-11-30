import { useEffect, useState } from 'react';
import { clearCreds, createRoom, joinRoom, loadCreds, loadName, roomExists, saveCreds, saveName, type StoredCreds } from '../api';
import { SiteHeader } from '../components/SiteHeader';

export function Home({ onEnter }: { onEnter: (c: StoredCreds) => void }) {
  // Reset scroll on arrival -- see the matching note in Summary.tsx (Leave returns here
  // without a full page navigation, so a scrolled position can otherwise carry over).
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [name, setName] = useState(loadName());
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stored, setStored] = useState<StoredCreds | null>(() => loadCreds());

  // The stored room may have expired since we were last here — probe once and
  // retire the rejoin chip (and the dead credentials) if the room is gone.
  useEffect(() => {
    if (!stored) return;
    let cancelled = false;
    roomExists(stored.code).then((alive) => {
      if (!alive && !cancelled) {
        clearCreds(stored.token);
        setStored(null);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const go = async (fn: () => Promise<StoredCreds>) => {
    setBusy(true);
    setError(null);
    try {
      const creds = await fn();
      saveCreds(creds);
      saveName(name.trim());
      onEnter(creds);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'something went wrong');
      setBusy(false);
    }
  };

  return (
    <>
      <SiteHeader />
      <main className="screen home">
        <p className="ornament-row">♠ ♥ ♣ ♦</p>
        <h1 className="center gold-text">High Tea</h1>
        <p className="tagline center">Two players, seven rounds &amp; everyone's a winner.</p>
        <div className="card-face">
          {stored && (
            <button className="chip" onClick={() => onEnter(stored)}>
              Rejoin room {stored.code}
            </button>
          )}
          <label>
            Your name
            <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="primary" disabled={busy || !name.trim()} onClick={() => go(async () => ({ ...(await createRoom(name.trim())), name: name.trim() }))}>
            Create room
          </button>
          <div className="join-row">
            <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE" />
            <button
              disabled={busy || !name.trim() || code.length !== 4}
              onClick={() => go(async () => ({ ...(await joinRoom(code, name.trim())), name: name.trim() }))}
            >
              Join room
            </button>
          </div>
          {error && <p className="error">{friendly(error)}</p>}
        </div>
        <footer>
          <p className="ornament-row">♠ ♥ ♣ ♦</p>
          <p>Enjoy Responsibly.</p>
          <p>
            Free software (AGPL-3.0) · <a href="https://github.com/N-Soder/high-tea-game" target="_blank" rel="noreferrer">Source</a>
          </p>
        </footer>
      </main>
    </>
  );
}

export function friendly(code: string): string {
  if (code === 'room_full') return 'That room already has two players.';
  if (code === 'not_found') return 'No room with that code — check it and try again.';
  if (code === 'rate_limited') return 'Too many attempts. Wait a minute and try again.';
  return 'Something went wrong. Try again.';
}
