import { describe, expect, test } from 'vitest';
import { step } from '../src/engine/engine';
import { T0, cardCount, liveRound1, pick } from './helpers';

describe('rounds 1-6 flow (SPEC §4)', () => {
  test('full round: secret selection, reveal on second lock, loser drinks, cleanup, next round flips', () => {
    let s = liveRound1([9, 6]); // round 1 house 9, round 2 house 6
    s = pick(s, 'A', 5);
    expect(s.phase).toBe('ROUND_SELECT'); // waiting on B
    expect(s.hands.A).toHaveLength(6);
    expect(s.reveal).toBeNull();
    s = pick(s, 'B', 4);
    expect(s.phase).toBe('ROUND_DRINKS');
    expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' }); // 4 < 9
    expect(s.pendingDrinks).toEqual([{ seat: 'B', drink: 'shot', reason: 'round', confirmed: false }]);
    expect(s.tallies.B.shots).toBe(1);
    expect(s.deadlines.selection).toBeNull();
    expect(cardCount(s)).toBe(54);
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    expect(s.round).toBe(2);
    expect(s.phase).toBe('ROUND_SELECT');
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(6);
    expect(s.reveal).toBeNull();
    expect(s.discard.length).toBe(3); // round 1's two played cards + house
    expect(cardCount(s)).toBe(54);
  });
  test('a locked selection can never change (invariant 7)', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 5);
    expect(step(s, { type: 'select_card', seat: 'A', cardId: s.hands.A[0].id }, T0)).toBe(s);
  });
  test('tie -> both shot, house ignored (v6 at flow level)', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 3);
    s = pick(s, 'B', 3);
    expect(s.reveal?.outcome).toEqual({ kind: 'tie' });
    expect(s.tallies).toMatchObject({ A: { shots: 1 }, B: { shots: 1 } });
  });
  test('v11: timeout auto-play is identical to a chosen card', () => {
    let s = liveRound1([4]);
    s = pick(s, 'A', 3);
    const bCard = s.hands.B.find((c) => c.kind === 'rank' && c.rank === 8)!;
    s = step(s, { type: 'selection_timeout', autoPicks: { B: bCard.id } }, T0 + 45_000);
    expect(s.phase).toBe('ROUND_DRINKS');
    expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'A', drink: 'shot' }); // 3 < 4
  });
  test('timeout with neither locked auto-plays both; missing pick is rejected', () => {
    const s = liveRound1([9]);
    const a = s.hands.A[0].id, b = s.hands.B[0].id;
    expect(step(s, { type: 'selection_timeout', autoPicks: { A: a } }, T0)).toBe(s); // B missing -> no-op
    const done = step(s, { type: 'selection_timeout', autoPicks: { A: a, B: b } }, T0);
    expect(done.phase).toBe('ROUND_DRINKS');
  });
  test('v10 end-to-end: joker interlude is its own drink event and consumes nothing', () => {
    let s = liveRound1([9, 'joker', 10]);
    s = pick(s, 'A', 5);
    s = pick(s, 'B', 4); // B shot (4 < 9)
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    // Entering round 2 hits the joker: interlude, not a round.
    expect(s.round).toBe(2);
    expect(s.phase).toBe('ROUND_DRINKS');
    expect(s.jokerFlip).not.toBeNull();
    expect(s.houseCard).toBeNull();
    expect(s.pendingDrinks.map((d) => d.reason)).toEqual(['joker_house', 'joker_house']);
    expect(s.hands.A).toHaveLength(6); // hands untouched by the interlude
    expect(s.hands.B).toHaveLength(6);
    const shotsBefore = s.tallies.B.shots;
    s = step(s, { type: 'drink_done', seat: 'A' }, T0);
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    expect(s.round).toBe(2); // interlude never consumed the round
    expect(s.phase).toBe('ROUND_SELECT');
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(10);
    expect(s.jokerFlip).toBeNull();
    // Drink-cap ruling (§4): B can drink again immediately — separate event.
    s = pick(s, 'A', 6);
    s = pick(s, 'B', 5); // 5 < 10 -> B shot again
    expect(s.tallies.B.shots).toBe(shotsBefore + 1);
    expect(cardCount(s)).toBe(54);
  });
});
