import { describe, expect, it } from 'vitest';
import { isAllowedCollabOrigin } from './collabOrigin';

describe('isAllowedCollabOrigin', () => {
  it('rejects a missing or foreign Origin so another site cannot claim a room', () => {
    expect(isAllowedCollabOrigin(null)).toBe(false);
    expect(isAllowedCollabOrigin('https://evil.example')).toBe(false);
    expect(isAllowedCollabOrigin('https://archlens.dev')).toBe(true);
  });
});
