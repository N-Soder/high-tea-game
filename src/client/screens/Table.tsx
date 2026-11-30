import { useEffect, useState } from 'react';
import type { Snapshot } from '../../engine/view';
import type { Intent } from '../../protocol/messages';
import { outcomeText } from '../../protocol/copy';
import { CardFace } from '../components/CardFace';
import { Countdown } from '../components/Countdown';
import { DrinkPrompt } from '../components/DrinkPrompt';
import { TallyBar } from '../components/TallyBar';

// Round 7 theatre: cards first, house flip 1.2s later (SPEC §4b "for the ritual of it").
function useRitualHouse(snap: Snapshot): boolean {
  const isFinal = snap.round === 7 && snap.reveal !== null;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!isFinal) { setShown(false); return; }
    const t = window.setTimeout(() => setShown(true), 1200);
    return () => window.clearTimeout(t);
  }, [isFinal]);
  return !isFinal || shown;
}

export function Table({ snap, send }: { snap: Snapshot; send: (i: Intent) => void }) {
  const houseVisible = useRitualHouse(snap);
  const selecting = snap.phase === 'ROUND_SELECT' && !snap.you.selection;
  return (
    <main className="screen table-screen">
      <header className="table-head">
        <span>Round {snap.round} of 7</span>
        <Countdown deadline={snap.phase === 'ROUND_SELECT' ? snap.deadlines.selection : null} />
      </header>
      <TallyBar snap={snap} />

      <section className="opponent-row">
        <span>{snap.opponent.name} · {snap.opponent.handCount} cards</span>
        {snap.reveal ? (
          <CardFace card={snap.reveal.played[snap.seat === 'A' ? 'B' : 'A']} big />
        ) : (
          <CardFace down big />
        )}
        {snap.phase === 'ROUND_SELECT' && <span className="small">{snap.opponent.lockedIn ? 'Locked in' : 'Choosing…'}</span>}
      </section>

      <section className="table-strip" aria-label="the table: draw pile and house card">
        <div className="deck" aria-label="face-down draw pile">
          <div className="card back" />
          <div className="card back" />
          <div className="card back" />
        </div>
        <div className="house-slot">
          {snap.jokerFlip ? (
            <CardFace card={snap.jokerFlip} big />
          ) : (
            <CardFace card={houseVisible ? snap.houseCard : null} down={!houseVisible || !snap.houseCard} big />
          )}
          <span className="label-caps">House</span>
        </div>
        <div className="strip-note">
          {snap.jokerFlip ? (
            <p className="outcome">House joker! Both take a shot — then a new card is flipped.</p>
          ) : snap.round === 7 && !snap.reveal ? (
            <p className="label-caps">Final round: house card revealed after you both play</p>
          ) : null}
        </div>
      </section>

      {snap.reveal && houseVisible && <p className="outcome">{outcomeText(snap)}</p>}

      <section className="you-row">
        {snap.reveal ? (
          <CardFace card={snap.reveal.played[snap.seat]} big />
        ) : snap.you.selection ? (
          <>
            <CardFace card={snap.you.selection} big />
            <span className="small">Locked in — waiting for {snap.opponent.name}…</span>
          </>
        ) : null}
      </section>

      {snap.phase === 'ROUND_DRINKS' && houseVisible && <DrinkPrompt snap={snap} send={send} />}

      <section className="hand">
        {snap.you.hand.map((c) => (
          <button
            key={c.id}
            className="card-button"
            disabled={!selecting || snap.paused}
            onClick={() => send({ t: 'select_card', cardId: c.id })}
          >
            <CardFace card={c} />
          </button>
        ))}
      </section>
      {selecting && <p className="hint center">Tap a card to play it. No takebacks.</p>}
    </main>
  );
}
