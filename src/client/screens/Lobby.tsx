import { useEffect, useState } from 'react';
import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { SiteHeader } from '../components/SiteHeader';

export function Lobby({ snap, send, onExit }: { snap: Snapshot; send: (i: Intent) => void; onExit: () => void }) {
  // Reset scroll on arrival -- see the matching note in Summary.tsx.
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/join/${snap.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable: the link is shown as text anyway */ }
  };
  return (
    <>
      <SiteHeader />
      <main className="screen lobby">
        <p className="label-caps">Room code</p>
        <p className="room-code gold-text">{snap.code}</p>
        <button className="chip" onClick={copy}>{copied ? 'Copied!' : 'Copy share link'}</button>
        <p className="mono small">{link}</p>
        <ul className="players">
          <li>{snap.you.name} (you) {snap.you.readyLobby ? '✓ ready' : ''}</li>
          <li>{snap.opponent.present
            ? `${snap.opponent.name} ${!snap.opponent.connected ? '(away)' : snap.opponent.readyLobby ? '✓ ready' : ''}`
            : 'Waiting for a second player…'}</li>
        </ul>
        <button
          className="primary"
          disabled={snap.you.readyLobby || !snap.opponent.present}
          onClick={() => send({ t: 'ready' })}
        >
          {snap.you.readyLobby ? 'Waiting for opponent…' : 'Ready'}
        </button>
        <button onClick={() => { send({ t: 'leave' }); onExit(); }}>Leave room</button>
      </main>
    </>
  );
}
