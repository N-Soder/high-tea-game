import { describe, expect, test } from 'vitest';
import { buildDeck } from '../src/engine/cards';
import { step } from '../src/engine/engine';
import { shuffle } from '../src/engine/shuffle';
import { T0, mulberry32, setupWindow } from './helpers';

const redeck = () => shuffle(buildDeck(), mulberry32(99));

describe('reshuffle window (SPEC §3)', () => {
  test('reshuffle logs a shot immediately, redeals after Done, clears both Ready flags', () => {
    let s = setupWindow();
    s = step(s, { type: 'player_ready_window', seat: 'A' }, T0); // A confirms early
    const beforeIds = s.hands.B.map((c) => c.id).join(',');
    s = step(s, { type: 'reshuffle_request', seat: 'B' }, T0);
    expect(s.phase).toBe('ROUND_DRINKS');
    expect(s.tallies.B.shots).toBe(1); // logged immediately (§3)
    expect(s.pendingDrinks).toEqual([{ seat: 'B', drink: 'shot', reason: 'reshuffle', confirmed: false }]);
    expect(s.reshuffleUsed.B).toBe(true);
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    expect(s.phase).toBe('DEALING'); // engine requests a deck from the host
    expect(s.dealMode).toBe('redeal');
    s = step(s, { type: 'deal', deck: redeck() }, T0);
    expect(s.phase).toBe('RESHUFFLE_WINDOW');
    expect(s.hands.B.map((c) => c.id).join(',')).not.toBe(beforeIds);
    expect(s.readyWindow).toEqual({ A: false, B: false }); // A must re-confirm the new hand
    expect(s.tallies.B.shots).toBe(1); // survives the redeal
  });
  test('at most once per player per game', () => {
    let s = setupWindow();
    s = step(s, { type: 'reshuffle_request', seat: 'A' }, T0);
    s = step(s, { type: 'drink_done', seat: 'A' }, T0);
    s = step(s, { type: 'deal', deck: redeck() }, T0);
    expect(step(s, { type: 'reshuffle_request', seat: 'A' }, T0)).toBe(s); // spent
    const other = step(s, { type: 'reshuffle_request', seat: 'B' }, T0); // B's right unaffected (§3)
    expect(other.tallies.B.shots).toBe(1);
  });
  test('simultaneous reshuffles: both pay, ONE redeal (§3)', () => {
    let s = setupWindow();
    s = step(s, { type: 'reshuffle_request', seat: 'A' }, T0);
    s = step(s, { type: 'reshuffle_request', seat: 'B' }, T0); // joins the pending batch
    expect(s.pendingDrinks).toHaveLength(2);
    s = step(s, { type: 'drink_done', seat: 'A' }, T0);
    expect(s.phase).toBe('ROUND_DRINKS'); // still waiting on B
    s = step(s, { type: 'drink_done', seat: 'B' }, T0);
    expect(s.phase).toBe('DEALING');
    s = step(s, { type: 'deal', deck: redeck() }, T0);
    expect(s.phase).toBe('RESHUFFLE_WINDOW');
    expect(s.reshuffleUsed).toEqual({ A: true, B: true });
  });
  test('drink_timeout auto-confirms all outstanding drinks', () => {
    let s = setupWindow();
    s = step(s, { type: 'reshuffle_request', seat: 'A' }, T0);
    expect(s.deadlines.drinkAuto).toBe(T0 + s.config.drinkMs);
    s = step(s, { type: 'drink_timeout' }, T0 + s.config.drinkMs);
    expect(s.phase).toBe('DEALING');
    expect(s.deadlines.drinkAuto).toBeNull();
  });
  test('both ready closes the window permanently and starts round 1', () => {
    let s = setupWindow();
    s = step(s, { type: 'player_ready_window', seat: 'A' }, T0);
    s = step(s, { type: 'player_ready_window', seat: 'B' }, T0);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('ROUND_SELECT');
    expect(s.houseCard).not.toBeNull();
    expect(step(s, { type: 'reshuffle_request', seat: 'A' }, T0)).toBe(s); // no reshuffles mid-game
  });
});
