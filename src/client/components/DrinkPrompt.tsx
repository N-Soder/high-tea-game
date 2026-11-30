import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { drinkPromptText } from '../../protocol/copy';
import { Countdown } from './Countdown';

// Shown whenever anyone owes a drink. The drinker gets the big prompt + Done;
// the other player sees a waiting line with the auto-confirm countdown (SPEC §4 step 5).
export function DrinkPrompt({ snap, send }: { snap: Snapshot; send: (i: Intent) => void }) {
  const mine = snap.you.owed;
  const theirs = snap.opponent.owed;
  if (!mine && !theirs) return null;
  return (
    <div className="drink-prompt">
      {mine && !mine.confirmed ? (
        <>
          <p className="ceremonial-text gold-text">{drinkPromptText(mine.drink)}</p>
          <button className="primary" onClick={() => send({ t: 'drink_done' })}>Done</button>
        </>
      ) : theirs && !theirs.confirmed ? (
        <p className="small">
          Waiting for {snap.opponent.name} to {drinkPromptText(theirs.drink).toLowerCase()}…{' '}
          <Countdown deadline={snap.deadlines.drinkAuto} />
        </p>
      ) : (
        <p className="small">…</p>
      )}
    </div>
  );
}
