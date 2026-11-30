import { describe, expect, test } from 'vitest';
import { buildDeck, isJoker, isNumberCard, otherSeat, rankLabel } from '../src/engine/cards';

describe('deck', () => {
  test('54 cards: 13 ranks x 4 suits + 2 jokers, unique ids', () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(54);
    expect(deck.filter(isJoker)).toHaveLength(2);
    for (let rank = 2; rank <= 14; rank++) {
      expect(deck.filter((c) => c.kind === 'rank' && c.rank === rank)).toHaveLength(4);
    }
    expect(new Set(deck.map((c) => c.id)).size).toBe(54);
  });
  test('number cards are ranks 2-10 only', () => {
    const deck = buildDeck();
    expect(deck.filter(isNumberCard)).toHaveLength(36);
    expect(deck.filter((c) => c.kind === 'rank' && c.rank >= 11).some(isNumberCard)).toBe(false);
    expect(deck.filter(isJoker).some(isNumberCard)).toBe(false);
  });
  test('rank labels', () => {
    expect(rankLabel(2)).toBe('2');
    expect(rankLabel(10)).toBe('10');
    expect(rankLabel(11)).toBe('J');
    expect(rankLabel(12)).toBe('Q');
    expect(rankLabel(13)).toBe('K');
    expect(rankLabel(14)).toBe('A');
  });
  test('each rank appears in four distinct suits', () => {
    const deck = buildDeck();
    for (const rank of [2, 14] as const) {
      const suits = new Set(deck.flatMap((c) => (c.kind === 'rank' && c.rank === rank ? [c.suit] : [])));
      expect(suits.size).toBe(4);
    }
  });
  test('otherSeat', () => {
    expect(otherSeat('A')).toBe('B');
    expect(otherSeat('B')).toBe('A');
  });
});
