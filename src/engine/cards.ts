export type Seat = 'A' | 'B';
export const SEATS: readonly Seat[] = ['A', 'B'];
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // J=11 Q=12 K=13 A=14
export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card =
  | { id: string; kind: 'rank'; rank: Rank; suit: Suit }
  | { id: string; kind: 'joker'; which: 1 | 2 };

export const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function otherSeat(seat: Seat): Seat {
  return seat === 'A' ? 'B' : 'A';
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  let i = 0;
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `c${i++}`, kind: 'rank', rank, suit });
    }
  }
  deck.push({ id: `c${i++}`, kind: 'joker', which: 1 });
  deck.push({ id: `c${i++}`, kind: 'joker', which: 2 });
  return deck;
}

export function isJoker(card: Card): card is Extract<Card, { kind: 'joker' }> {
  return card.kind === 'joker';
}

export function isNumberCard(card: Card): boolean {
  return card.kind === 'rank' && card.rank <= 10;
}

const RANK_LABELS: Record<Rank, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};

export function rankLabel(rank: Rank): string {
  return RANK_LABELS[rank];
}
