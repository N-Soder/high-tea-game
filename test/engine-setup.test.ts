import { describe, expect, test } from 'vitest';
import { buildDeck } from '../src/engine/cards';
import { createState, step } from '../src/engine/engine';
import { T0, cardCount, mulberry32, setupWindow } from './helpers';
import { shuffle } from '../src/engine/shuffle';

describe('lobby and deal', () => {
  test('ready is a no-op until both players are seated', () => {
    let s = createState();
    s = step(s, { type: 'player_joined', seat: 'A' }, T0);
    const after = step(s, { type: 'player_ready_lobby', seat: 'A' }, T0);
    expect(after).toBe(s); // identical reference = rejected no-op
  });
  test('a room nobody ever connects to still expires (§7 TTL from first seat)', () => {
    let s = createState();
    s = step(s, { type: 'player_joined', seat: 'A' }, T0);
    expect(s.deadlines.emptyRoom).toBe(T0 + s.config.emptyRoomMs);
    s = step(s, { type: 'player_connected', seat: 'A' }, T0 + 1_000);
    expect(s.deadlines.emptyRoom).toBeNull(); // first connection cancels the TTL
  });
  test('both ready -> DEALING; deal -> 7/7/40 and RESHUFFLE_WINDOW', () => {
    const s = setupWindow();
    expect(s.phase).toBe('RESHUFFLE_WINDOW');
    expect(s.hands.A).toHaveLength(7);
    expect(s.hands.B).toHaveLength(7);
    expect(s.drawPile).toHaveLength(40);
    expect(s.discard).toHaveLength(0);
    expect(cardCount(s)).toBe(54);
    expect(s.round).toBe(0);
  });
  test('deal is rejected outside DEALING', () => {
    const s = setupWindow();
    expect(step(s, { type: 'deal', deck: buildDeck() }, T0)).toBe(s);
  });
  test('redeal keeps tallies and reshuffle rights; fresh deal resets them', () => {
    const dealt = setupWindow();
    const rigged = structuredClone(dealt);
    rigged.phase = 'DEALING';
    rigged.dealMode = 'redeal';
    rigged.tallies.A.shots = 3;
    rigged.reshuffleUsed.B = true;
    rigged.readyWindow = { A: true, B: true };
    const re = step(rigged, { type: 'deal', deck: shuffle(buildDeck(), mulberry32(9)) }, T0);
    expect(re.tallies.A.shots).toBe(3);
    expect(re.reshuffleUsed.B).toBe(true);
    expect(re.readyWindow).toEqual({ A: false, B: false }); // redeal clears Ready (ARCHITECTURE.md §7)
    const fresh = structuredClone(rigged);
    fresh.dealMode = 'fresh';
    const fr = step(fresh, { type: 'deal', deck: shuffle(buildDeck(), mulberry32(9)) }, T0);
    expect(fr.tallies.A.shots).toBe(0);
    expect(fr.reshuffleUsed.B).toBe(false);
  });
  test('closed state rejects everything', () => {
    const s = setupWindow();
    const closed = structuredClone(s);
    closed.closed = 'left';
    expect(step(closed, { type: 'player_ready_window', seat: 'A' }, T0)).toBe(closed);
  });
});
