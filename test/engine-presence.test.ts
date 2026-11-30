import { describe, expect, test } from 'vitest';
import { createState, step, type EngineState } from '../src/engine/engine';
import { T0, liveRound1, setupWindow } from './helpers';

const MIN = 60_000;

function lobby(): EngineState {
  let s = createState();
  for (const seat of ['A', 'B'] as const) {
    s = step(s, { type: 'player_joined', seat }, T0);
    s = step(s, { type: 'player_connected', seat }, T0);
  }
  return s;
}

// Both at the summary, via the post-grace early end.
function summary(): EngineState {
  let s = liveRound1([9]);
  s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
  s = step(s, { type: 'grace_expired' }, T0 + 3 * MIN);
  s = step(s, { type: 'end_game', seat: 'A' }, T0 + 3 * MIN);
  expect(s.phase).toBe('GAME_SUMMARY');
  return step(s, { type: 'player_connected', seat: 'B' }, T0 + 4 * MIN);
}

describe('a game only starts with both players present (SPEC §7)', () => {
  test('ready then drop in the lobby: the game waits for the reconnect', () => {
    let s = lobby();
    s = step(s, { type: 'player_ready_lobby', seat: 'B' }, T0);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'player_ready_lobby', seat: 'A' }, T0);
    expect(s.phase).toBe('LOBBY');
    s = step(s, { type: 'player_connected', seat: 'B' }, T0 + 5_000);
    expect(s.phase).toBe('DEALING');
    expect(s.paused).toBe(false);
  });
  test('play again then drop at the summary: the rematch waits for the reconnect', () => {
    let s = summary();
    s = step(s, { type: 'play_again', seat: 'B' }, T0 + 5 * MIN);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0 + 5 * MIN);
    s = step(s, { type: 'play_again', seat: 'A' }, T0 + 5 * MIN);
    expect(s.phase).toBe('GAME_SUMMARY');
    s = step(s, { type: 'player_connected', seat: 'B' }, T0 + 6 * MIN);
    expect(s.phase).toBe('DEALING');
    expect(s.paused).toBe(false);
  });
});

describe('reconnect grace belongs to the absent seat', () => {
  test("B's expired grace does not let a returning B end the game on a just-dropped A", () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'grace_expired' }, T0 + 3 * MIN);
    const dropA = T0 + 4 * MIN;
    s = step(s, { type: 'player_disconnected', seat: 'A' }, dropA);
    s = step(s, { type: 'player_connected', seat: 'B' }, dropA + 5_000);
    expect(s.graceExpired).toBe(false);
    expect(s.deadlines.grace).toBe(dropA + 3 * MIN); // A's own three minutes
    expect(step(s, { type: 'end_game', seat: 'B' }, dropA + 6_000)).toBe(s);
  });
  test('a page refresh by the waiting player does not restart the absent player’s grace', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'player_disconnected', seat: 'A' }, T0 + MIN);
    s = step(s, { type: 'player_connected', seat: 'A' }, T0 + MIN + 1_000);
    expect(s.deadlines.grace).toBe(T0 + 3 * MIN);
    s = step(s, { type: 'grace_expired' }, T0 + 3 * MIN);
    s = step(s, { type: 'player_disconnected', seat: 'A' }, T0 + 4 * MIN);
    s = step(s, { type: 'player_connected', seat: 'A' }, T0 + 4 * MIN + 1_000);
    expect(s.graceExpired).toBe(true); // B really has been gone long enough
  });
});

test('a paused game still lets play proceed without arming timers', () => {
  let s = setupWindow();
  s = step(s, { type: 'player_ready_window', seat: 'B' }, T0);
  s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
  s = step(s, { type: 'player_ready_window', seat: 'A' }, T0);
  expect(s.phase).toBe('ROUND_SELECT');
  expect(s.deadlines.selection).toBeNull();
});
