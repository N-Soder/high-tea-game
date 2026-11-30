import { describe, expect, test } from 'vitest';
import { buildDeck } from '../src/engine/cards';
import { shuffle } from '../src/engine/shuffle';
import { mulberry32 } from './helpers';

describe('shuffle', () => {
  test('same multiset, input not mutated', () => {
    const deck = buildDeck();
    const snapshot = deck.map((c) => c.id).join(',');
    const out = shuffle(deck, mulberry32(1));
    expect(deck.map((c) => c.id).join(',')).toBe(snapshot);
    expect([...out].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...deck].sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(out.map((c) => c.id).join(',')).not.toBe(snapshot); // astronomically unlikely to be identity
  });
  test('deterministic for a given rng seed', () => {
    const a = shuffle(buildDeck(), mulberry32(42)).map((c) => c.id);
    const b = shuffle(buildDeck(), mulberry32(42)).map((c) => c.id);
    expect(a).toEqual(b);
  });
  test('pins the exact Durstenfeld permutation for a scripted rng (bias regression)', () => {
    const seq = [0.99, 0.5, 0.01]; // i=3 -> j=3 (self-swap), i=2 -> j=1, i=1 -> j=0
    let k = 0;
    expect(shuffle([1, 2, 3, 4], () => seq[k++])).toEqual([3, 1, 2, 4]);
  });
});
