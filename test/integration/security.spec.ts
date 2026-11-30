import { env, runInDurableObject, SELF } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import type { RoomCredentials } from '../../src/protocol/messages';
import type { RoomDO } from '../../src/worker/room-do';

const BASE = 'https://game/api/rooms';
const post = (url: string, body: BodyInit) =>
  SELF.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

async function room(): Promise<RoomCredentials> {
  const res = await post(BASE, JSON.stringify({ name: 'Ann' }));
  expect(res.status).toBe(200);
  return res.json();
}

describe('seat tokens', () => {
  // Object.prototype keys must never resolve to a "seat".
  for (const token of ['', 'nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    it(`rejects token ${JSON.stringify(token)} with 403`, async () => {
      const { code } = await room();
      const res = await SELF.fetch(`${BASE}/${code}/ws?token=${token}`, { headers: { Upgrade: 'websocket' } });
      await res.text();
      expect(res.status).toBe(403);
    });
  }
});

describe('request validation', () => {
  it('rejects an oversized body', async () => {
    const res = await post(BASE, JSON.stringify({ name: 'Ann', pad: 'x'.repeat(50_000) }));
    await res.text();
    expect(res.status).toBe(413);
  });
  it('rejects an oversized body with no content-length', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(1024));
    let n = 0;
    const stream = new ReadableStream({
      pull(c) { if (n++ < 50) c.enqueue(chunk); else c.close(); },
    });
    const res = await post(BASE, stream);
    await res.text();
    expect(res.status).toBe(413);
  });
  it.each(['{', '[]', 'null', '{"name":7}', '{"name":"   "}'])('rejects body %s', async (body) => {
    const res = await post(BASE, body);
    await res.text();
    expect(res.status).toBe(400);
  });
  it('a third player gets room_full', async () => {
    const { code } = await room();
    expect((await (await post(`${BASE}/${code}/join`, '{"name":"Bob"}')).json())).toMatchObject({ seat: 'B' });
    const res = await post(`${BASE}/${code}/join`, '{"name":"Cat"}');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'room_full' });
  });
  it('does not treat GET /join as an existence probe', async () => {
    const { code } = await room();
    const res = await SELF.fetch(`${BASE}/${code}/join`);
    await res.text();
    expect(res.status).toBe(405);
  });
});

describe('websocket frames', () => {
  async function seated() {
    const creds = await room();
    const res = await SELF.fetch(`${BASE}/${creds.code}/ws?token=${creds.token}`, { headers: { Upgrade: 'websocket' } });
    expect(res.status).toBe(101);
    const ws = res.webSocket!;
    const messages: Array<{ t: string }> = [];
    ws.addEventListener('message', (evt) => messages.push(JSON.parse(evt.data as string)));
    ws.accept();
    await vi.waitFor(() => expect(messages.length).toBeGreaterThan(0)); // initial snapshot
    return { creds, ws, messages };
  }

  it.each([['not json', '{'], ['null', 'null'], ['oversized', JSON.stringify({ t: 'x'.repeat(5_000) })]])(
    'answers a %s frame with bad_message and keeps the socket',
    async (_label, frame) => {
      const { ws, messages } = await seated();
      ws.send(frame);
      await vi.waitFor(() => expect(messages.at(-1)).toEqual({ t: 'error', code: 'bad_message' }));
      expect(ws.readyState).toBe(WebSocket.OPEN);
      ws.close();
    },
  );

  it('tells the older socket it was retired when the seat connects again', async () => {
    const first = await seated();
    const res = await SELF.fetch(`${BASE}/${first.creds.code}/ws?token=${first.creds.token}`, { headers: { Upgrade: 'websocket' } });
    res.webSocket!.accept();
    await vi.waitFor(() => expect(first.messages.at(-1)).toEqual({ t: 'retired' }));
    res.webSocket!.close();
  });

  it('ignores a socket whose token no longer belongs to the room (code reuse)', async () => {
    const { creds, ws } = await seated();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(creds.code));
    await runInDurableObject(stub, (instance: RoomDO) => {
      instance.cache!.meta.tokens = { ['f'.repeat(32)]: 'A' };
    });
    ws.send(JSON.stringify({ t: 'leave' })); // would destroy the room
    await new Promise((r) => setTimeout(r, 100));
    const probe = await SELF.fetch(`${BASE}/${creds.code}`);
    await probe.text();
    expect(probe.status).toBe(200);
    ws.close();
  });
});
