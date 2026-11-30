import { describe, expect, test } from 'vitest';
import { cleanName, MAX_BODY_BYTES, readJsonBody } from '../src/worker/input';

const ch = String.fromCodePoint;

describe('cleanName', () => {
  test.each([[undefined], [7], [{}], [''], ['   '], [ch(0x202e)]])('rejects %j', (raw) => {
    expect(cleanName(raw)).toBe('');
  });
  test('trims, strips control and bidi-override characters', () => {
    expect(cleanName(`  An${ch(0)}n${ch(0x202e)}a\n `)).toBe('Anna');
  });
  test('keeps accents and joined emoji', () => {
    const family = [0x1f468, 0x200d, 0x1f469].map((c) => ch(c)).join('');
    expect(cleanName(`Zoë ${family}`)).toBe(`Zoë ${family}`);
  });
  test('truncates by code point, never splitting a surrogate pair', () => {
    const out = cleanName(ch(0x1f375).repeat(40));
    expect([...out]).toHaveLength(24);
    expect(out).toBe(ch(0x1f375).repeat(24));
  });
});

test('readJsonBody accepts a body right at the limit and refuses one past it', async () => {
  const bodyOf = (n: number) => `{"a":"${'x'.repeat(n - 8)}"}`;
  const req = (body: string) => new Request('https://x/', { method: 'POST', body });
  expect((await readJsonBody(req(bodyOf(MAX_BODY_BYTES)))).ok).toBe(true);
  expect(await readJsonBody(req(bodyOf(MAX_BODY_BYTES + 1)))).toEqual({ ok: false, status: 413 });
});
