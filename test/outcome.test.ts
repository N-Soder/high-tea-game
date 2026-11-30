import { describe, expect, test } from 'vitest';
import type { Card, Rank, Seat } from '../src/engine/cards';
import { evaluateOutcome, evaluateRound7 } from '../src/engine/outcome';

// Test-only card factory: fabricates cards directly — outcome logic reads only kind/rank,
// so these tests must not be constrained by real-deck copy counts (several vectors reuse
// a rank more often than four suits would allow).
let n = 0;
function card(rank: Rank | 'joker'): Card {
  n += 1;
  return rank === 'joker'
    ? { id: `t${n}`, kind: 'joker', which: 1 }
    : { id: `t${n}`, kind: 'rank', rank, suit: '♠' };
}
function played(a: Rank | 'joker', b: Rank | 'joker'): Record<Seat, Card> {
  return { A: card(a), B: card(b) };
}

describe('evaluateOutcome (rounds 1-6)', () => {
  // [house, P1(A), P2(B), expected]
  test('v1: house 8, A vs 3 -> B shot', () => {
    expect(evaluateOutcome(played(14, 3), card(8))).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' });
  });
  test('v2: house 8, 9 vs 8 -> B sip (equal to house is a sip)', () => {
    expect(evaluateOutcome(played(9, 8), card(8))).toEqual({ kind: 'comparison', loser: 'B', drink: 'sip' });
  });
  test('v3: house 2, 3 vs A -> A(seat) sip', () => {
    expect(evaluateOutcome(played(3, 14), card(2))).toEqual({ kind: 'comparison', loser: 'A', drink: 'sip' });
  });
  test('v4: house A, K vs Q -> B shot', () => {
    expect(evaluateOutcome(played(13, 12), card(14))).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' });
  });
  test('v5: house 2, 5 vs 2 -> B sip', () => {
    expect(evaluateOutcome(played(5, 2), card(2))).toEqual({ kind: 'comparison', loser: 'B', drink: 'sip' });
  });
  test('v6: same rank -> tie, house never consulted', () => {
    expect(evaluateOutcome(played(7, 7), card(5))).toEqual({ kind: 'tie' });
  });
  test('v7: A vs A -> tie', () => {
    expect(evaluateOutcome(played(14, 14), card(5))).toEqual({ kind: 'tie' });
  });
  test('v8: joker played -> joker_played, nothing else evaluated', () => {
    expect(evaluateOutcome(played('joker', 13), card(9))).toEqual({ kind: 'joker_played' });
  });
  test('v9: both jokers -> identical to v8', () => {
    expect(evaluateOutcome(played('joker', 'joker'), card(9))).toEqual({ kind: 'joker_played' });
  });
  test('v11: auto-played card identical handling', () => {
    expect(evaluateOutcome(played(3, 10), card(4))).toEqual({ kind: 'comparison', loser: 'A', drink: 'shot' });
  });
  test('v12: house J, 10 vs J -> A shot (rank order 2..10,J,Q,K,A)', () => {
    expect(evaluateOutcome(played(10, 11), card(11))).toEqual({ kind: 'comparison', loser: 'A', drink: 'shot' });
  });
});

describe('evaluateRound7 (§4b resolution)', () => {
  test('v16: house 7 after plays, A vs 2 -> B shot', () => {
    expect(evaluateRound7(played(14, 2), card(7))).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' });
  });
  test('v17: house joker after plays -> house_joker, entire final outcome', () => {
    expect(evaluateRound7(played(10, 4), card('joker'))).toEqual({ kind: 'house_joker' });
  });
  test('v18: tie beats house joker — ritual flip has zero effect', () => {
    expect(evaluateRound7(played(5, 5), card('joker'))).toEqual({ kind: 'tie' });
  });
  test('v19: played joker beats house — ritual flip has zero effect', () => {
    expect(evaluateRound7(played('joker', 13), card(9))).toEqual({ kind: 'joker_played' });
  });
});

describe('guardrails', () => {
  test('a joker house card reaching rounds 1-6 comparison is a caller bug and throws loudly', () => {
    expect(() => evaluateOutcome(played(3, 5), card('joker'))).toThrow(/unreachable/);
  });
});
