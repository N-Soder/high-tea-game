import type { Seat } from '../engine/cards';
import type { Snapshot } from '../engine/view';

// Client -> server over the WebSocket.
export type Intent =
  | { t: 'ready' } // lobby or reshuffle window; resolved by current phase
  | { t: 'reshuffle' }
  | { t: 'select_card'; cardId: string }
  | { t: 'drink_done' }
  | { t: 'play_again' }
  | { t: 'leave' }
  | { t: 'end_game' };

// Server -> client. Full snapshot on every accepted change; errors only for malformed frames.
// `retired` precedes close code 4001: the client's close event can lag the close by ~10s.
export type ServerMsg =
  | { t: 'snapshot'; snap: Snapshot }
  | { t: 'retired' }
  | { t: 'error'; code: 'bad_message' };

// REST bodies.
export interface CreateRoomRequest { name: string }
export interface JoinRoomRequest { name: string }
export interface RoomCredentials { code: string; token: string; seat: Seat }
export interface ApiError { error: 'not_found' | 'room_full' | 'bad_request' | 'bad_token' | 'rate_limited' | 'unavailable' }
