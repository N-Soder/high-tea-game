import { expect, test } from 'vitest';
import { step } from '../src/engine/engine';
import { T0, liveRound1, pick, riggedDeck, setupWindow, type RankOrJoker } from './helpers';

// SPEC §10. Nick = seat A, James = seat B.
// Post-reshuffle hands: Nick Q J 9 5 3 2 2 · James A K 10 8 5 4 Joker.
// Draw-pile top after the redeal: K(burn), 8, 3, Joker, 10, 6, K, 4, 9.
const NICK: RankOrJoker[] = [12, 11, 9, 5, 3, 2, 2];
const JAMES: RankOrJoker[] = [14, 13, 10, 8, 5, 4, 'joker'];
const DRAWS: RankOrJoker[] = [13, 8, 3, 'joker', 10, 6, 13, 4, 9];

test('the worked example replays row for row', () => {
  // Initial deal is irrelevant; James reshuffles out of it.
  let s = setupWindow(riggedDeck([2]));
  s = step(s, { type: 'reshuffle_request', seat: 'B' }, T0);
  expect(s.tallies.B.shots).toBe(1); // reshuffle costs James a shot, logged immediately
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);
  expect(s.phase).toBe('DEALING');
  s = step(s, { type: 'deal', deck: riggedDeck(DRAWS, [...NICK, ...JAMES]) }, T0);
  s = step(s, { type: 'player_ready_window', seat: 'A' }, T0);
  s = step(s, { type: 'player_ready_window', seat: 'B' }, T0);

  // Round 1: first flip K burned by the softener; house 8. Nick 9, James 4 -> James shot (4 < 8).
  expect(s.round).toBe(1);
  expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(8);
  expect(s.discard).toHaveLength(1); // the burned K
  s = pick(s, 'A', 9);
  s = pick(s, 'B', 4);
  expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'B', drink: 'shot' });
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);
  expect(s.tallies).toEqual({ A: { sips: 0, shots: 0 }, B: { sips: 0, shots: 2 } }); // N 0/0 · J 2/0

  // Round 2: house 3. Nick J, James 8 -> James sip (8 >= 3).
  expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(3);
  s = pick(s, 'A', 11);
  s = pick(s, 'B', 8);
  expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'B', drink: 'sip' });
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);

  // Interlude: joker house -> both shot, round not consumed.
  expect(s.round).toBe(3);
  expect(s.jokerFlip).not.toBeNull();
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);
  expect(s.tallies).toEqual({ A: { sips: 0, shots: 1 }, B: { sips: 1, shots: 3 } }); // N 1/0 · J 3/1

  // Round 3: house 10. Nick Q, James A -> Nick sip (Q >= 10).
  expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(10);
  s = pick(s, 'A', 12);
  s = pick(s, 'B', 14);
  expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'A', drink: 'sip' });
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);

  // Round 4: house 6. 5 vs 5 -> both shot, house ignored.
  s = pick(s, 'A', 5);
  s = pick(s, 'B', 5);
  expect(s.reveal?.outcome).toEqual({ kind: 'tie' });
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);

  // Round 5: house K. Nick 2, James Joker -> both shot, nothing else evaluated.
  s = pick(s, 'A', 2);
  s = pick(s, 'B', 'joker');
  expect(s.reveal?.outcome).toEqual({ kind: 'joker_played' });
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);
  s = step(s, { type: 'drink_done', seat: 'B' }, T0);
  expect(s.tallies).toEqual({ A: { sips: 1, shots: 3 }, B: { sips: 1, shots: 5 } }); // N 3/1 · J 5/1

  // Round 6: house 4. Nick's 3 auto-played on timeout, James 10 -> Nick shot (3 < 4).
  expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(4);
  s = pick(s, 'B', 10);
  const three = s.hands.A.find((c) => c.kind === 'rank' && c.rank === 3)!;
  s = step(s, { type: 'selection_timeout', autoPicks: { A: three.id } }, T0 + 45_000);
  expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'A', drink: 'shot' });
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);

  // Round 7: last cards forced (Nick 2, James K); house 9 flipped AFTER -> Nick shot (2 < 9).
  expect(s.round).toBe(7);
  expect(s.houseCard).toBeNull();
  s = pick(s, 'A', 2);
  s = pick(s, 'B', 13);
  expect(s.houseCard?.kind === 'rank' && s.houseCard.rank).toBe(9);
  expect(s.reveal?.outcome).toEqual({ kind: 'comparison', loser: 'A', drink: 'shot' });
  s = step(s, { type: 'drink_done', seat: 'A' }, T0);

  // Summary: Nick 5 shots 1 sip · James 5 shots 1 sip.
  expect(s.phase).toBe('GAME_SUMMARY');
  expect(s.tallies).toEqual({ A: { sips: 1, shots: 5 }, B: { sips: 1, shots: 5 } });
  expect(s.sessionTallies).toEqual(s.tallies);
});
