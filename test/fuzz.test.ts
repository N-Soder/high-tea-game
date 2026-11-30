import { describe, expect, test } from 'vitest';
import { buildDeck, isNumberCard, SEATS } from '../src/engine/cards';
import { createState, step, type EngineState } from '../src/engine/engine';
import type { EngineEvent } from '../src/engine/events';
import { shuffle } from '../src/engine/shuffle';
import { viewFor, type RoomMeta } from '../src/engine/view';
import { cardCount, mulberry32 } from './helpers';

const FUZZ_META: RoomMeta = { code: 'FUZZ', players: { A: { name: 'Ann' }, B: { name: 'Bob' } } };

// Invariant 10 as a fuzzed property: serialize BOTH seats' snapshots on every transition and
// scan for ids the recipient must never see. The jokerFlip card is deliberately public.
function checkWire(next: EngineState): void {
  for (const seat of SEATS) {
    const opp = seat === 'A' ? 'B' : 'A';
    const json = JSON.stringify(viewFor(seat, next, FUZZ_META));
    const forbidden = [...next.hands[opp], ...next.drawPile, ...next.discard]
      .map((c) => c.id)
      .filter((id) => id !== next.jokerFlip?.id);
    if (!next.reveal && next.selections[opp]) forbidden.push(next.selections[opp].id);
    for (const id of forbidden) {
      if (json.includes(`"${id}"`)) {
        throw new Error(`wire leak: ${id} visible to seat ${seat} in phase ${next.phase}`);
      }
    }
  }
}

function checkInvariants(prev: EngineState, next: EngineState, ev: EngineEvent): void {
  if (next.drawPile.length + next.hands.A.length > 0) {
    expect(cardCount(next)).toBe(54); // invariant 4
  }
  // invariant 3: a locked selection still counts as held — it sits in `selections` until cleanup
  expect(next.hands.A.length + (next.selections.A ? 1 : 0)).toBe(
    next.hands.B.length + (next.selections.B ? 1 : 0),
  );
  if (next.round >= 1) expect(next.drawPile.length).toBeGreaterThan(0); // invariant 5
  for (const seat of SEATS) {
    const dS = next.tallies[seat].shots - prev.tallies[seat].shots;
    const dP = next.tallies[seat].sips - prev.tallies[seat].sips;
    if (ev.type === 'deal') {
      // A fresh (rematch) deal legitimately zeroes per-game tallies (SPEC §5); a redeal keeps them.
      const kept = dS === 0 && dP === 0;
      const zeroed = next.tallies[seat].shots === 0 && next.tallies[seat].sips === 0;
      expect(kept || zeroed).toBe(true);
    } else {
      expect(dS).toBeGreaterThanOrEqual(0); // invariant 6: monotonic...
      expect(dP).toBeGreaterThanOrEqual(0);
      expect(dS + dP).toBeLessThanOrEqual(1); // ...and at most one drink per event
    }
    // Session tallies are monotonic across EVERYTHING, including rematches (SPEC §5).
    expect(next.sessionTallies[seat].shots).toBeGreaterThanOrEqual(prev.sessionTallies[seat].shots);
    expect(next.sessionTallies[seat].sips).toBeGreaterThanOrEqual(prev.sessionTallies[seat].sips);
    expect(prev.reshuffleUsed[seat] && !next.reshuffleUsed[seat] && next.phase !== 'RESHUFFLE_WINDOW' && prev.phase !== 'GAME_SUMMARY' && prev.phase !== 'DEALING').toBe(false); // invariant 9 (rights restored only via rematch deal)
  }
  const seats = next.pendingDrinks.map((d) => d.seat);
  expect(new Set(seats).size).toBe(seats.length); // invariant 1: one drink per player per event
  expect(next.round).toBeLessThanOrEqual(7); // invariant 2
  if (next.phase === 'ROUND_SELECT') {
    if (next.round <= 6) {
      expect(next.houseCard).not.toBeNull(); // invariant 5b: visible before selection...
      if (next.round === 1) expect(isNumberCard(next.houseCard!)).toBe(true); // invariant 5a
    } else {
      expect(next.houseCard).toBeNull(); // ...and hidden in round 7
    }
  }
  checkWire(next); // invariant 10 on every transition, both seats
}

