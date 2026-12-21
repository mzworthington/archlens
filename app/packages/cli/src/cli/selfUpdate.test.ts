import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { detectReleaseAsset } from './releaseAssets';
import {
  getInstallDir,
  installRelease,
  isBundledTreeSitterWasm,
  relaunchArgsWithNoUpdateCheck,
} from './selfUpdate';

describe('releaseAssets', () => {
  it('maps darwin arm64 to macOS asset', () => {
    expect(detectReleaseAsset('darwin', 'arm64')).toEqual({
      asset: 'archlens-macos-arm64.tar.gz',
      kind: 'tar.gz',
      binaryName: 'archlens',
    });
  });

  it('maps win32 x64 to windows zip', () => {
    expect(detectReleaseAsset('win32', 'x64')).toEqual({
      asset: 'archlens-windows-x64.zip',
      kind: 'zip',
      binaryName: 'archlens.exe',
    });
  });
});

describe('selfUpdate helpers', () => {
  it('resolves install dir from exec path', () => {
    expect(getInstallDir('/home/user/.local/bin/archlens')).toBe('/home/user/.local/bin');
  });

  it('adds --no-update-check and strips update subcommand', () => {
    expect(
      relaunchArgsWithNoUpdateCheck(['node', 'archlens', 'update', '--glob', '**/*.ts'])
    ).toEqual(['--glob', '**/*.ts', '--no-update-check']);
  });

  it('matches runtime and language tree-sitter WASM filenames', () => {
    expect(isBundledTreeSitterWasm('tree-sitter.wasm')).toBe(true);
    expect(isBundledTreeSitterWasm('tree-sitter-typescript.wasm')).toBe(true);
    expect(isBundledTreeSitterWasm('archlens')).toBe(false);
    expect(isBundledTreeSitterWasm('other.wasm')).toBe(false);
  });

  it('fails closed when checksums.txt fails to fetch or omits the asset', async () => {
    const installDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'archlens-selfupdate-test-'));
    try {
      const archiveBytes = new Uint8Array([1, 2, 3, 4]).buffer;

      const missingFetch = vi.fn(async (url: string | URL | Request) => {
        const href = String(url);
        if (href.endsWith('checksums.txt')) {
          return new Response('not found', { status: 404 });
        }
        return new Response(archiveBytes, { status: 200 });
      }) as unknown as typeof fetch;

      await expect(
        installRelease({
          tag: 'v1.0.0',
          installDir,
          platform: 'darwin',
          arch: 'arm64',
          fetchImpl: missingFetch,
        })
      ).rejects.toThrow('Failed to fetch checksums.txt (404)');

      const errorFetch = vi.fn(async (url: string | URL | Request) => {
        const href = String(url);
        if (href.endsWith('checksums.txt')) {
          throw new Error('network down');
        }
        return new Response(archiveBytes, { status: 200 });
      }) as unknown as typeof fetch;

      await expect(
        installRelease({
          tag: 'v1.0.0',
          installDir,
          platform: 'darwin',
          arch: 'arm64',
          fetchImpl: errorFetch,
        })
      ).rejects.toThrow('network down');

      const omittedAssetFetch = vi.fn(async (url: string | URL | Request) => {
        const href = String(url);
        if (href.endsWith('checksums.txt')) {
          return new Response('deadbeef  archlens-linux-x64.tar.gz\n', { status: 200 });
        }
        return new Response(archiveBytes, { status: 200 });
      }) as unknown as typeof fetch;

      await expect(
        installRelease({
          tag: 'v1.0.0',
          installDir,
          platform: 'darwin',
          arch: 'arm64',
          fetchImpl: omittedAssetFetch,
        })
      ).rejects.toThrow('Missing checksum entry for archlens-macos-arm64.tar.gz');
    } finally {
      await fsp.rm(installDir, { recursive: true, force: true });
    }
  });
});
