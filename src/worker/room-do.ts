import { DurableObject } from 'cloudflare:workers';
import type { Seat } from '../engine/cards';
import { buildDeck, SEATS } from '../engine/cards';
import { createState, step, type EngineState, type Timings } from '../engine/engine';
import type { EngineEvent } from '../engine/events';
import { cryptoRng, shuffle } from '../engine/shuffle';
import { viewFor, type RoomMeta } from '../engine/view';
import type { ApiError, Intent, RoomCredentials, ServerMsg } from '../protocol/messages';
import { cleanName, MAX_FRAME_CHARS, readJsonBody, TOKEN_PATTERN } from './input';

// Bump when the stored shape changes: rooms are ephemeral, so older ones simply read as gone.
const SCHEMA_VERSION = 2;

interface Meta extends RoomMeta {
  schemaVersion: number;
  createdAt: number;
  tokens: Record<string, Seat>;
}

interface Attachment { seat: Seat; token: string }

interface Cache { meta: Meta; state: EngineState }

const err = (error: ApiError['error'], status: number) =>
  Response.json({ error } satisfies ApiError, { status });

export class RoomDO extends DurableObject<Env> {
  // Public (not #private) ONLY so the integration test can null it to simulate eviction.
  cache: Cache | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keepalive pings answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private async load(): Promise<Cache | null> {
    if (this.cache) return this.cache;
    const [meta, state] = await Promise.all([
      this.ctx.storage.get<Meta>('meta'),
      this.ctx.storage.get<EngineState>('state'),
    ]);
    if (!meta || !state || meta.schemaVersion !== SCHEMA_VERSION) return null;
    // ??= so two interleaved loads can never end up holding different objects.
    this.cache ??= { meta, state };
    return this.cache;
  }

  // Own-property lookup on a shape-checked token. A bare `tokens[token]` would resolve
  // inherited keys such as "__proto__" to a truthy non-seat.
  private seatFor(meta: Meta, token: string | null): Seat | null {
    if (!token || !TOKEN_PATTERN.test(token) || !Object.hasOwn(meta.tokens, token)) return null;
    return meta.tokens[token];
  }

  // Room codes are reused after a room dies, so a lingering socket from the previous room
  // must never act on the new one: re-check its token against the current meta.
  private seatOf(ws: WebSocket, meta: Meta): Seat | null {
    const att = ws.deserializeAttachment() as Partial<Attachment> | null;
    return att ? this.seatFor(meta, att.token ?? null) : null;
  }

