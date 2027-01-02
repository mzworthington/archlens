import { describe, it, expect, vi } from 'vitest';
import { fetchSourceFileContent, looksLikeSpaHtmlFallback } from './fetchSourceFileContent';
import type { SourceProvenance } from '@archlens/core';

const source: SourceProvenance = {
  remoteUrl: 'https://github.com/org/repo',
  scannedAtCommit: 'abc123',
  scanRoot: 'app',
};

describe('fetchSourceFileContent', () => {
  it('prefers local workspace content when available', async () => {
    const readLocalFile = vi.fn().mockResolvedValue('local code');
    const fetchText = vi.fn();

    const result = await fetchSourceFileContent(source, 'packages/cli/foo.ts', {
      readLocalFile,
      fetchText,
    });

    expect(result).toEqual({
      ok: true,
      content: 'local code',
      origin: 'local',
      filepath: 'app/packages/cli/foo.ts',
      viewerUrl: 'https://github.com/org/repo/blob/abc123/app/packages/cli/foo.ts',
      rawUrl: 'https://raw.githubusercontent.com/org/repo/abc123/app/packages/cli/foo.ts',
    });
    expect(fetchText).not.toHaveBeenCalled();
  });

  it('falls back to raw URL when local read fails', async () => {
    const readLocalFile = vi.fn().mockRejectedValue(new Error('missing'));
    const fetchText = vi.fn().mockResolvedValue('remote code');

    const result = await fetchSourceFileContent(source, 'packages/cli/foo.ts', {
      readLocalFile,
      fetchText,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.origin).toBe('remote');
      expect(result.content).toBe('remote code');
    }
    expect(fetchText).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/org/repo/abc123/app/packages/cli/foo.ts'
    );
  });

  it('falls back to raw URL when local read returns SPA HTML', async () => {
    const readLocalFile = vi.fn().mockResolvedValue('<!doctype html><html><head></head></html>');
    const fetchText = vi.fn().mockResolvedValue('export function useSearchbar() {}');

    const result = await fetchSourceFileContent(source, 'packages/canvas/foo.ts', {
      readLocalFile,
      fetchText,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.origin).toBe('remote');
      expect(result.content).toBe('export function useSearchbar() {}');
    }
    expect(fetchText).toHaveBeenCalled();
  });

  it('detects SPA HTML fallbacks for non-html paths', () => {
    expect(looksLikeSpaHtmlFallback('<!doctype html><html></html>', 'src/a.ts')).toBe(true);
    expect(looksLikeSpaHtmlFallback('export const x = 1;', 'src/a.ts')).toBe(false);
  });

  it('returns a helpful error when no source metadata exists', async () => {
    const result = await fetchSourceFileContent(undefined, 'src/a.ts');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/No git source metadata/i);
    }
  });

  it('fetches remote source without credentials', async () => {
    const fetchText = vi.fn().mockResolvedValue('public code');
    const result = await fetchSourceFileContent(source, 'src/secret.ts', { fetchText });

    expect(result.ok).toBe(true);
    expect(fetchText).toHaveBeenCalledTimes(1);
    expect(fetchText).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/org/repo/abc123/app/src/secret.ts'
    );
    expect(fetchText.mock.calls[0]?.[1]).toBeUndefined();
  });

  it('on remote failure reports public-only rendering and keeps the viewer URL', async () => {
    const fetchText = vi.fn().mockRejectedValue(new Error('HTTP 403'));
    const result = await fetchSourceFileContent(source, 'src/secret.ts', { fetchText });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/can only render public repositories/i);
      expect(result.viewerUrl).toBe('https://github.com/org/repo/blob/abc123/app/src/secret.ts');
    }
  });
});
