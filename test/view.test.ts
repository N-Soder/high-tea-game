import { describe, expect, test } from 'vitest';
import { step } from '../src/engine/engine';
import { viewFor, type RoomMeta } from '../src/engine/view';
import { T0, liveRound1, pick, type RankOrJoker } from './helpers';

const META: RoomMeta = { code: 'KM7T', players: { A: { name: 'Nick' }, B: { name: 'James' } } };
const leakIds = (json: string, ids: string[]) => ids.filter((id) => json.includes(`"${id}"`));

describe('viewFor — the wire is clean (invariant 10)', () => {
  test('opponent hand and draw pile never serialize; own hand arrives sorted', () => {
    const s = liveRound1([9]);
    const forB = JSON.stringify(viewFor('B', s, META));
    expect(leakIds(forB, s.hands.A.map((c) => c.id))).toEqual([]);
    expect(leakIds(forB, s.drawPile.map((c) => c.id))).toEqual([]);
    expect(leakIds(forB, s.discard.map((c) => c.id))).toEqual([]);
    const you = viewFor('A', s, META).you;
    const ranks = you.hand.map((c) => (c.kind === 'rank' ? c.rank : 99));
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks); // sorted low -> high
  });
  test('a locked selection is invisible to the opponent until both lock (invariant 7)', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 5);
    const aCard = s.selections.A!;
    const forB = viewFor('B', s, META);
    expect(forB.opponent.lockedIn).toBe(true);
    expect(forB.reveal).toBeNull();
    expect(JSON.stringify(forB).includes(`"${aCard.id}"`)).toBe(false);
    const forA = viewFor('A', s, META);
    expect(forA.you.selection?.id).toBe(aCard.id); // you can see your own play
    s = pick(s, 'B', 4);
    expect(viewFor('B', s, META).reveal?.played.A.id).toBe(aCard.id); // revealed together
  });
  test('vector 16: round-7 house card is in NO payload before both cards are locked', () => {
    const hands: RankOrJoker[] = [3, 4, 5, 6, 7, 8, 14, 5, 6, 7, 8, 9, 10, 2];
    let s = liveRound1([2, 2, 2, 3, 3, 3, 7], hands);
    const plays: [RankOrJoker, RankOrJoker][] = [[3, 5], [4, 6], [5, 7], [6, 8], [7, 9], [8, 10]];
    for (const [a, b] of plays) {
      s = pick(s, 'A', a);
      s = pick(s, 'B', b);
      s = step(s, { type: 'drink_timeout' }, T0);
    }
    expect(s.round).toBe(7);
    const houseToBe = s.drawPile[0];
    for (const seat of ['A', 'B'] as const) {
      expect(JSON.stringify(viewFor(seat, s, META)).includes(`"${houseToBe.id}"`)).toBe(false);
    }
    s = pick(s, 'A', 14);
    expect(JSON.stringify(viewFor('B', s, META)).includes(`"${houseToBe.id}"`)).toBe(false); // one lock: still hidden
    s = pick(s, 'B', 2);
    expect(viewFor('B', s, META).houseCard?.id).toBe(houseToBe.id); // both locked: revealed with the cards
  });
  test('deadlines are absolute timestamps; canEndGame appears only for the present player after grace', () => {
    let s = liveRound1([9]);
    expect(viewFor('A', s, META).deadlines.selection).toBe(T0 + 45_000);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'grace_expired' }, T0 + 180_000);
    expect(viewFor('A', s, META).canEndGame).toBe(true);
    expect(viewFor('B', s, META).canEndGame).toBe(false);
  });
});
