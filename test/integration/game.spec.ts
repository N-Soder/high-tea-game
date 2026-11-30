import { env, runInDurableObject, SELF } from 'cloudflare:test';
import { expect, it } from 'vitest';
import type { RoomDO } from '../../src/worker/room-do';
import type { Snapshot } from '../../src/engine/view';
import type { RoomCredentials, ServerMsg } from '../../src/protocol/messages';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Client {
  ws!: WebSocket;
  latest: Snapshot | null = null;
  private waiters: Array<(s: Snapshot) => void> = [];

  constructor(public creds: RoomCredentials) {}

  async open(): Promise<void> {
    const res = await SELF.fetch(
      `https://game/api/rooms/${this.creds.code}/ws?token=${this.creds.token}`,
      { headers: { Upgrade: 'websocket' } },
    );
    expect(res.status).toBe(101);
    this.ws = res.webSocket!;
    this.ws.accept();
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data as string) as ServerMsg;
      if (msg.t !== 'snapshot') return;
      this.latest = msg.snap;
      for (const w of this.waiters.splice(0)) w(msg.snap);
    });
    await this.until((s) => !!s); // first snapshot
  }

  send(intent: object): void {
    this.ws.send(JSON.stringify(intent));
  }

  async until(pred: (s: Snapshot) => boolean, timeoutMs = 5_000): Promise<Snapshot> {
    if (this.latest && pred(this.latest)) return this.latest;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timed out waiting; latest=${JSON.stringify(this.latest)?.slice(0, 400)}`)), timeoutMs);
      const check = (s: Snapshot) => {
        if (pred(s)) { clearTimeout(timer); resolve(s); }
        else this.waiters.push(check);
      };
      this.waiters.push(check);
    });
  }
}

async function createRoom(name: string, timings?: object): Promise<RoomCredentials> {
  const res = await SELF.fetch('https://game/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, timings }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

async function joinRoom(code: string, name: string): Promise<RoomCredentials> {
  const res = await SELF.fetch(`https://game/api/rooms/${code}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

// Confirm any drink you owe; select your lowest card when picking is open.
async function autoplay(c: Client): Promise<void> {
  const s = c.latest!;
  if (s.phase === 'ROUND_DRINKS' && s.you.owed && !s.you.owed.confirmed) c.send({ t: 'drink_done' });
  else if (s.phase === 'ROUND_SELECT' && !s.you.selection && s.you.hand.length > 0) {
    c.send({ t: 'select_card', cardId: s.you.hand[0].id });
  }
}

it('plays a full game over real sockets, surviving a mid-game eviction', async () => {
  const nick = new Client(await createRoom('Nick'));
  const james = new Client(await joinRoom(nick.creds.code, 'James'));

  // Existence probe: live room answers ok, dead room 404s (stale-rejoin fast-fail).
  // Bodies must be drained or the pinned request context breaks isolated-storage teardown.
  const probe = await SELF.fetch(`https://game/api/rooms/${nick.creds.code}`);
  expect(probe.status).toBe(200);
  await probe.json();
  const ghost = await SELF.fetch('https://game/api/rooms/QQQQ');
  expect(ghost.status).toBe(404);
  await ghost.json();

  await nick.open();
  await james.open();
  await nick.until((s) => s.opponent.present);

  nick.send({ t: 'ready' });
  james.send({ t: 'ready' });
  await nick.until((s) => s.phase === 'RESHUFFLE_WINDOW');
  expect(nick.latest!.you.hand).toHaveLength(7);
  expect(JSON.stringify(nick.latest)).not.toContain('"drawPile"'); // the wire is clean
  nick.send({ t: 'ready' });
  james.send({ t: 'ready' });
  await nick.until((s) => s.phase === 'ROUND_SELECT' && s.round === 1);

  // Simulate hibernation eviction: wipe the in-memory cache, keep storage.
  const stub = env.ROOMS.get(env.ROOMS.idFromName(nick.creds.code));
  await runInDurableObject(stub, (instance: RoomDO) => {
    instance.cache = null;
  });

  // Drive to summary. Every message after the eviction proves the restore path works.
  for (let i = 0; i < 200 && nick.latest!.phase !== 'GAME_SUMMARY'; i++) {
    await autoplay(nick);
    await autoplay(james);
    await sleep(25);
  }
  expect(nick.latest!.phase).toBe('GAME_SUMMARY');
  expect(nick.latest!.round).toBe(7);
  expect(nick.latest!.you.hand).toHaveLength(0);
  const total = (t: { sips: number; shots: number }) => t.sips + t.shots;
  expect(total(nick.latest!.you.tally) + total(nick.latest!.opponent.tally)).toBeGreaterThanOrEqual(7);
}, 30_000);

it('reconnect resumes identical state; selection alarm auto-plays; disconnect pauses', async () => {
  // Short timings via TEST_MODE so alarms fire in test time.
  const creds = await createRoom('Nick', { selectionMs: 300, drinkMs: 1_000, graceMs: 600, emptyRoomMs: 5_000 });
  const nick = new Client(creds);
  const james = new Client(await joinRoom(creds.code, 'James'));
  await nick.open();
  await james.open();
  nick.send({ t: 'ready' });
  james.send({ t: 'ready' });
  await nick.until((s) => s.phase === 'RESHUFFLE_WINDOW');
  nick.send({ t: 'ready' });
  james.send({ t: 'ready' });
  await nick.until((s) => s.phase === 'ROUND_SELECT');

  // Nobody selects: the alarm must auto-play both within ~300ms.
  const drinks = await nick.until((s) => s.phase === 'ROUND_DRINKS', 5_000);
  expect(drinks.reveal).not.toBeNull();

  // James drops: Nick sees the pause; drink timer freezes (no auto-advance while paused).
  const before = nick.latest!;
  james.ws.close();
  await nick.until((s) => s.paused);
  await sleep(1_200); // > drinkMs and > graceMs
  expect(nick.latest!.phase).toBe('ROUND_DRINKS'); // frozen, not auto-confirmed
  const canEnd = await nick.until((s) => s.canEndGame);
  expect(canEnd.paused).toBe(true);

  // James reclaims his seat: identical game state (invariant 11), timers re-armed.
  const james2 = new Client(james.creds);
  await james2.open();
  const resumed = await nick.until((s) => !s.paused);
  expect(resumed.phase).toBe(before.phase);
  expect(resumed.round).toBe(before.round);
  expect(resumed.you.hand.map((c) => c.id)).toEqual(before.you.hand.map((c) => c.id));
  expect(james2.latest!.deadlines.drinkAuto).not.toBeNull();
}, 30_000);
