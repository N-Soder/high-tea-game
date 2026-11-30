import type { Card, Seat } from './cards';
import { otherSeat } from './cards';
import type { DrinkReason, EngineState, Phase, Tally } from './engine';
import type { Drink, Outcome } from './outcome';

export interface RoomMeta {
  code: string;
  players: Partial<Record<Seat, { name: string }>>;
}

export interface Snapshot {
  code: string;
  seat: Seat;
  phase: Phase;
  round: number;
  paused: boolean;
  canEndGame: boolean;
  closed: 'left' | 'expired' | null;
  you: {
    seat: Seat; name: string; hand: Card[]; selection: Card | null;
    tally: Tally; sessionTally: Tally; reshuffleUsed: boolean;
    readyLobby: boolean; readyWindow: boolean; playAgain: boolean;
    owed: { drink: Drink; reason: DrinkReason; confirmed: boolean } | null;
  };
  opponent: {
    present: boolean; connected: boolean; name: string | null; handCount: number;
    lockedIn: boolean; tally: Tally; sessionTally: Tally; reshuffleUsed: boolean;
    readyLobby: boolean; readyWindow: boolean; playAgain: boolean;
    owed: { drink: Drink; confirmed: boolean } | null;
  };
  houseCard: Card | null;
  jokerFlip: Card | null;
  reveal: { played: Record<Seat, Card>; house: Card | null; outcome: Outcome } | null;
  deadlines: { selection: number | null; drinkAuto: number | null; grace: number | null };
}

// THE anti-cheat boundary. Everything a client ever sees flows through here.
// Never add a field without asking: does the other player's secret leak?
// Contract: JSON-serialize the result immediately; never mutate or retain it.
// Nested objects (reveal, tallies, cards) alias live engine state and are
// shared between the two seats' snapshots.
export function viewFor(seat: Seat, s: EngineState, meta: RoomMeta): Snapshot {
  const opp = otherSeat(seat);
  const owed = (who: Seat) => s.pendingDrinks.find((p) => p.seat === who) ?? null;
  const mine = owed(seat);
  const theirs = owed(opp);
  return {
    code: meta.code,
    seat,
    phase: s.phase,
    round: s.round,
    paused: s.paused,
    canEndGame:
      s.graceExpired && s.connected[seat] && !s.connected[opp] &&
      s.phase !== 'LOBBY' && s.phase !== 'GAME_SUMMARY',
    closed: s.closed,
    you: {
      seat,
      name: meta.players[seat]?.name ?? '',
      hand: [...s.hands[seat]].sort((a, b) => sortKey(a) - sortKey(b)),
      selection: s.selections[seat] ?? null,
      tally: s.tallies[seat],
      sessionTally: s.sessionTallies[seat],
      reshuffleUsed: s.reshuffleUsed[seat],
      readyLobby: s.readyLobby[seat],
      readyWindow: s.readyWindow[seat],
      playAgain: s.playAgain[seat],
      owed: mine ? { drink: mine.drink, reason: mine.reason, confirmed: mine.confirmed } : null,
    },
    opponent: {
      present: s.seated[opp],
      connected: s.connected[opp],
      name: meta.players[opp]?.name ?? null,
      handCount: s.hands[opp].length,
      lockedIn: !!s.selections[opp],
      tally: s.tallies[opp],
      sessionTally: s.sessionTallies[opp],
      reshuffleUsed: s.reshuffleUsed[opp],
      readyLobby: s.readyLobby[opp],
      readyWindow: s.readyWindow[opp],
      playAgain: s.playAgain[opp],
      owed: theirs ? { drink: theirs.drink, confirmed: theirs.confirmed } : null,
    },
    houseCard: s.houseCard, // round 7: null until both locked, by engine construction
    jokerFlip: s.jokerFlip,
    reveal: s.reveal, // null until both selections are locked
    deadlines: {
      selection: s.deadlines.selection,
      drinkAuto: s.deadlines.drinkAuto,
      grace: s.deadlines.grace,
    },
  };
}

function sortKey(c: Card): number {
  return c.kind === 'joker' ? 99 : c.rank;
}
