import { describe, expect, it } from 'vitest';
import {
  extensionVersionsFromGallery,
  nextExtensionVersion,
  stableReleaseDecision,
} from './nextExtensionVersion';

describe('marketplace version', () => {
  it('advances the patch after the published 0.3.920', () => {
    expect(nextExtensionVersion('0.3.920', ['0.3.920'])).toBe('0.3.921');
  });

  it('keeps advancing one patch at a time', () => {
    expect(nextExtensionVersion('0.3.920', ['0.3.920', '0.3.921'])).toBe('0.3.922');
  });

  it('publishes a higher major or minor from package.json as written', () => {
    expect(nextExtensionVersion('0.4.0', ['0.3.921'])).toBe('0.4.0');
    expect(nextExtensionVersion('1.0.0', ['0.3.999'])).toBe('1.0.0');
  });

  it('follows the Marketplace line when package.json is behind it', () => {
    expect(nextExtensionVersion('0.3.920', ['0.4.2'])).toBe('0.4.3');
  });

  it('rejects a version that is not major.minor.patch', () => {
    expect(() => nextExtensionVersion('3.921', [])).toThrow(/major\.minor\.patch/);
  });

  it('reads published versions from a Marketplace gallery response', () => {
    expect(
      extensionVersionsFromGallery({
        results: [{ extensions: [{ versions: [{ version: '0.3.920' }, { version: '0.3.919' }] }] }],
      })
    ).toEqual(['0.3.920', '0.3.919']);
  });

  it('refuses a gallery response with no versions', () => {
    expect(() => extensionVersionsFromGallery({ results: [{ extensions: [{}] }] })).toThrow(
      /published version/
    );
  });

  it('publishes the next patch when this pre-release is still the highest', () => {
    expect(stableReleaseDecision('0.3.920', '0.3.921', ['0.3.920', '0.3.921'])).toEqual({
      action: 'publish',
      version: '0.3.922',
    });
  });

  it('skips stable when a newer pre-release is already published', () => {
    expect(stableReleaseDecision('0.3.920', '0.3.921', ['0.3.920', '0.3.921', '0.3.923'])).toEqual({
      action: 'skip',
      latest: '0.3.923',
    });
  });

  it('waits when the gallery has not listed this pre-release yet', () => {
    expect(stableReleaseDecision('0.3.920', '0.3.923', ['0.3.920', '0.3.922'])).toEqual({
      action: 'pending',
      latest: '0.3.922',
    });
  });
});
