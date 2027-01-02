import { describe, expect, it } from 'vitest';
import { joinPublicBaseUrl } from './objectKey';

describe('joinPublicBaseUrl', () => {
  it('rejects an absolute URL on a foreign origin', () => {
    expect(() =>
      joinPublicBaseUrl('https://blueprints.archlens.dev/', 'https://evil.example/catalog.json')
    ).toThrow(/catalog origin/);
    expect(joinPublicBaseUrl('https://blueprints.archlens.dev', 'estate/index.json')).toBe(
      'https://blueprints.archlens.dev/estate/index.json'
    );
  });
});
