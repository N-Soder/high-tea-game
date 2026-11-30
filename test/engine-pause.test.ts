import { describe, expect, test } from 'vitest';
import { step } from '../src/engine/engine';
import { T0, liveRound1, pick, setupWindow } from './helpers';

describe('pause (SPEC §7 amended)', () => {
  test('disconnect mid-selection freezes the selection timer; reconnect re-arms at full 45s', () => {
    let s = liveRound1([9]);
    expect(s.deadlines.selection).toBe(T0 + 45_000);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0 + 10_000);
    expect(s.paused).toBe(true);
    expect(s.deadlines.selection).toBeNull();
    expect(s.deadlines.grace).toBe(T0 + 10_000 + 180_000);
    const later = T0 + 60_000;
    s = step(s, { type: 'player_connected', seat: 'B' }, later);
    expect(s.paused).toBe(false);
    expect(s.deadlines.selection).toBe(later + 45_000); // full duration, not remaining
    expect(s.deadlines.grace).toBeNull();
    expect(s.graceExpired).toBe(false);
  });
  test('disconnect during drinks freezes the 60s auto-confirm; present player can still confirm their own', () => {
    let s = liveRound1([9]);
    s = pick(s, 'A', 3);
    s = pick(s, 'B', 3); // tie -> both owe a shot
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    expect(s.deadlines.drinkAuto).toBeNull();
    const t = step(s, { type: 'drink_timeout' }, T0 + 120_000);
    expect(t).toBe(s); // frozen: timeout event is rejected while paused
    s = step(s, { type: 'drink_done', seat: 'A' }, T0); // present player's intent still processed
    expect(s.pendingDrinks.find((d) => d.seat === 'A')?.confirmed).toBe(true);
    expect(s.phase).toBe('ROUND_DRINKS'); // still waiting on B's drink
    s = step(s, { type: 'player_connected', seat: 'B' }, T0 + 30_000);
    expect(s.deadlines.drinkAuto).toBe(T0 + 30_000 + 60_000); // re-armed in full
  });
  test('present player may lock a card while paused; timers stay off', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = pick(s, 'A', 5);
    expect(s.selections.A).toBeDefined();
    expect(s.deadlines.selection).toBeNull();
  });
  test('both gone -> empty-room TTL; reconnect cancels it; expiry closes the room', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'A' }, T0);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0 + 1_000);
    expect(s.deadlines.emptyRoom).toBe(T0 + 1_000 + 600_000);
    const back = step(s, { type: 'player_connected', seat: 'A' }, T0 + 2_000);
    expect(back.deadlines.emptyRoom).toBeNull();
    const dead = step(s, { type: 'room_expired' }, T0 + 601_001);
    expect(dead.closed).toBe('expired');
  });
  test('selection_timeout is rejected while paused (frozen timer must not fire)', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    const a = s.hands.A[0].id, b = s.hands.B[0].id;
    expect(step(s, { type: 'selection_timeout', autoPicks: { A: a, B: b } }, T0 + 50_000)).toBe(s);
  });
  test('reshuffle is frozen while paused (invariant 11)', () => {
    let s = setupWindow();
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    expect(step(s, { type: 'reshuffle_request', seat: 'A' }, T0)).toBe(s);
  });
  test('stale grace_expired after reconnect is a no-op', () => {
    let s = liveRound1([9]);
    s = step(s, { type: 'player_disconnected', seat: 'B' }, T0);
    s = step(s, { type: 'player_connected', seat: 'B' }, T0 + 5_000);
    expect(step(s, { type: 'grace_expired' }, T0 + 200_000)).toBe(s);
  });
  test('closing the room clears every deadline (no alarm re-arm loop)', () => {
    const s = liveRound1([9]); // selection deadline armed
    const left = step(s, { type: 'leave', seat: 'B' }, T0);
    expect(left.deadlines).toEqual({ selection: null, drinkAuto: null, grace: null, emptyRoom: null });
  });
});
