import { describe, expect, it } from 'vitest';
import { parseClientControl, parseServerControl } from './roomControl';

describe('roomControl', () => {
  it('parses a claim from the room creator', () => {
    expect(
      parseClientControl(
        JSON.stringify({
          v: 1,
          op: 'claim',
          access: 'secret',
          hostToken: 'token',
          secret: 'abcdefgh',
          expiresAtMs: 10,
        })
      )
    ).toEqual({
      v: 1,
      op: 'claim',
      access: 'secret',
      hostToken: 'token',
      secret: 'abcdefgh',
      expiresAtMs: 10,
    });
  });

  it('preserves non-finite expiresAtMs so applyClaim rejects invalid-expiry', async () => {
    const { applyClaim } = await import('./roomPolicy');
    const parsed = parseClientControl(
      '{"v":1,"op":"claim","access":"open","hostToken":"host-token-1234","expiresAtMs":1e309}'
    );
    expect(parsed).toMatchObject({ op: 'claim', expiresAtMs: Number.POSITIVE_INFINITY });
    expect(parsed?.op).toBe('claim');
    if (parsed?.op !== 'claim') return;
    const result = await applyClaim(null, {
      hostToken: parsed.hostToken,
      access: parsed.access,
      expiresAtMs: parsed.expiresAtMs,
    });
    expect(result).toEqual({ ok: false, reason: 'invalid-expiry' });
  });

  it('rejects malformed control text', () => {
    expect(parseClientControl('not-json')).toBeNull();
    expect(parseClientControl(JSON.stringify({ v: 1, op: 'nope' }))).toBeNull();
    expect(parseServerControl(JSON.stringify({ v: 1, op: 'admitted', access: 'open' }))).toEqual({
      v: 1,
      op: 'admitted',
      access: 'open',
    });
  });
});
