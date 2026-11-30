import { describe, expect, test } from 'vitest';
import { buildDeck } from '../src/engine/cards';
import { step } from '../src/engine/engine';
import { shuffle } from '../src/engine/shuffle';
import { T0, liveRound1, mulberry32, pick } from './helpers';

// Cheapest way to a finished game state: reuse the round-7 path via helpers.
import { type EngineState } from '../src/engine/engine';
import { type RankOrJoker } from './helpers';
function finishedGame(): EngineState {
  const hands: RankOrJoker[] = [3, 4, 5, 6, 7, 8, 14, 5, 6, 7, 8, 9, 10, 2];
  let s = liveRound1([2, 2, 2, 3, 3, 3, 7], hands);
  const aPlays: RankOrJoker[] = [3, 4, 5, 6, 7, 8];
  const bPlays: RankOrJoker[] = [5, 6, 7, 8, 9, 10];
  for (let r = 0; r < 6; r++) {
    s = pick(s, 'A', aPlays[r]);
    s = pick(s, 'B', bPlays[r]);
    s = step(s, { type: 'drink_timeout' }, T0);
  }
  s = pick(s, 'A', 14);
  s = pick(s, 'B', 2);
  return step(s, { type: 'drink_timeout' }, T0);
}

describe('summary exits (SPEC §5)', () => {
  test('both Play Again -> fresh deal in same room, rights restored, session tallies kept', () => {
    let s = finishedGame();
    const session = structuredClone(s.sessionTallies);
    s = step(s, { type: 'play_again', seat: 'A' }, T0);
    expect(s.phase).toBe('GAME_SUMMARY'); // waiting for the other player
    s = step(s, { type: 'play_again', seat: 'B' }, T0);
    expect(s.phase).toBe('DEALING');
    expect(s.dealMode).toBe('fresh');
    s = step(s, { type: 'deal', deck: shuffle(buildDeck(), mulberry32(3)) }, T0);
    expect(s.phase).toBe('RESHUFFLE_WINDOW');
    expect(s.tallies).toEqual({ A: { sips: 0, shots: 0 }, B: { sips: 0, shots: 0 } });
    expect(s.reshuffleUsed).toEqual({ A: false, B: false }); // rights restored
    expect(s.sessionTallies).toEqual(session); // cumulative tally survives the rematch
    expect(s.round).toBe(0);
  });
  test('play_again outside GAME_SUMMARY is a no-op', () => {
    const s = liveRound1([9]);
    expect(step(s, { type: 'play_again', seat: 'A' }, T0)).toBe(s);
  });
  test('leave closes the room from any phase', () => {
    const s = liveRound1([9]);
    const left = step(s, { type: 'leave', seat: 'B' }, T0);
    expect(left.closed).toBe('left');
    expect(step(left, { type: 'select_card', seat: 'A', cardId: left.hands.A[0].id }, T0)).toBe(left);
  });
});

describe('end_game (post-grace option, §7 as amended)', () => {
  test('rejected before grace expiry; allowed after; goes to summary with current tallies', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 5); // some mid-game progress
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    expect(step(s, { type: 'end_game', seat: 'A' }, T0)).toBe(s); // not yet
    s = step(s, { type: 'grace_expired' }, T0 + s.config.graceMs);
    expect(s.graceExpired).toBe(true);
    const tallies = structuredClone(s.tallies);
    s = step(s, { type: 'end_game', seat: 'A' }, T0 + s.config.graceMs);
    expect(s.phase).toBe('GAME_SUMMARY');
    expect(s.tallies).toEqual(tallies); // current tallies, nothing added
  });
  test('the disconnected seat cannot end the game, and end_game never fires from LOBBY or SUMMARY', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'grace_expired' }, T0 + s.config.graceMs);
    expect(step(s, { type: 'end_game', seat: 'B' }, T0)).toBe(s); // B is the absent one
    const done = finishedGame();
    expect(step(done, { type: 'end_game', seat: 'A' }, T0)).toBe(done);
  });
  test('end_game mid-round normalizes the summary: no dangling cards, drinks, or pause', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 5); // A locked, B not — asymmetric mid-round state
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'grace_expired' }, T0 + s.config.graceMs);
    s = step(s, { type: 'end_game', seat: 'A' }, T0 + s.config.graceMs);
    expect(s.phase).toBe('GAME_SUMMARY');
    expect(s.selections).toEqual({});
    expect(s.houseCard).toBeNull();
    expect(s.reveal).toBeNull();
    expect(s.pendingDrinks).toEqual([]);
    expect(s.hands).toEqual({ A: [], B: [] }); // remaining cards shelved to the discard
    expect(s.paused).toBe(false);
    expect(s.drawPile.length + s.discard.length).toBe(54);
  });
});
