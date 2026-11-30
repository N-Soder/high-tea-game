import { describe, expect, test } from 'vitest';
import { step } from '../src/engine/engine';
import { T0, cardCount, liveRound1 } from './helpers';

describe('house flip (SPEC §4 step 1)', () => {
  test('v13: round-1 softener discards a Q penalty-free and reflips', () => {
    const s = liveRound1([12, 9]);
    expect(s.houseCard?.kind).toBe('rank');
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(9);
    expect(s.discard).toHaveLength(1); // the burned Q
    expect(s.tallies).toEqual({ A: { sips: 0, shots: 0 }, B: { sips: 0, shots: 0 } });
    expect(s.round).toBe(1);
    expect(cardCount(s)).toBe(54);
  });
  test('v14: round-1 joker flip is ALSO penalty-free (no joker-house shots in round 1)', () => {
    const s = liveRound1(['joker', 6]);
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(6);
    expect(s.pendingDrinks).toHaveLength(0);
    expect(s.tallies.A.shots + s.tallies.B.shots).toBe(0);
  });
  test('v15: K, Joker, A burned in sequence, house becomes 6, zero drinks', () => {
    const s = liveRound1([13, 'joker', 14, 6]);
    expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(6);
    expect(s.discard).toHaveLength(3);
    expect(s.tallies.A.shots + s.tallies.B.shots).toBe(0);
    expect(s.phase).toBe('ROUND_SELECT');
    expect(s.deadlines.selection).toBe(T0 + s.config.selectionMs);
  });
  test('drink events are rejected when nothing is pending', () => {
    const s = liveRound1([9]);
    expect(step(s, { type: 'drink_done', seat: 'A' }, T0)).toBe(s);
    expect(step(s, { type: 'drink_timeout' }, T0)).toBe(s);
  });
});
