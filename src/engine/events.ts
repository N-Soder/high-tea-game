import type { Card, Seat } from './cards';

export type EngineEvent =
  | { type: 'player_joined'; seat: Seat }
  | { type: 'player_connected'; seat: Seat }
  | { type: 'player_disconnected'; seat: Seat }
  | { type: 'player_ready_lobby'; seat: Seat }
  | { type: 'deal'; deck: Card[] }
  | { type: 'reshuffle_request'; seat: Seat }
  | { type: 'player_ready_window'; seat: Seat }
  | { type: 'select_card'; seat: Seat; cardId: string }
  | { type: 'selection_timeout'; autoPicks: Partial<Record<Seat, string>> }
  | { type: 'drink_done'; seat: Seat }
  | { type: 'drink_timeout' }
  | { type: 'play_again'; seat: Seat }
  | { type: 'leave'; seat: Seat }
  | { type: 'end_game'; seat: Seat }
  | { type: 'grace_expired' }
  | { type: 'room_expired' };
