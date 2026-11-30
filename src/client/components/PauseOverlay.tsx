import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { Countdown } from './Countdown';

export function PauseOverlay({ snap, send }: { snap: Snapshot; send: (i: Intent) => void }) {
  if (!snap.paused || snap.phase === 'GAME_SUMMARY') return null;
  const end = () => {
    if (window.confirm('End the game here? Current tallies become final.')) send({ t: 'end_game' });
  };
  return (
    <div className="overlay">
      <p className="big-text">Waiting for {snap.opponent.name ?? 'your opponent'} to reconnect…</p>
      {!snap.canEndGame ? (
        <p className="small">They have <Countdown deadline={snap.deadlines.grace} /> to come back.</p>
      ) : (
        <>
          <p className="small">They've been gone a while. You can keep waiting or call it.</p>
          <button onClick={end}>End game with current tallies</button>
        </>
      )}
    </div>
  );
}
