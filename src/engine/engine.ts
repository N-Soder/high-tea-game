import type { Card, Seat } from './cards';
import { isJoker, isNumberCard, otherSeat, SEATS } from './cards';
import type { Drink, Outcome } from './outcome';
import { evaluateOutcome, evaluateRound7 } from './outcome';
import type { EngineEvent } from './events';

export type Phase = 'LOBBY' | 'DEALING' | 'RESHUFFLE_WINDOW' | 'ROUND_SELECT' | 'ROUND_DRINKS' | 'GAME_SUMMARY';
export interface Tally { sips: number; shots: number }
export type DrinkReason = 'round' | 'joker_house' | 'reshuffle';
export interface PendingDrink { seat: Seat; drink: Drink; reason: DrinkReason; confirmed: boolean }
export interface Timings { selectionMs: number; drinkMs: number; graceMs: number; emptyRoomMs: number }
export const DEFAULT_TIMINGS: Timings = { selectionMs: 45_000, drinkMs: 60_000, graceMs: 180_000, emptyRoomMs: 600_000 };
export interface Deadlines { selection: number | null; drinkAuto: number | null; grace: number | null; emptyRoom: number | null }
export interface Reveal { played: Record<Seat, Card>; house: Card | null; outcome: Outcome }
export type AfterDrinks = 'next_round' | 'rehouse' | 'reshuffle_redeal' | 'summary';

export interface EngineState {
  config: Timings;
  phase: Phase;
  round: number; // 0 until round 1 begins
  dealMode: 'fresh' | 'redeal';
  drawPile: Card[];
  discard: Card[];
  hands: Record<Seat, Card[]>;
  selections: Partial<Record<Seat, Card>>;
  houseCard: Card | null;
  jokerFlip: Card | null; // rounds 2-6 joker-house interlude, display only
  reveal: Reveal | null;
  pendingDrinks: PendingDrink[];
  afterDrinks: AfterDrinks;
  tallies: Record<Seat, Tally>;
  sessionTallies: Record<Seat, Tally>;
  reshuffleUsed: Record<Seat, boolean>;
  readyLobby: Record<Seat, boolean>;
  readyWindow: Record<Seat, boolean>;
  playAgain: Record<Seat, boolean>;
  seated: Record<Seat, boolean>;
  connected: Record<Seat, boolean>;
  disconnectedAt: Record<Seat, number | null>; // epoch-ms of the current absence, mid-game only
  paused: boolean;
  graceExpired: boolean;
  deadlines: Deadlines;
  closed: null | 'left' | 'expired';
}

const zeroTally = (): Tally => ({ sips: 0, shots: 0 });
const bothFalse = (): Record<Seat, boolean> => ({ A: false, B: false });

export function createState(config?: Partial<Timings>): EngineState {
  return {
    config: { ...DEFAULT_TIMINGS, ...config },
    phase: 'LOBBY',
    round: 0,
    dealMode: 'fresh',
    drawPile: [],
    discard: [],
    hands: { A: [], B: [] },
    selections: {},
    houseCard: null,
    jokerFlip: null,
    reveal: null,
    pendingDrinks: [],
    afterDrinks: 'next_round',
    tallies: { A: zeroTally(), B: zeroTally() },
    sessionTallies: { A: zeroTally(), B: zeroTally() },
    reshuffleUsed: bothFalse(),
    readyLobby: bothFalse(),
    readyWindow: bothFalse(),
    playAgain: bothFalse(),
    seated: bothFalse(),
    connected: bothFalse(),
    disconnectedAt: { A: null, B: null },
    paused: false,
    graceExpired: false,
    deadlines: { selection: null, drinkAuto: null, grace: null, emptyRoom: null },
    closed: null,
  };
}

// Pure reducer. Illegal/mistimed events return the ORIGINAL state reference (no-op).
export function step(state: EngineState, ev: EngineEvent, now: number): EngineState {
  if (state.closed) return state;
  const s = structuredClone(state);
  return handle(s, ev, now) ? s : state;
}

