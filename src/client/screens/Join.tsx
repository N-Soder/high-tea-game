import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { clearCreds, joinRoom, loadCreds, loadName, roomExists, saveCreds, saveName, type StoredCreds } from '../api';
import { friendly } from './Home';

export function Join({ onEnter }: { onEnter: (c: StoredCreds) => void }) {
  const { code = '' } = useParams();
  const [name, setName] = useState(loadName());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Refreshing the share link while seated: offer the seat back instead of "room is full".
  const [seat, setSeat] = useState<StoredCreds | null>(() => {
    const stored = loadCreds();
    return stored?.code === code.toUpperCase() ? stored : null;
  });

  useEffect(() => {
    if (!seat) return;
    let cancelled = false;
    roomExists(seat.code).then((alive) => {
      if (alive || cancelled) return;
      clearCreds(seat.token);
      setSeat(null);
    });
    return () => { cancelled = true; };
  }, [seat]);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const creds = { ...(await joinRoom(code, name.trim())), name: name.trim() };
      saveCreds(creds);
      saveName(name.trim());
      onEnter(creds);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'error');
      setBusy(false);
    }
  };
  return (
    <main className="screen home">
      <h1 className="center gold-text">High Tea</h1>
      <p className="tagline center">{seat ? 'You already have a seat in' : 'Joining'} room {code.toUpperCase()}</p>
      {seat ? (
        <button className="primary" onClick={() => onEnter(seat)}>Rejoin as {seat.name}</button>
      ) : (
        <>
          <label>
            Your name
            <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="primary" disabled={busy || !name.trim()} onClick={go}>Join room</button>
        </>
      )}
      {error && <p className="error">{friendly(error)}</p>}
      <Link className="center small" to="/">Back to home</Link>
    </main>
  );
}
