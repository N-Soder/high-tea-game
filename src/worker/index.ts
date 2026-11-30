import { cryptoRng } from '../engine/shuffle';
import type { ApiError } from '../protocol/messages';
import { generateCode } from './codes';
import { cleanName, readJsonBody } from './input';

export { RoomDO } from './room-do';

const fail = (error: ApiError['error'], status: number) =>
  Response.json({ error } satisfies ApiError, { status });

// Per-IP limits. Codes are only ~920k combinations, so lookups have to be throttled or
// the whole space could be walked to find open rooms. The bindings are optional: a
// deployment without them (or the test config) simply runs unthrottled.
async function limited(limiter: RateLimit | undefined, request: Request): Promise<boolean> {
  if (!limiter) return false;
  const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return !(await limiter.limit({ key })).success;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });

    // Create: generate a code, ask that room to initialize; regenerate on the rare live collision.
    if (url.pathname === '/api/rooms') {
      if (request.method !== 'POST') return fail('bad_request', 405);
      if (await limited(env.CREATE_LIMITER, request)) return fail('rate_limited', 429);
      const read = await readJsonBody(request);
      if (!read.ok) return fail('bad_request', read.status);
      if (!cleanName(read.body.name)) return fail('bad_request', 400);
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateCode(cryptoRng);
        const forward = new URL(request.url);
        forward.search = new URLSearchParams({ code }).toString();
        const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(
          new Request(forward, { method: 'POST', body: JSON.stringify(read.body) }),
        );
        if (res.status !== 409) return res;
      }
      return fail('unavailable', 503);
    }

    // Join / WebSocket / existence probe: route to the room by code.
    const m = url.pathname.match(/^\/api\/rooms\/([2-9A-HJKMNP-Z]{4})(?:\/(join|ws))?$/);
    if (m) {
      const method = m[2] === 'join' ? 'POST' : 'GET';
      if (request.method !== method) return fail('bad_request', 405);
      if (await limited(env.LOOKUP_LIMITER, request)) return fail('rate_limited', 429);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
    }
    return fail('not_found', 404);
  },
} satisfies ExportedHandler<Env>;