function handle(s: EngineState, ev: EngineEvent, now: number): boolean {
  switch (ev.type) {
    case 'player_joined':
      if (s.seated[ev.seat]) return false;
      s.seated[ev.seat] = true;
      // A room nobody is connected to must still expire (§7) — covers rooms
      // created over REST whose WebSocket never opens.
      if (!s.connected.A && !s.connected.B) s.deadlines.emptyRoom = now + s.config.emptyRoomMs;
      return true;

    case 'player_connected':
      if (!s.seated[ev.seat] || s.connected[ev.seat]) return false;
      s.connected[ev.seat] = true;
      s.disconnectedAt[ev.seat] = null;
      s.deadlines.emptyRoom = null;
      if (s.connected.A && s.connected.B) {
        s.paused = false;
        // Re-arm active timers at FULL duration (SPEC §7 amended).
        if (s.phase === 'ROUND_SELECT') s.deadlines.selection = now + s.config.selectionMs;
        if (s.phase === 'ROUND_DRINKS') s.deadlines.drinkAuto = now + s.config.drinkMs;
        startGameIfAgreed(s); // a Ready / Play Again given before the drop still counts
      }
      updateGrace(s, now);
      return true;

    case 'player_disconnected':
      if (!s.connected[ev.seat]) return false;
      s.connected[ev.seat] = false;
      if (s.phase !== 'LOBBY') {
        s.paused = true;
        s.deadlines.selection = null;
        s.deadlines.drinkAuto = null;
        s.disconnectedAt[ev.seat] = now;
        updateGrace(s, now);
      }
      if (!s.connected.A && !s.connected.B) s.deadlines.emptyRoom = now + s.config.emptyRoomMs;
      return true;

    case 'player_ready_lobby':
      if (s.phase !== 'LOBBY' || !s.seated.A || !s.seated.B || s.readyLobby[ev.seat]) return false;
      s.readyLobby[ev.seat] = true;
      startGameIfAgreed(s);
      return true;

    case 'deal': {
      if (s.phase !== 'DEALING' || ev.deck.length !== 54 || new Set(ev.deck.map((c) => c.id)).size !== 54) return false;
      s.hands = { A: ev.deck.slice(0, 7), B: ev.deck.slice(7, 14) };
      s.drawPile = ev.deck.slice(14);
      s.discard = [];
      s.selections = {};
      s.houseCard = null;
      s.jokerFlip = null;
      s.reveal = null;
      s.pendingDrinks = [];
      s.round = 0;
      s.readyWindow = bothFalse(); // any (re)deal demands fresh confirmation of the new hand
      if (s.dealMode === 'fresh') {
        s.tallies = { A: zeroTally(), B: zeroTally() };
        s.reshuffleUsed = bothFalse();
        s.playAgain = bothFalse();
      }
      s.phase = 'RESHUFFLE_WINDOW';
      return true;
    }

    case 'reshuffle_request': {
      if (s.paused) return false;
      const inWindow = s.phase === 'RESHUFFLE_WINDOW';
      const inReshuffleDrinks = s.phase === 'ROUND_DRINKS' && s.afterDrinks === 'reshuffle_redeal';
      if ((!inWindow && !inReshuffleDrinks) || s.reshuffleUsed[ev.seat]) return false;
      s.reshuffleUsed[ev.seat] = true;
      if (inReshuffleDrinks) {
        // Simultaneity rule (§3): join the pending batch — both pay, one redeal.
        s.pendingDrinks.push({ seat: ev.seat, drink: 'shot', reason: 'reshuffle', confirmed: false });
        s.tallies[ev.seat].shots += 1;
      } else {
        startDrinks(s, [{ seat: ev.seat, drink: 'shot', reason: 'reshuffle' }], 'reshuffle_redeal', now);
      }
      return true;
    }

    case 'player_ready_window':
      if (s.phase !== 'RESHUFFLE_WINDOW' || s.readyWindow[ev.seat]) return false;
      s.readyWindow[ev.seat] = true;
      if (s.readyWindow.A && s.readyWindow.B) {
        s.round = 1;
        flipHouse(s, now); // window closed permanently; round 1 begins
      }
      return true;

    case 'drink_done': {
      if (s.phase !== 'ROUND_DRINKS') return false;
      const owed = s.pendingDrinks.find((d) => d.seat === ev.seat && !d.confirmed);
      if (!owed) return false;
      owed.confirmed = true;
      if (allDrinksConfirmed(s)) finishDrinks(s, now);
      return true;
    }

    case 'drink_timeout':
      if (s.paused) return false;
      if (s.phase !== 'ROUND_DRINKS' || s.pendingDrinks.length === 0) return false;
      for (const d of s.pendingDrinks) d.confirmed = true;
      finishDrinks(s, now);
      return true;

    case 'select_card': {
      if (s.phase !== 'ROUND_SELECT' || s.selections[ev.seat]) return false;
      const idx = s.hands[ev.seat].findIndex((c) => c.id === ev.cardId);
      if (idx === -1) return false;
      s.selections[ev.seat] = s.hands[ev.seat].splice(idx, 1)[0];
      if (s.selections.A && s.selections.B) revealRound(s, now);
      return true;
    }

    case 'selection_timeout': {
      if (s.paused) return false;
      if (s.phase !== 'ROUND_SELECT') return false;
      for (const seat of ['A', 'B'] as const) {
        if (s.selections[seat]) continue;
        const id = ev.autoPicks[seat];
        const idx = id ? s.hands[seat].findIndex((c) => c.id === id) : -1;
        if (idx === -1) return false; // host must supply a valid pick per unlocked seat
        s.selections[seat] = s.hands[seat].splice(idx, 1)[0];
      }
      revealRound(s, now); // auto-played cards are identical to chosen ones (SPEC §4 step 2)
      return true;
    }

    case 'play_again':
      if (s.phase !== 'GAME_SUMMARY' || s.playAgain[ev.seat]) return false;
      s.playAgain[ev.seat] = true;
      startGameIfAgreed(s);
      return true;

    case 'leave':
      if (!s.seated[ev.seat]) return false;
      closeRoom(s, 'left');
      return true;

    case 'end_game':
      if (s.phase === 'LOBBY' || s.phase === 'GAME_SUMMARY') return false;
      if (!s.graceExpired || !s.connected[ev.seat] || s.connected[otherSeat(ev.seat)]) return false;
      enterSummary(s); // straight to summary with current tallies (§7)
      return true;

    case 'grace_expired':
      if (s.deadlines.grace == null) return false;
      s.deadlines.grace = null;
      s.graceExpired = true;
      return true;

    case 'room_expired':
      if (s.deadlines.emptyRoom == null) return false;
      closeRoom(s, 'expired');
      return true;

    default:
      return false;
  }
}

