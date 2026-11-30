# Architecture

[`GAME-SPEC.md`](GAME-SPEC.md) is the source of truth for gameplay. This document covers how it is built. Code comments cite the game spec as `SPEC §n`.

## 1. Overview

```
Player A ──WS──▶                         ┌──────────────────────────┐
                 one Worker ──idFromName▶ │ RoomDO "KM7T" (per room) │
Player B ──WS──▶ (static assets + API)    │  engine state ⇄ storage  │
                                          │  sockets, one alarm      │
                                          └──────────────────────────┘
```

Clients render snapshots and send intents. The room's Durable Object validates each intent, runs the pure engine, persists, re-arms its alarm and broadcasts a filtered snapshot to each player. There is no database and no second service.

The rules site in `site/` is a separate assets-only Worker. `site/www-redirect/` is a tiny Worker that redirects `www` to the apex domain.

## 2. Modules

| Path | Role |
|---|---|
| `src/engine/` | The rules as a pure reducer, `step(state, event, now)`. No I/O, clock, randomness or Cloudflare imports. |
| `src/engine/view.ts` | `viewFor(seat, state, meta)`, the only path from engine state to a client. |
| `src/protocol/` | Wire types and player-facing copy, shared by worker and client. |
| `src/worker/` | Router, room codes, input validation and `RoomDO`. |
| `src/client/` | React SPA. Computes nothing about the game. |

**Engine purity.** Time arrives as `now`. Randomness arrives inside events (`deal.deck`, `selection_timeout.autoPicks`), supplied by `RoomDO` from a crypto RNG and by tests from constructed decks. `cryptoRng` lives next to `shuffle` but is only called from worker code.

**No-ops.** An illegal or mistimed event returns the original state reference. `RoomDO` uses that to skip persisting and broadcasting, and tests rely on it.

**Phases.** Only `LOBBY`, `DEALING`, `RESHUFFLE_WINDOW`, `ROUND_SELECT`, `ROUND_DRINKS` and `GAME_SUMMARY` are stored. House flips and reveals are instantaneous and ride along in snapshots as `houseCard`, `reveal` and `jokerFlip`; the client stages the theatre.

## 3. HTTP and WebSocket API

| Request | Result |
|---|---|
| `POST /api/rooms` `{name}` | `{code, token, seat}` |
| `POST /api/rooms/:code/join` `{name}` | `{code, token, seat}`, or 409 `room_full`, 404 `not_found` |
| `GET /api/rooms/:code` | 200 if the room is live, else 404. Lets clients retire stale credentials. |
| `GET /api/rooms/:code/ws?token=…` | WebSocket upgrade, or 403 `bad_token` |
| `GET /api/health` | `{ok: true}` |

Message types are in `src/protocol/messages.ts`. Every snapshot is complete, so reconnecting means connecting and rendering whatever arrives; there is no event replay. Close codes: `4000` the room ended (`left` or `expired`), `4001` the seat connected elsewhere (preceded by a `retired` message, because the close event itself can arrive about ten seconds late).

## 4. RoomDO

- **Hibernation.** Sockets use the WebSocket Hibernation API, and pings are auto-answered without waking the object. Storage is authoritative and memory is a cache: assume the object dies between any two events.
- **Storage.** Two keys: `meta` (code, names, tokens) and `state` (the engine state), written after every accepted event.
- **Seats.** A token is 128 bits of crypto randomness, issued at create or join. Each socket carries its token, and it is re-checked on every frame because room codes are reused after a room dies.
- **Lifecycle.** A room is wiped when either player leaves, or ten minutes after the last connection.

## 5. Timers

`state.deadlines` holds absolute epoch-ms values, and the single alarm is set to the earliest. The handler dispatches everything past due, then re-arms, so late or coalesced alarms are harmless.

| Deadline | Duration | On fire |
|---|---|---|
| `selection` | 45 s | auto-plays a random card for each unlocked seat |
| `drinkAuto` | 60 s | confirms all outstanding drinks |
| `grace` | 3 min from the absent player's drop | the waiting player may end the game |
| `emptyRoom` | 10 min | the room is destroyed |

A detected disconnect mid-game pauses: `selection` and `drinkAuto` are cleared, and both re-arm at full duration on return. An undetected drop changes nothing, and the timers keep the game moving.

## 6. Security model

- **Anti-cheat.** The server shuffles and evaluates. `viewFor` never includes the deck, discards, the opponent's hand, or an unrevealed selection. In round 7 the house card is absent from every payload until both cards are locked. The fuzzer serialises both players' snapshots after every transition and scans them for forbidden card ids.
- **Input limits.** Bodies over 4 KiB and frames over 1 KiB are refused. Names are capped at 24 code points and stripped of control and bidi-override characters.
- **Rate limits.** Room creation and lookups are limited per IP through Workers rate-limiting bindings. A four-character code is a convenience, not a secret: anyone who has it can take the free second seat.
- **Headers.** `public/_headers` and `site/public/_headers` set a strict CSP and related headers.
- **`TEST_MODE`.** When `"1"`, the creator may choose timer durations. Integration tests use it; it must stay empty in production.

## 7. Implementation rulings

1. A redeal clears both players' Ready: you must confirm a hand you have actually seen.
2. The newest connection for a token wins, and the older socket is closed.
3. Games and rematches start only when both players have agreed and both are connected.
4. `end_game` is legal only for the remaining player once the absent player's grace has expired.
5. Reshuffle shots are confirmed before the redeal. A second request before then joins the same batch.
6. A collision with a live room code silently regenerates the code.

## 8. Tests

| Layer | Where |
|---|---|
| Outcome vectors (spec §11) and reducer flows | `test/*.test.ts` |
| Worked example (spec §10), row for row | `test/transcript.test.ts` |
| Invariants (spec §12) over 300 seeded sessions | `test/fuzz.test.ts` |
| Full games, eviction, alarms and hostile input in workerd | `test/integration/` |
