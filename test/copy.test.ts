import { describe, expect, test } from 'vitest';
import { formatTally, outcomeText } from '../src/protocol/copy';
import type { Snapshot } from '../src/engine/view';

function snap(outcome: object, seat: 'A' | 'B' = 'A'): Snapshot {
  return {
    seat,
    opponent: { name: 'James' },
    reveal: { outcome },
  } as unknown as Snapshot;
}

describe('outcome copy (SPEC §8.5 plain words)', () => {
  test('comparison, opponent loses with a shot', () => {
    expect(outcomeText(snap({ kind: 'comparison', loser: 'B', drink: 'shot' }))).toBe(
      "James played lower and it's under the house card. James takes a shot.",
    );
  });
  test('comparison, you lose with a sip', () => {
    expect(outcomeText(snap({ kind: 'comparison', loser: 'A', drink: 'sip' }))).toBe(
      "You played lower and it's at or above the house card. You take a sip.",
    );
  });
  test('tie, joker, house joker', () => {
    expect(outcomeText(snap({ kind: 'tie' }))).toBe('Same card, both take a shot.');
    expect(outcomeText(snap({ kind: 'joker_played' }))).toBe('A joker was played, both take a shot.');
    expect(outcomeText(snap({ kind: 'house_joker' }))).toBe('The house flipped a joker, both take a shot.');
  });
  test('no reveal -> null', () => {
    expect(outcomeText({ reveal: null } as unknown as Snapshot)).toBeNull();
  });
});

test('formatTally pluralises', () => {
  expect(formatTally({ shots: 1, sips: 0 })).toBe('1 shot, 0 sips');
  expect(formatTally({ shots: 2, sips: 1 })).toBe('2 shots, 1 sip');
});
