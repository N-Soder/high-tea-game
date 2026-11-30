# High Tea — Web Game Spec

A two-player online version of Classic High Tea (highteagame.com). No accounts. One player creates a room, shares a code, the other joins. The app is the referee for people drinking together in person or on a call: it runs the cards and tells players when to sip or shot. It never declares a winner, it just keeps the tally.

This doc is the source of truth for gameplay. The table-top rules it is based on are at [highteagame.com](https://highteagame.com/).

---

## 1. Core rules (locked decisions)

| Decision | Ruling |
|---|---|
| Variant | Classic only for v1. Thai Tea (Uno deck) is v2. |
| Deck | Standard 52 cards plus 2 jokers = 54 cards. |
| Ranks | 2 (low) through Ace (high): 2,3,4,5,6,7,8,9,10,J,Q,K,A. |
| Suits | Irrelevant to all game logic. Display only. Only rank matters, everywhere. |
| Hand size | 7 cards each, dealt once. Hands are never replenished. |
| Game length | Exactly 7 playing rounds (one per card in hand). Then the summary screen. |
| Winner | None. The game ends with a per-player tally of shots and sips. |
| Drink cap | Hard maximum of ONE drink (sip or shot) per player per drink event. A playing round is one event; a joker house interlude (rounds 2-6) is its own separate event. |
| Round 1 | House card must be 2-10. Joker/face/Ace flips are discarded penalty-free and reflipped (section 4, step 1). |
| Round 7 | House card is revealed AFTER both cards are played, not before (section 4b). |
| Drinking | Real drinking. The app prompts "Take a shot" / "Take a sip" and the drinking player(s) tap Done to continue. |

## 2. Setup

1. Both players in room, both tap Ready on the lobby screen.
2. Server shuffles the 54-card deck, deals 7 cards to each player. Remaining 40 cards form the face-down draw pile.
3. Reshuffle window opens (section 3).
4. Round 1 begins.

## 3. Reshuffle window

Before the first house card is revealed, each player sees their own hand and two buttons: Reshuffle and Ready.

- Reshuffle costs the requesting player one shot (prompted and logged to their tally immediately).
- On reshuffle: both hands and the deck are collected, reshuffled, and redealt (7 each again).
- Each player may reshuffle at most once per game. After using it, their Reshuffle button is disabled.
- Because a reshuffle redeals both hands, the other player's reshuffle right is unaffected: they may still use their own afterwards.
- When both players have tapped Ready, the window closes permanently and round 1 starts. No reshuffles mid-game.
- The reshuffle shot is prompted and Done-confirmed before the redeal happens.
- If both players tap Reshuffle at effectively the same time: both log a shot, then a single fresh redeal happens (not two sequential redeals). Both players' reshuffle rights are then spent.

Reshuffle shots count in the final tally but do not consume a round.

## 4. Round flow

Rounds 1 to 6 follow the flow below. Round 7 is different and has its own subsection (4b). Round 1 has a special house card rule, in step 1.

1. **House card.** Server flips the top card of the draw pile face up.
   - **Round 1 softener:** the first round's house card must be a number card (2 through 10). If the flip is a Joker, J, Q, K, or A, it is discarded penalty-free and the server flips again until a number card appears. No drinks are ever triggered by these discards, including jokers: the normal joker-house rule does NOT fire during round 1 softening. Applies to every fresh game, including rematches. Rounds 2 onward have no restriction.
   - Rounds 2 to 6, if the flip is a joker: both players take a shot (drink prompt, both confirm Done). The joker is discarded and a new house card is flipped. No cards are played against a joker house card, and it does NOT consume one of the 7 rounds. Repeat if the next card is also a joker.
2. **Selection.** Each player secretly picks one card from their hand. The opponent sees only that you have/haven't locked in, never which card. A 45-second timer runs; on expiry a random card is auto-played from that player's hand. An auto-played card is treated identically to a chosen card in every way.
3. **Reveal.** Both cards are revealed simultaneously (only after both are locked in).
4. **Outcome.** Evaluate in this order, first match wins, exactly one applies:

   | # | Condition | Result |
   |---|---|---|
   | 1 | Either played card is a joker (or both) | Both players take a shot. Nothing else is evaluated. |
   | 2 | Both cards are the same rank | Both players take a shot. House card is ignored. |
   | 3 | Otherwise | Lower rank loses the round. Loser's card ≥ house card rank → loser takes a **sip**. Loser's card < house card rank → loser takes a **shot**. The other player drinks nothing. |

5. **Drink confirmation.** Player(s) owing a drink see the prompt ("Take a shot" / "Take a sip") and tap Done. The round does not advance until every owed drink is confirmed. Non-drinking player sees a waiting state. If a drinker hasn't tapped Done after 60 seconds, it auto-confirms and play continues (drinking is honour-system anyway); the waiting player sees the countdown.
6. **Cleanup.** Played cards and the house card go to the discard pile. Tally updates. Next round.

Notes on outcome row 1: a hand-played joker DOES consume the round (both players are down a card), and the one-drink cap means the rank comparison and house card are moot for that round. Both players simply log one shot. Row 2 same logic: the penalty shot is the entire outcome.

**Ruling on the drink cap and joker house cards:** the one-drink-per-round cap applies per drink event, and a joker house card is its own event, separate from the playing round that follows it. So a player can shot on a joker house card and then drink again moments later for losing the round played against the replacement house card. That is two events, not one round with two drinks. (This is a deliberate ruling.)

**Deck safety:** the draw pile starts at 40 cards and the game needs at most 25 draws in the absolute worst case (round 1 could burn every J/Q/K/A/joker in the pile before finding a number card, plus 5 house cards with up to 2 joker interludes in rounds 2 to 6, plus 1 in round 7). The draw pile can never run out. No reshuffle-the-discards logic is needed, and implementing any is a bug.

### 4b. Round 7 (final round) — rotated order

The final round works differently: the house card is revealed AFTER the cards are played, not before. Each player holds exactly one card so the pick changes nothing, but the play still happens the same way for the ritual of it.

1. **No house card is flipped first.**
2. **Selection and reveal.** Both players lock in their last card (same lock-in tap, same 45-second timer, same simultaneous reveal as any round, even though there's no real choice or secrecy value).
3. **House card.** Only now is the house card flipped.
4. **Resolution, in this order, first match applies:**

   | # | Condition | Result |
   |---|---|---|
   | 1 | Either played card is a joker, or both cards are the same rank | Both players take a shot. The outcome was already determined before the house flip, so the house card is flipped for ritual only and has ZERO effect, even if it is a joker (no extra drinks stack). |
   | 2 | The house flip is a joker | Both players take a shot and that is the entire final outcome. No replacement card is flipped, the round's loser drinks nothing extra, the game ends on the joker. |
   | 3 | Otherwise | Normal comparison: lower rank loses, loser's card ≥ house → sip, < house → shot. |

5. Drinks confirmed, then straight to the game summary.

## 5. End of game

After round 7, the summary screen shows each player's tally for this game (e.g. "Nick: 2 shots, 3 sips · James: 4 shots, 1 sip") plus a cumulative session tally across rematches. No winner is declared.

Both players see a Play Again button. When both tap it, a fresh game starts in the same room: new shuffle, new deal, reshuffle rights restored, reshuffle window opens again. If one player leaves instead, the other is told and returned to the home screen.

## 6. Server state machine

The server (one Durable Object per room) is the single authority. Clients render state and send intents; they never compute outcomes and never see the deck, the opponent's hand, or the opponent's selected card before reveal.

Conceptual states (`ROUND_HOUSE`, `ROUND_REVEAL` and `FINAL_HOUSE` resolve instantly on the server, so they are never stored as phases):

```
LOBBY            waiting for 2 players + both Ready
DEALING          shuffle + deal (instant, server-side)
RESHUFFLE_WINDOW each player: may reshuffle once, must Ready
ROUND_HOUSE      flip house card (round 1: burn non-number flips penalty-free;
                 rounds 2-6: joker triggers a drinks interlude; round 7: state skipped)
ROUND_SELECT     both players choosing, 45s timer
ROUND_REVEAL     broadcast both cards (+ outcome in rounds 1-6)
FINAL_HOUSE      round 7 only: flip house card after reveal, resolve per §4b
ROUND_DRINKS     waiting for Done from each owed drink
GAME_SUMMARY     tallies + Play Again
```

Transitions worth spelling out:

- Rounds 2-6, ROUND_HOUSE with joker → ROUND_DRINKS (both owe shot) → back to ROUND_HOUSE.
- Round 7: ROUND_SELECT → ROUND_REVEAL → FINAL_HOUSE → ROUND_DRINKS → GAME_SUMMARY.
- ROUND_DRINKS → ROUND_SELECT of next round (rounds 1-6), or GAME_SUMMARY after round 7.
- GAME_SUMMARY with both Play Again → DEALING.

Client intents: `create_room`, `join_room(code, name)`, `ready`, `reshuffle`, `select_card(cardId)`, `drink_done`, `play_again`, `leave`, `end_game` (legal only for the remaining player after the 3-minute reconnect grace expires; ends the game to the summary with current tallies).

Server events: full room-state snapshot on every change (filtered per player: your own hand only, opponent hand count only, selections hidden until reveal). Snapshots make reconnection trivial: rejoin, receive snapshot, render.

## 7. Rooms, identity, disconnects

- Room codes: 4 characters from an unambiguous alphabet (no 0/O/1/I/L), e.g. `KM7T`. Joinable via code entry or share link (`/join/KM7T`).
- Identity: display name typed on join (no account). Server issues a random player token, stored in localStorage, used to reclaim your seat on reconnect.
- Room capacity: exactly 2. Third joiner gets a friendly "room is full".
- Disconnect mid-game: game pauses, opponent sees "waiting for X to reconnect". While paused no gameplay timers run — the 45s selection timer AND the 60s drink auto-confirm both freeze — but the still-connected player's intents are processed normally (the server would accept a card lock or a drink confirmation; the v1 client covers the table with a waiting screen instead). A game (or rematch) only starts while both players are connected; a Ready or Play Again given before a drop still counts on return. The 3 minutes are measured from when the absent player dropped. Reconnect within 3 minutes resumes exactly where it left off, with any active timers re-armed at full duration (45s / 60s). After 3 minutes the remaining player may end the game via `end_game` (straight to summary with current tallies) or keep waiting.
- Empty rooms are destroyed after 10 minutes of no connections. No persistence needed beyond the live room.

## 8. UI screens (minimal and clean)

Function over style for v1. Plain, readable, mobile-first (people will play this on phones at a table). Visual identity (palette, fonts, card/felt styling) follows [`DESIGN-LANGUAGE.md`](DESIGN-LANGUAGE.md) — the "playing card on a felt table" system shared with highteagame.com.

1. **Home.** Title, one-line tagline ("Two players, seven rounds & everyone's a winner."), a link to the official rules at highteagame.com, name input (no placeholder name), Create Room and Join Room (code field). "Enjoy responsibly" footer.
2. **Lobby.** Big room code + copyable share link, both player names as they arrive, Ready button.
3. **Reshuffle window.** Your 7 cards, Reshuffle (with "costs you a shot" warning + confirm) and Ready buttons, opponent status.
4. **Table.** A "table strip" panel sits above the play area: a decorative face-down deck stack with the house card face up beside it, labelled HOUSE and ringed in the accent colour so it never reads as a played card. Round counter (e.g. "Round 3 of 7"), your hand as tappable cards along the bottom, opponent's card shown face-down until reveal, both tallies always visible, selection timer. **No card history:** once a round is cleaned up, its cards are gone from the UI. Remembering what's been played is part of the skill, exactly as in real life where you'd have to watch the pile. The discard pile is not inspectable.
5. **Reveal + drink prompt.** Both cards flip, outcome text in plain words ("James played lower and it's under the house card. James takes a shot."), Done button for whoever owes a drink.
6. **Summary.** Both tallies for the game, cumulative session tally, Play Again.

No sound, no chat, no animation polish requirements for v1. A basic card-flip transition is nice to have, nothing more.

## 9. Architecture

Cloudflare for everything, one deployable for the game. The full technical design lives in [`ARCHITECTURE.md`](ARCHITECTURE.md).

- **One Cloudflare Worker serves everything:** the SPA (React + Vite, shipped as Workers static assets with SPA-fallback routing) and the WebSocket/API backend, on the same origin. No Cloudflare Pages, no CORS, one `wrangler deploy`.
- **Backend:** one **Durable Object per room**, the sole authority. Uses the WebSocket Hibernation API so idle rooms cost nothing — therefore authoritative state (deck, hands, tallies, state machine) is persisted to the DO's built-in storage after every transition and restored on wake; in-process memory is only a cache. All timers (45s selection, 60s drink auto-confirm, 3-min reconnect grace, 10-min empty-room TTL) are DO alarms multiplexed through a stored deadlines table — never `setTimeout`, which does not survive hibernation. Clients receive absolute deadline timestamps, not durations.
- **Database: none.** DO built-in storage is part of the object, not a separate database; rooms remain ephemeral. No D1/KV for v1. If session history is ever wanted, add D1 later.
- **Room codes** map to DO instances via `idFromName(code)`. On the rare collision with a live room, the server silently regenerates the code.
- **Anti-cheat by construction:** all shuffles server-side (crypto RNG), clients receive only their own hand, reveals only after both selections are locked. The per-player snapshot filter is the single enforcement point and is tested at the wire level (invariant 10).
- Deploy: see Deployment in the README. Free plan covers this workload; Durable Objects are free-plan on the SQLite storage backend, which is exactly the flavour used here.

## 10. Worked example game

A complete game demonstrating every mechanic. Suits omitted because they never matter. Implementers: if your engine can't reproduce this transcript from the same shuffle, something is wrong.

Players: Nick and James. Initial deal happens, then in the reshuffle window James doesn't like his hand and taps Reshuffle. He confirms, logs 1 shot, and both hands and the deck are redealt. Post-reshuffle hands: Nick has Q J 9 5 3 2 2, James has A K 10 8 5 4 Joker. Both tap Ready.

| Round | House | Nick plays | James plays | Outcome | Running tally (shots/sips) |
|---|---|---|---|---|---|
| 1 | 8 (first flip was a K: round 1 softener, discarded penalty-free, reflipped) | 9 | 4 | James lower, 4 < 8 → James shot | N 0/0 · J 2/0 |
| 2 | 3 | J | 8 | James lower, 8 ≥ 3 → James sip | N 0/0 · J 2/1 |
| — | **Joker** | — | — | House joker: both shot, no cards played, round not consumed, new house flipped | N 1/0 · J 3/1 |
| 3 | 10 | Q | A | Nick lower, Q ≥ 10 → Nick sip | N 1/1 · J 3/1 |
| 4 | 6 | 5 | 5 | Same rank → both shot, house ignored | N 2/1 · J 4/1 |
| 5 | K | 2 | Joker | Joker played → both shot, nothing else evaluated (Nick's 2 vs K never matters) | N 3/1 · J 5/1 |
| 6 | 4 | 3 (timer expired, auto-played) | 10 | Nick lower, 3 < 4 → Nick shot | N 4/1 · J 5/1 |
| 7 | 9 (flipped AFTER the plays, per §4b) | 2 (last card, forced) | K (last card, forced) | Cards revealed first, then house: Nick lower, 2 < 9 → Nick shot | N 5/1 · J 5/1 |

Summary screen: "Nick: 5 shots, 1 sip · James: 5 shots, 1 sip". No winner declared. Both tap Play Again for a fresh game in the same room, reshuffle rights restored.

## 11. Outcome test vectors

Every row is an assertable unit test for the outcome function. P1/P2 are the played cards; house is the current house card.

| # | House | P1 | P2 | Expected |
|---|---|---|---|---|
| 1 | 8 | A | 3 | P2 loses, 3 < 8 → P2 shot |
| 2 | 8 | 9 | 8 | P2 loses, 8 ≥ 8 → P2 **sip** (equal to house is a sip, not a shot) |
| 3 | 2 | 3 | A | P1 loses, 3 ≥ 2 → P1 sip |
| 4 | A | K | Q | P2 loses, Q < A → P2 shot (nothing beats an Ace house except an Ace, which would tie) |
| 5 | 2 | 5 | 2 | P2 loses, 2 ≥ 2 → P2 sip |
| 6 | 5 | 7 | 7 | Same rank → both shot, house never consulted |
| 7 | 5 | A | A | Same rank → both shot (applies to every rank including Ace) |
| 8 | 9 | Joker | K | Both shot, no loser, no house comparison |
| 9 | 9 | Joker | Joker | Both shot (rows 8 and 9 must produce identical drink outcomes) |
| 10 | flip = Joker (rounds 2-6 only) | — | — | Both shot, joker discarded, new house flipped, round counter unchanged, hand sizes unchanged |
| 11 | 4 | 3 (auto-played on timeout) | 10 | Identical handling to a chosen card: P1 loses, 3 < 4 → P1 shot |
| 12 | J | 10 | J | P1 loses, 10 < J → P1 shot (rank order is 2..10, J, Q, K, A) |
| 13 | R1 first flip = Q | — | — | Round 1 softener: discard penalty-free, reflip. House becomes the next number card. No drinks, no round consumed. |
| 14 | R1 first flip = Joker | — | — | Same as #13: discarded penalty-free, NO shots (joker-house rule does not fire in round 1 softening), reflip. |
| 15 | R1 flips = K, Joker, A, then 6 | — | — | All three discarded penalty-free in sequence, house is 6, zero drinks logged. |
| 16 | R7: flip 7 after plays | A | 2 | House revealed only after both cards: P2 loses, 2 < 7 → P2 shot. Assert the house card was not in any client payload before both reveals. |
| 17 | R7: flip Joker after plays | 10 | 4 | Both shot, entire final outcome. No replacement flip, P2 drinks nothing extra for losing, game ends. |
| 18 | R7: flip anything (even Joker) after plays | 5 | 5 | Same rank → both shot before the flip matters. House flipped for ritual only, ZERO effect regardless of what it is. Exactly one shot each. |
| 19 | R7: flip 9 after plays | Joker | K | Joker played → both shot. Ritual house flip has zero effect. Exactly one shot each. |

## 12. Invariants (always true, test them)

1. A player never drinks more than once per drink event (a playing round is one event; each joker house interlude in rounds 2-6 is its own separate event). In round 7 there is exactly one drink event total, never two.
2. A game has exactly 7 playing rounds. Joker house cards and round 1 softener discards never change that count.
3. Hand sizes: both players always hold the same number of cards as each other, decreasing 7→0 by exactly one per playing round. (A card locked in for the current round still counts as held: it is in play, not yet discarded.)
4. Total cards are conserved: hands + draw pile + discards + cards in play = 54 at every moment.
5. The draw pile never runs out (max 25 draws from 40, worst case).
5a. The round 1 effective house card is always rank 2-10, in every game including rematches.
5b. In round 7, the house card is never revealed (or sent to any client) before both played cards are revealed. In rounds 1-6, it is always revealed before selection begins.
5c. Joker house drink interludes can only occur in rounds 2-6: never in round 1 (softener discards them penalty-free) and never in round 7 (a joker house flip there is the final outcome itself, not an interlude).
6. Tallies only ever increase, and only by exactly one drink per player per event. (Per-game tallies: they reset to zero on a rematch's fresh deal. The cumulative session tally only ever increases.)
7. A revealed selection can never change, and no selection is revealed before both are locked.
8. The winner of a round never drinks (jokers and ties have no winner, so this never conflicts).
9. Reshuffle is possible only in the reshuffle window and at most once per player per game.
10. Every random draw and shuffle happens server-side. The client never receives the deck, the opponent's hand, or the opponent's unrevealed selection in any payload (check the wire, not just the UI).
11. After any reconnection, the resumed state is identical to the pre-disconnect state except the selection timer, which resets.

## 13. Out of scope for v1

Thai Tea variant, spectators, more than 2 players, accounts, game history, chat/emotes, sounds, AI/solo opponent, native apps. All listed so nobody builds them by accident.
