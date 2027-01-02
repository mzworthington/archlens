import { describe, expect, it } from 'vitest';
import { confinedPosixRelative } from './posixPath';

describe('confinedPosixRelative', () => {
  it('rejects parent segments instead of dropping them', () => {
    expect(confinedPosixRelative('../secret.ts')).toBeNull();
    expect(confinedPosixRelative('src/../../etc/passwd')).toBeNull();
    expect(confinedPosixRelative('src/pay.ts')).toBe('src/pay.ts');
  });
});
