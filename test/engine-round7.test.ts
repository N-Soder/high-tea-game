import { describe, expect, test } from 'vitest';
import { step, type EngineState } from '../src/engine/engine';
import { T0, cardCount, liveRound1, pick, type RankOrJoker } from './helpers';

// Hands chosen so rounds 1-6 are plain comparisons and round 7 leaves the wanted last cards.
// A plays 3,4,5,6,7,8 then holds `lastA`; B plays 5,6,7,8,9,10 then holds `lastB`.
function toRound7(lastA: RankOrJoker, lastB: RankOrJoker, draws: RankOrJoker[]): EngineState {
  const hands: RankOrJoker[] = [3, 4, 5, 6, 7, 8, lastA, 5, 6, 7, 8, 9, 10, lastB];
  let s = liveRound1(draws, hands);
  const aPlays: RankOrJoker[] = [3, 4, 5, 6, 7, 8];
  const bPlays: RankOrJoker[] = [5, 6, 7, 8, 9, 10];
  for (let r = 0; r < 6; r++) {
    s = pick(s, 'A', aPlays[r]);
    s = pick(s, 'B', bPlays[r]);
    s = step(s, { type: 'drink_timeout' }, T0); // auto-confirm whoever owes
  }
  expect(s.round).toBe(7);
  expect(s.phase).toBe('ROUND_SELECT');
  return s;
}

// draws: 6 house cards for rounds 1-6 (all 2s/3s so A's plays always beat them or sip),
// then the round-7 flip as the 7th entry.
const SIX_HOUSES: RankOrJoker[] = [2, 2, 2, 3, 3, 3]; // three 2s max: the deck has four and one test holds a 2 as a last card

describe('round 7 (SPEC §4b)', () => {
  test('no house card during round-7 selection; flip happens after both lock (v16 shape)', () => {
    let s = toRound7(14, 2, [...SIX_HOUSES, 7]);
    expect(s.houseCard).toBeNull(); // invariant 5b, engine side
    s = pick(s, 'A', 14);
    expect(s.houseCard).toBeNull(); // still hidden: only one lock
    s = pick(s, 'B', 2);
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(7);
    expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' }); // 2 < 7
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    expect(s.phase).toBe('GAME_SUMMARY');
    expect(s.hands.A).toHaveLength(0);
    expect(s.hands.B).toHaveLength(0);
    expect(cardCount(s)).toBe(54);
  });
  test('v17: round-7 house joker -> both shot, entire final outcome, no replacement flip', () => {
    let s = toRound7(10, 4, [...SIX_HOUSES, 'joker']);
    const pileBefore = structuredClone(s).drawPile.length;
    s = pick(s, 'A', 10);
    s = pick(s, 'B', 4);
    expect(s.reveal?.outcome).toEqual({ kind: 'house_joker' });
    expect(s.drawPile.length).toBe(pileBefore - 1); // exactly one flip, no replacement
    expect(s.pendingDrinks).toHaveLength(2);
    s = step(s, { type: 'drink_timeout' }, T0);
    expect(s.phase).toBe('GAME_SUMMARY');
  });
  test('v18: tie in round 7 -> ritual flip has ZERO effect even if it is a joker; exactly one shot each', () => {
    let s = toRound7(9, 9, [...SIX_HOUSES, 'joker']);
    const shotsA = s.tallies.A.shots, shotsB = s.tallies.B.shots;
    s = pick(s, 'A', 9);
    s = pick(s, 'B', 9);
    expect(s.reveal?.outcome).toEqual({ kind: 'tie' });
    expect(s.tallies.A.shots).toBe(shotsA + 1);
    expect(s.tallies.B.shots).toBe(shotsB + 1);
  });
  test('v19: played joker in round 7 -> ritual flip zero effect; exactly one shot each', () => {
    let s = toRound7('joker', 13, [...SIX_HOUSES, 9]);
    const shotsA = s.tallies.A.shots;
    s = pick(s, 'A', 'joker');
    s = pick(s, 'B', 13);
    expect(s.reveal?.outcome).toEqual({ kind: 'joker_played' });
    expect(s.tallies.A.shots).toBe(shotsA + 1);
  });
  test('summary accumulates session tallies (SPEC §5)', () => {
    let s = toRound7(14, 2, [...SIX_HOUSES, 7]);
    s = pick(s, 'A', 14);
    s = pick(s, 'B', 2);
    s = step(s, { type: 'drink_timeout' }, T0);
    expect(s.phase).toBe('GAME_SUMMARY');
    expect(s.sessionTallies).toEqual(s.tallies); // first game of the session
  });
});
