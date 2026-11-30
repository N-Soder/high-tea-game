import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { CardFace } from '../components/CardFace';
import { DrinkPrompt } from '../components/DrinkPrompt';
import { TallyBar } from '../components/TallyBar';

// Also hosts the pre-round-1 drink interstitial (phase ROUND_DRINKS with round 0 = reshuffle shots).
export function ReshuffleWindow({ snap, send }: { snap: Snapshot; send: (i: Intent) => void }) {
  const inDrinks = snap.phase === 'ROUND_DRINKS';
  const reshuffle = () => {
    if (window.confirm('Reshuffling costs you a shot. Reshuffle both hands?')) send({ t: 'reshuffle' });
  };
  return (
    <main className="screen table-screen">
      <TallyBar snap={snap} />
      <h2>Your hand</h2>
      <div className="hand">
        {snap.you.hand.map((c) => <CardFace key={c.id} card={c} />)}
      </div>
      {inDrinks ? (
        <DrinkPrompt snap={snap} send={send} />
      ) : (
        <>
          <p className="small">
            {snap.opponent.readyWindow ? `${snap.opponent.name} is ready.` : `${snap.opponent.name} is deciding…`}
          </p>
          <div className="button-row">
            <button onClick={reshuffle} disabled={snap.you.reshuffleUsed || snap.you.readyWindow}>
              {snap.you.reshuffleUsed ? 'Reshuffle used' : 'Reshuffle (costs a shot)'}
            </button>
            <button className="primary" disabled={snap.you.readyWindow} onClick={() => send({ t: 'ready' })}>
              {snap.you.readyWindow ? 'Waiting…' : 'Ready'}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
