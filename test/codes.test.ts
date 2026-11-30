import { describe, expect, test } from 'vitest';
import { CODE_ALPHABET, generateCode } from '../src/worker/codes';
import { mulberry32 } from './helpers';

describe('room codes (SPEC §7)', () => {
  test('4 chars from the unambiguous alphabet, deterministic under a seeded rng', () => {
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    const code = generateCode(mulberry32(5));
    expect(code).toHaveLength(4);
    expect([...code].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true);
    expect(generateCode(mulberry32(5))).toBe(code);
  });
});