// A game starts only when both players have agreed AND both are connected, so nobody is
// dealt into a game whose timers are running while they are away.
function startGameIfAgreed(s: EngineState): void {
  if (!s.connected.A || !s.connected.B) return;
  const agreed =
    (s.phase === 'LOBBY' && s.readyLobby.A && s.readyLobby.B) ||
    (s.phase === 'GAME_SUMMARY' && s.playAgain.A && s.playAgain.B);
  if (!agreed) return;
  s.phase = 'DEALING';
  s.dealMode = 'fresh'; // SPEC §5: new shuffle, new deal, reshuffle rights restored
}

// Grace is measured from when the ABSENT seat dropped, and only means something while
// exactly one player is left waiting. Recomputed whenever presence changes.
function updateGrace(s: EngineState, now: number): void {
  s.deadlines.grace = null;
  s.graceExpired = false;
  if (!s.paused || s.connected.A === s.connected.B) return;
  const absent: Seat = s.connected.A ? 'B' : 'A';
  const ends = (s.disconnectedAt[absent] ?? now) + s.config.graceMs;
  if (ends <= now) s.graceExpired = true;
  else s.deadlines.grace = ends;
}

function armDrinkTimer(s: EngineState, now: number): void {
  s.deadlines.drinkAuto = s.paused ? null : now + s.config.drinkMs;
}

// Owe drinks: tallies update IMMEDIATELY (SPEC §3 "logged to their tally immediately";
// invariant 6 counts events, confirmation only gates progress).
function startDrinks(
  s: EngineState,
  drinks: Array<{ seat: Seat; drink: Drink; reason: DrinkReason }>,
  after: AfterDrinks,
  now: number,
): void {
  s.pendingDrinks = drinks.map((d) => ({ ...d, confirmed: false }));
  for (const d of drinks) s.tallies[d.seat][d.drink === 'sip' ? 'sips' : 'shots'] += 1;
  s.afterDrinks = after;
  s.phase = 'ROUND_DRINKS';
  s.deadlines.selection = null;
  armDrinkTimer(s, now);
}

