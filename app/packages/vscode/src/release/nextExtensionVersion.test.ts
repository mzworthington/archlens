import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extensionVersionForRun,
  extensionVersionsFromGallery,
  nextExtensionVersion,
  resolvePackageManifestPath,
  stableReleaseDecision,
} from './nextExtensionVersion';

describe('marketplace version', () => {
  it('stamps an odd patch from the workflow run for pre-release and the next even patch for stable', () => {
    expect(extensionVersionForRun('0.3.920', 1200, 'pre-release')).toBe('0.3.2399');
    expect(extensionVersionForRun('0.3.920', 1200, 'stable')).toBe('0.3.2400');
  });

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
    expect(stableReleaseDecision('0.3.921', ['0.3.920', '0.3.921'])).toEqual({
      action: 'publish',
      version: '0.3.922',
    });
  });

  it('skips stable when a newer pre-release is already published', () => {
    expect(stableReleaseDecision('0.3.921', ['0.3.920', '0.3.921', '0.3.923'])).toEqual({
      action: 'skip',
      latest: '0.3.923',
    });
  });

  it('publishes the reserved stable patch when the gallery has not listed this pre-release yet', () => {
    expect(stableReleaseDecision('0.3.2399', ['0.3.929'])).toEqual({
      action: 'publish',
      version: '0.3.2400',
    });
  });

  it('picks the highest published patch when the gallery list is unsorted', () => {
    expect(nextExtensionVersion('0.3.920', ['0.3.922', '0.3.920', '0.3.921'])).toBe('0.3.923');
  });
});

describe('package manifest path', () => {
  it('rejects a path that walks out of the working directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'archlens-manifest-'));
    writeFileSync(join(root, 'package.json'), '{}');

    expect(() => resolvePackageManifestPath('../package.json', root)).toThrow(/outside/);
  });

  it('accepts a package.json inside the working directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'archlens-manifest-'));
    mkdirSync(join(root, 'app'));
    const manifest = join(root, 'app', 'package.json');
    writeFileSync(manifest, '{}');

    expect(resolvePackageManifestPath('app/package.json', root)).toBe(realpathSync(manifest));
  });

  it('rejects a file that is not named package.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'archlens-manifest-'));
    writeFileSync(join(root, 'secrets.json'), '{}');

    expect(() => resolvePackageManifestPath('secrets.json', root)).toThrow(/package\.json/);
  });
});
