// Deterministic rng for tests. Same seed -> same sequence.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { buildDeck, type Card, type Rank, type Seat } from '../src/engine/cards';
import { createState, step, type EngineState } from '../src/engine/engine';
import { shuffle } from '../src/engine/shuffle';

export const T0 = 1_000_000; // fixed "now" for tests that don't care about time

// Fresh room with both players seated+connected+lobby-ready and a deck dealt.
export function setupWindow(deck?: Card[]): EngineState {
  let s = createState();
  s = step(s, { type: 'player_joined', seat: 'A' }, T0);
  s = step(s, { type: 'player_connected', seat: 'A' }, T0);
  s = step(s, { type: 'player_joined', seat: 'B' }, T0);
  s = step(s, { type: 'player_connected', seat: 'B' }, T0);
  s = step(s, { type: 'player_ready_lobby', seat: 'A' }, T0);
  s = step(s, { type: 'player_ready_lobby', seat: 'B' }, T0);
  return step(s, { type: 'deal', deck: deck ?? shuffle(buildDeck(), mulberry32(7)) }, T0);
}

export function cardCount(s: EngineState): number {
  return (
    s.hands.A.length + s.hands.B.length + s.drawPile.length + s.discard.length +
    (s.selections.A ? 1 : 0) + (s.selections.B ? 1 : 0) + (s.houseCard ? 1 : 0)
  );
}

export function handIds(s: EngineState, seat: Seat): string[] {
  return s.hands[seat].map((c) => c.id);
}

export type RankOrJoker = Rank | 'joker';

// Default hands: boring numbers. A gets ranks [3,4,5,6,7,8,3], B gets [4,5,6,7,8,3,4].
const DEFAULT_HANDS: RankOrJoker[] = [3, 4, 5, 6, 7, 8, 3, 4, 5, 6, 7, 8, 3, 4];

// Full 54-card deck: first 7 = A's hand, next 7 = B's hand, then `draws` as the draw-pile top.
export function riggedDeck(draws: RankOrJoker[], handRanks: RankOrJoker[] = DEFAULT_HANDS): Card[] {
  if (handRanks.length !== 14) throw new Error('handRanks must have exactly 14 entries');
  const pool = buildDeck();
  const used = new Set<string>();
  const take = (want: RankOrJoker): Card => {
    const c = pool.find(
      (x) => !used.has(x.id) && (want === 'joker' ? x.kind === 'joker' : x.kind === 'rank' && x.rank === want),
    );
    if (!c) throw new Error(`deck exhausted for ${want}`);
    used.add(c.id);
    return c;
  };
  const hands = handRanks.map(take);
  const flips = draws.map(take);
  const rest = pool.filter((c) => !used.has(c.id));
  return [...hands, ...flips, ...rest];
}

export function liveRound1(draws: RankOrJoker[], handRanks?: RankOrJoker[]): EngineState {
  let s = setupWindow(riggedDeck(draws, handRanks));
  s = step(s, { type: 'player_ready_window', seat: 'A' }, T0);
  return step(s, { type: 'player_ready_window', seat: 'B' }, T0);
}

// Lock in the first card of the given rank from seat's hand.
export function pick(s: EngineState, seat: Seat, rank: RankOrJoker): EngineState {
  const card = s.hands[seat].find(
    (c) => (rank === 'joker' ? c.kind === 'joker' : c.kind === 'rank' && c.rank === rank),
  );
  if (!card) throw new Error(`no ${String(rank)} in hand ${seat}`);
  return step(s, { type: 'select_card', seat, cardId: card.id }, T0);
}