// SPEC §4 step 1. Flips until a legal house card sits face up, or parks in a joker interlude.
function flipHouse(s: EngineState, now: number): void {
  for (;;) {
    const card = s.drawPile.shift();
    if (!card) throw new Error('draw pile exhausted — impossible per SPEC §4 deck safety');
    if (s.round === 1 && !isNumberCard(card)) {
      s.discard.push(card); // softener: penalty-free burn, jokers included (v13-15)
      continue;
    }
    if (s.round >= 2 && s.round <= 6 && isJoker(card)) {
      s.discard.push(card);
      s.jokerFlip = card; // display only
      startDrinks(s, [
        { seat: 'A', drink: 'shot', reason: 'joker_house' },
        { seat: 'B', drink: 'shot', reason: 'joker_house' },
      ], 'rehouse', now);
      return;
    }
    s.houseCard = card;
    s.phase = 'ROUND_SELECT';
    s.deadlines.selection = s.paused ? null : now + s.config.selectionMs;
    return;
  }
}

function allDrinksConfirmed(s: EngineState): boolean {
  return s.pendingDrinks.length > 0 && s.pendingDrinks.every((d) => d.confirmed);
}

// Both cards locked: reveal simultaneously and resolve (SPEC §4 steps 3-4; §4b for round 7).
function revealRound(s: EngineState, now: number): void {
  const played = { A: s.selections.A!, B: s.selections.B! };
  s.deadlines.selection = null;
  if (s.round <= 6) {
    const outcome = evaluateOutcome(played, s.houseCard!);
    s.reveal = { played, house: s.houseCard, outcome };
    startDrinks(s, drinksFor(outcome), 'next_round', now);
  } else {
    const house = s.drawPile.shift()!; // §4b step 3: flipped only after both locks
    s.houseCard = house;
    const outcome = evaluateRound7(played, house);
    s.reveal = { played, house, outcome };
    startDrinks(s, drinksFor(outcome), 'summary', now);
  }
}

function drinksFor(outcome: Outcome): Array<{ seat: Seat; drink: Drink; reason: DrinkReason }> {
  switch (outcome.kind) {
    case 'joker_played':
    case 'tie':
    case 'house_joker':
      return [
        { seat: 'A', drink: 'shot', reason: 'round' },
        { seat: 'B', drink: 'shot', reason: 'round' },
      ];
    case 'comparison':
      return [{ seat: outcome.loser, drink: outcome.drink, reason: 'round' }];
  }
}

// SPEC §4 step 6.
function cleanupPlayed(s: EngineState): void {
  if (s.selections.A) s.discard.push(s.selections.A);
  if (s.selections.B) s.discard.push(s.selections.B);
  if (s.houseCard) s.discard.push(s.houseCard);
  s.selections = {};
  s.houseCard = null;
  s.reveal = null;
}

function finishDrinks(s: EngineState, now: number): void {
  s.pendingDrinks = [];
  s.deadlines.drinkAuto = null;
  switch (s.afterDrinks) {
    case 'reshuffle_redeal':
      s.phase = 'DEALING';
      s.dealMode = 'redeal';
      return;
    case 'rehouse':
      s.jokerFlip = null;
      flipHouse(s, now); // same round number: interludes never consume a round (§4)
      return;
    case 'next_round':
      cleanupPlayed(s);
      s.round += 1;
      if (s.round <= 6) {
        flipHouse(s, now);
      } else {
        // §4b: round 7 has no house flip before selection.
        s.phase = 'ROUND_SELECT';
        s.deadlines.selection = s.paused ? null : now + s.config.selectionMs;
      }
      return;
    case 'summary':
      enterSummary(s);
      return;
  }
}

function enterSummary(s: EngineState): void {
  cleanupPlayed(s);
  s.discard.push(...s.hands.A, ...s.hands.B);
  s.hands = { A: [], B: [] };
  s.pendingDrinks = [];
  s.jokerFlip = null;
  s.paused = false;
  for (const seat of SEATS) {
    s.sessionTallies[seat].sips += s.tallies[seat].sips;
    s.sessionTallies[seat].shots += s.tallies[seat].shots;
  }
  s.playAgain = { A: false, B: false };
  s.graceExpired = false;
  s.phase = 'GAME_SUMMARY';
  s.deadlines.selection = null;
  s.deadlines.drinkAuto = null;
  s.deadlines.grace = null;
}

function closeRoom(s: EngineState, reason: 'left' | 'expired'): void {
  s.closed = reason;
  s.deadlines = { selection: null, drinkAuto: null, grace: null, emptyRoom: null };
}
