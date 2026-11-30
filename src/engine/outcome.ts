import type { Card, Seat } from './cards';
import { isJoker } from './cards';

export type Drink = 'sip' | 'shot';
export type Outcome =
  | { kind: 'joker_played' }
  | { kind: 'tie' }
  | { kind: 'house_joker' } // round 7 only
  | { kind: 'comparison'; loser: Seat; drink: Drink };

// SPEC §4 step 4: first match wins — joker played, then tie, then comparison.
export function evaluateOutcome(played: Record<Seat, Card>, house: Card): Outcome {
  const pre = jokerOrTie(played);
  if (pre) return pre;
  const a = played.A, b = played.B, h = house;
  if (a.kind !== 'rank' || b.kind !== 'rank' || h.kind !== 'rank') {
    throw new Error('unreachable: jokers handled above; house joker never reaches comparison');
  }
  const loser: Seat = a.rank < b.rank ? 'A' : 'B';
  const loserRank = loser === 'A' ? a.rank : b.rank;
  return { kind: 'comparison', loser, drink: loserRank >= h.rank ? 'sip' : 'shot' };
}

// SPEC §4b step 4: played joker / tie first (house flip is ritual), then house joker, then comparison.
export function evaluateRound7(played: Record<Seat, Card>, house: Card): Outcome {
  const pre = jokerOrTie(played);
  if (pre) return pre;
  if (isJoker(house)) return { kind: 'house_joker' };
  return evaluateOutcome(played, house);
}

function jokerOrTie(played: Record<Seat, Card>): Outcome | null {
  if (isJoker(played.A) || isJoker(played.B)) return { kind: 'joker_played' };
  if (played.A.kind === 'rank' && played.B.kind === 'rank' && played.A.rank === played.B.rank) {
    return { kind: 'tie' };
  }
  return null;
}