  // ---- HTTP: create / join / ws upgrade -------------------------------------------------

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/api/rooms') return this.create(request, url);
    if (request.method === 'POST' && url.pathname.endsWith('/join')) return this.join(request);
    if (request.method === 'GET' && url.pathname.endsWith('/ws')) return this.upgrade(request, url);
    if (request.method === 'GET') {
      // Existence probe: lets clients retire stale rejoin credentials without
      // grinding through doomed WebSocket retries. Reveals nothing but liveness.
      return (await this.load()) ? Response.json({ ok: true }) : err('not_found', 404);
    }
    return err('bad_request', 400);
  }

  private async create(request: Request, url: URL): Promise<Response> {
    const read = await readJsonBody(request);
    if (!read.ok) return err('bad_request', read.status);
    const name = cleanName(read.body.name);
    const code = url.searchParams.get('code') ?? '';
    if (await this.load()) return err('bad_request', 409); // live room: router regenerates the code
    if (!code || !name) return err('bad_request', 400);
    const timings = this.env.TEST_MODE === '1' ? (read.body.timings as Partial<Timings> | undefined) : undefined; // test-only knob
    const token = newToken();
    const meta: Meta = {
      schemaVersion: SCHEMA_VERSION,
      code,
      createdAt: Date.now(),
      players: { A: { name } },
      tokens: { [token]: 'A' },
    };
    let state = createState(timings);
    state = step(state, { type: 'player_joined', seat: 'A' }, Date.now());
    this.cache = { meta, state };
    await this.ctx.storage.put({ meta, state });
    return Response.json({ code, token, seat: 'A' } satisfies RoomCredentials);
  }

  private async join(request: Request): Promise<Response> {
    const read = await readJsonBody(request);
    if (!read.ok) return err('bad_request', read.status);
    const name = cleanName(read.body.name);
    if (!name) return err('bad_request', 400);
    const loaded = await this.load();
    if (!loaded) return err('not_found', 404);
    const { meta } = loaded;
    if (meta.players.B) return err('room_full', 409); // SPEC §7: friendly "room is full"
    const token = newToken();
    meta.players.B = { name };
    meta.tokens[token] = 'B';
    loaded.state = step(loaded.state, { type: 'player_joined', seat: 'B' }, Date.now());
    await this.ctx.storage.put({ meta, state: loaded.state }); // atomic: seat + token + state together
    await this.armAlarm(loaded.state);
    for (const seat of SEATS) {
      for (const sock of this.ctx.getWebSockets(seat)) this.sendSnapshot(sock, seat);
    }
    return Response.json({ code: meta.code, token, seat: 'B' } satisfies RoomCredentials);
  }

  // Named `upgrade`, not `connect`: the DurableObject base class declares a
  // `connect?(socket)` hook (Cloudflare sockets), and a same-named member must
  // stay assignable to it.
  private async upgrade(request: Request, url: URL): Promise<Response> {
    const loaded = await this.load();
    if (!loaded) return err('not_found', 404);
    if (request.headers.get('Upgrade') !== 'websocket') return err('bad_request', 426);
    const token = url.searchParams.get('token');
    const seat = this.seatFor(loaded.meta, token);
    if (!token || !seat) return err('bad_token', 403);
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    // Newest connection wins (ARCHITECTURE.md §7): retire any older socket for this seat.
    for (const old of this.ctx.getWebSockets(seat)) {
      try {
        old.send(JSON.stringify({ t: 'retired' } satisfies ServerMsg));
        old.close(4001, 'connected_elsewhere');
      } catch { /* already closing */ }
    }
    this.ctx.acceptWebSocket(server, [seat]);
    server.serializeAttachment({ seat, token } satisfies Attachment);
    await this.dispatch({ type: 'player_connected', seat });
    // player_connected may be a no-op (e.g. fast reconnect before the close event) — the
    // dispatch then skips its broadcast, so always send this socket a fresh snapshot.
    this.sendSnapshot(server, seat);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- WebSocket handlers (hibernation API) ----------------------------------------------

  async webSocketMessage(ws: WebSocket, message: ArrayBuffer | string): Promise<void> {
    const loaded = await this.load();
    if (!loaded) return;
    const seat = this.seatOf(ws, loaded.meta);
    if (!seat) return;
    if (typeof message !== 'string' || message.length > MAX_FRAME_CHARS) {
      ws.send(JSON.stringify({ t: 'error', code: 'bad_message' } satisfies ServerMsg));
      return;
    }
    let intent: Intent;
    try {
      intent = JSON.parse(message) as Intent;
    } catch {
      ws.send(JSON.stringify({ t: 'error', code: 'bad_message' } satisfies ServerMsg));
      return;
    }
    if (typeof intent !== 'object' || intent === null || typeof (intent as { t?: unknown }).t !== 'string') {
      ws.send(JSON.stringify({ t: 'error', code: 'bad_message' } satisfies ServerMsg));
      return;
    }
    const ev = toEvent(intent, seat, loaded.state);
    if (ev) await this.dispatch(ev);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const loaded = await this.load();
    if (!loaded) return;
    const seat = this.seatOf(ws, loaded.meta);
    if (!seat) return;
    // Newest-wins: only a close of the CURRENT socket disconnects the seat.
    const stillOpen = this.ctx.getWebSockets(seat).some(
      (other) => other !== ws && other.readyState === WebSocket.READY_STATE_OPEN,
    );
    if (!stillOpen) await this.dispatch({ type: 'player_disconnected', seat });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  // ---- Alarm: one timer, many deadlines --------------------------------------------------

  async alarm(): Promise<void> {
    const loaded = await this.load();
    if (!loaded) return;
    const now = Date.now();
    const due: EngineEvent[] = [];
    const d = loaded.state.deadlines;
    if (d.selection !== null && d.selection <= now) {
      const autoPicks: Partial<Record<Seat, string>> = {};
      for (const seat of SEATS) {
        const hand = loaded.state.hands[seat];
        if (!loaded.state.selections[seat] && hand.length > 0) {
          autoPicks[seat] = hand[Math.floor(cryptoRng() * hand.length)].id;
        }
      }
      due.push({ type: 'selection_timeout', autoPicks });
    }
    if (d.drinkAuto !== null && d.drinkAuto <= now) due.push({ type: 'drink_timeout' });
    if (d.grace !== null && d.grace <= now) due.push({ type: 'grace_expired' });
    if (d.emptyRoom !== null && d.emptyRoom <= now) due.push({ type: 'room_expired' });
    for (const ev of due) await this.dispatch(ev);
    if (this.cache) await this.armAlarm(this.cache.state); // idempotent; robust even if every due event no-opped
  }

  // ---- The pump: engine -> storage -> alarm -> broadcast ----------------------------------

  private async dispatch(ev: EngineEvent): Promise<void> {
    const loaded = await this.load();
    if (!loaded) return;
    let next = step(loaded.state, ev, Date.now());
    if (next === loaded.state) return; // rejected no-op: nothing changed, nothing to say
    // DEALING is the engine asking the host for randomness.
    while (next.phase === 'DEALING' && !next.closed) {
      next = step(next, { type: 'deal', deck: shuffle(buildDeck(), cryptoRng) }, Date.now());
    }
    loaded.state = next;
    await this.ctx.storage.put('state', next);
    await this.armAlarm(next);
    for (const seat of SEATS) {
      for (const sock of this.ctx.getWebSockets(seat)) this.sendSnapshot(sock, seat);
    }
    if (next.closed) {
      for (const sock of this.ctx.getWebSockets()) sock.close(4000, next.closed);
      this.cache = null;
      await this.ctx.storage.deleteAll(); // alarm already cleared: a closed state has no deadlines
    }
  }

  private async armAlarm(state: EngineState): Promise<void> {
    const times = Object.values(state.deadlines).filter((t): t is number => t !== null);
    if (times.length === 0) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.min(...times));
  }

  private sendSnapshot(sock: WebSocket, seat: Seat): void {
    if (!this.cache) return;
    const msg: ServerMsg = { t: 'snapshot', snap: viewFor(seat, this.cache.state, this.cache.meta) };
    try {
      sock.send(JSON.stringify(msg));
    } catch {
      // Socket already gone; the close handler owns the consequences.
    }
  }
}

function toEvent(intent: Intent, seat: Seat, state: EngineState): EngineEvent | null {
  switch (intent.t) {
    case 'ready':
      if (state.phase === 'LOBBY') return { type: 'player_ready_lobby', seat };
      if (state.phase === 'RESHUFFLE_WINDOW') return { type: 'player_ready_window', seat };
      return null;
    case 'reshuffle':
      return { type: 'reshuffle_request', seat };
    case 'select_card':
      return typeof intent.cardId === 'string' ? { type: 'select_card', seat, cardId: intent.cardId } : null;
    case 'drink_done':
      return { type: 'drink_done', seat };
    case 'play_again':
      return { type: 'play_again', seat };
    case 'leave':
      return { type: 'leave', seat };
    case 'end_game':
      return { type: 'end_game', seat };
    default:
      return null;
  }
}

function newToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
