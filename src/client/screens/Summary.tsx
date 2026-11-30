import { useEffect } from 'react';
import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { formatTally as fmt } from '../../protocol/copy';
import { SiteHeader } from '../components/SiteHeader';

export function Summary({ snap, send, onExit }: { snap: Snapshot; send: (i: Intent) => void; onExit: () => void }) {
  // The sticky SiteHeader only appears on this screen, Lobby, and Home; reset scroll on
  // arrival so it doesn't overlap content left scrolled from the (headerless) Table screen.
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return (
    <>
      <SiteHeader />
      <main className="screen summary">
        <div className="card-face center">
          <h2>That's the game</h2>
          <p className="big-text">
            {snap.you.name}: {fmt(snap.you.tally)}<br />
            {snap.opponent.name}: {fmt(snap.opponent.tally)}
          </p>
          <p className="label-caps">Session so far</p>
          <p className="small">
            {snap.you.name}: {fmt(snap.you.sessionTally)} · {snap.opponent.name}: {fmt(snap.opponent.sessionTally)}
          </p>
          <button className="primary" disabled={snap.you.playAgain} onClick={() => send({ t: 'play_again' })}>
            {snap.you.playAgain ? `Waiting for ${snap.opponent.name}…` : 'Play again'}
          </button>
          {snap.opponent.playAgain && !snap.you.playAgain && <p className="small">{snap.opponent.name} wants a rematch.</p>}
        </div>
        <button onClick={() => { send({ t: 'leave' }); onExit(); }}>Leave</button>
      </main>
    </>
  );
}
