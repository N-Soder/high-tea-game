// Validation for everything a client can send.

export const NAME_MAX = 24;
export const MAX_BODY_BYTES = 4 * 1024; // a create/join body is {"name": "..."}
export const MAX_FRAME_CHARS = 1024; // the largest intent is a select_card
export const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

// Control characters, line/paragraph separators, and the bidi controls that can visually
// reorder text around a name. Zero-width joiner stays: emoji sequences need it.
const UNSAFE = /[\p{Cc}\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const safe = raw.replace(UNSAFE, '').trim();
  // Truncate by code point so an emoji is never cut into a lone surrogate.
  return [...safe].slice(0, NAME_MAX).join('').trim();
}

export type BodyResult = { ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 413 };

// Reads a JSON object body without ever buffering more than MAX_BODY_BYTES of it.
export async function readJsonBody(request: Request): Promise<BodyResult> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return { ok: false, status: 413 };
  let text = '';
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
      return { ok: true, body: body as Record<string, unknown> };
    }
  } catch { /* falls through */ }
  return { ok: false, status: 400 };
}