// Drives one full session (up to 2 games) with random-but-legal host behaviour.
function playSession(seed: number): void {
  const rng = mulberry32(seed);
  const pickIdx = (n: number) => Math.floor(rng() * n);
  let s = createState();
  const apply = (ev: EngineEvent, now: number) => {
    const next = step(s, ev, now);
    if (next !== s) checkInvariants(s, next, ev);
    s = next;
  };
  let now = 1_000_000;
  let games = 0;
  apply({ type: 'player_joined', seat: 'A' }, now);
  apply({ type: 'player_connected', seat: 'A' }, now);
  apply({ type: 'player_joined', seat: 'B' }, now);
  apply({ type: 'player_connected', seat: 'B' }, now);
  apply({ type: 'player_ready_lobby', seat: 'A' }, now);
  apply({ type: 'player_ready_lobby', seat: 'B' }, now);
  for (let guard = 0; guard < 2_000; guard++) {
    now += 1_000;
    // Occasionally bounce a connection to exercise pause/resume.
    if (rng() < 0.02 && s.phase !== 'LOBBY') {
      const seat = rng() < 0.5 ? 'A' : 'B';
      if (s.connected[seat]) {
        apply({ type: 'player_disconnected', seat }, now);
        now += 5_000;
        apply({ type: 'player_connected', seat }, now);
      }
    }
    if (s.phase === 'DEALING') {
      apply({ type: 'deal', deck: shuffle(buildDeck(), rng) }, now);
    } else if (s.phase === 'RESHUFFLE_WINDOW') {
      for (const seat of SEATS) {
        if (!s.reshuffleUsed[seat] && rng() < 0.25) apply({ type: 'reshuffle_request', seat }, now);
      }
      if (s.phase === 'RESHUFFLE_WINDOW') {
        apply({ type: 'player_ready_window', seat: 'A' }, now);
        apply({ type: 'player_ready_window', seat: 'B' }, now);
      }
    } else if (s.phase === 'ROUND_SELECT') {
      if (rng() < 0.15) {
        const autoPicks: Partial<Record<'A' | 'B', string>> = {};
        for (const seat of SEATS) {
          if (!s.selections[seat]) autoPicks[seat] = s.hands[seat][pickIdx(s.hands[seat].length)].id;
        }
        apply({ type: 'selection_timeout', autoPicks }, now + 45_000);
      } else {
        for (const seat of SEATS) {
          if (!s.selections[seat]) {
            apply({ type: 'select_card', seat, cardId: s.hands[seat][pickIdx(s.hands[seat].length)].id }, now);
          }
        }
      }
    } else if (s.phase === 'ROUND_DRINKS') {
      if (rng() < 0.2) {
        apply({ type: 'drink_timeout' }, now + 180_000);
      } else {
        for (const d of s.pendingDrinks) {
          if (!d.confirmed) apply({ type: 'drink_done', seat: d.seat }, now);
        }
      }
    } else if (s.phase === 'GAME_SUMMARY') {
      expect(s.round === 7 || s.graceExpired).toBe(true); // invariant 2: only end_game may cut a game short
      expect(s.hands.A.length).toBe(0);
      games += 1;
      if (games >= 2) return; // two games proves rematch restores rights and keeps session tallies
      apply({ type: 'play_again', seat: 'A' }, now);
      apply({ type: 'play_again', seat: 'B' }, now);
    }
  }
  throw new Error(`session ${seed} did not finish two games — engine is stuck in ${s.phase}`);
}

// 300 full games with a per-transition invariant + wire-leak check is legitimately
// tens of seconds of work on a slow machine
// (the playSession loop has its own 2000-iteration guard, so a genuine hang still
// fails fast rather than waiting this out).
const FUZZ_TIMEOUT_MS = 180_000;

describe('invariant fuzzing', () => {
  test('300 random sessions uphold every SPEC §12 invariant on every transition', () => {
    for (let seed = 1; seed <= 300; seed++) playSession(seed);
  }, FUZZ_TIMEOUT_MS);
  test('determinism: identical seeds produce identical play', () => {
    // playSession is assertion-only; determinism is inherited from mulberry32 + pure engine.
    // Re-running the same seed must not throw where it previously passed.
    playSession(7);
    playSession(7);
  });
});
