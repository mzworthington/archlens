import { execFile as execFileCb } from 'node:child_process';
import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { detectReleaseAsset } from './releaseAssets';
import {
  getInstallDir,
  installRelease,
  isBundledTreeSitterWasm,
  quoteCmdArg,
  relaunchArgsWithNoUpdateCheck,
  validateRelaunchArgs,
} from './selfUpdate';

const execFile = promisify(execFileCb);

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

  it('strips leading * from sha256sum filenames and normalizes uppercase hex digests', async () => {
    const workDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'archlens-selfupdate-sum-'));
    const stageDir = path.join(workDir, 'stage');
    const installDir = path.join(workDir, 'install');
    try {
      await fsp.mkdir(stageDir, { recursive: true });
      await fsp.mkdir(installDir, { recursive: true });
      await fsp.writeFile(path.join(stageDir, 'archlens'), '#!/bin/sh\necho new\n', 'utf8');
      await fsp.writeFile(path.join(stageDir, 'tree-sitter.wasm'), 'wasm-bytes', 'utf8');

      const tarPath = path.join(workDir, 'archlens-macos-arm64.tar.gz');
      await execFile('tar', ['-czf', tarPath, '-C', stageDir, 'archlens', 'tree-sitter.wasm']);
      const archiveBytes = await fsp.readFile(tarPath);
      const upperHash = createHash('sha256').update(archiveBytes).digest('hex').toUpperCase();

      const existingBin = path.join(installDir, 'archlens');
      await fsp.writeFile(existingBin, '#!/bin/sh\necho old\n', 'utf8');
      const oldStat = await fsp.stat(existingBin);

      const fetchImpl = vi.fn(async (url: string | URL | Request) => {
        const href = String(url);
        if (href.endsWith('checksums.txt')) {
          return new Response(`${upperHash} *archlens-macos-arm64.tar.gz\n`, { status: 200 });
        }
        return new Response(new Uint8Array(archiveBytes), { status: 200 });
      }) as unknown as typeof fetch;

      const installedPath = await installRelease({
        tag: 'v1.0.0',
        installDir,
        platform: 'darwin',
        arch: 'arm64',
        fetchImpl,
      });

      expect(installedPath).toBe(existingBin);
      const newStat = await fsp.stat(existingBin);
      expect(newStat.ino).not.toBe(oldStat.ino);
      expect(await fsp.readFile(existingBin, 'utf8')).toContain('echo new');
      expect(await fsp.readFile(path.join(installDir, 'tree-sitter.wasm'), 'utf8')).toBe(
        'wasm-bytes'
      );
      const entries = await fsp.readdir(installDir);
      expect(entries.sort()).toEqual(['archlens', 'tree-sitter.wasm']);
    } finally {
      await fsp.rm(workDir, { recursive: true, force: true });
    }
  });

  it('hardens quoteCmdArg and validateRelaunchArgs against cmd.exe metacharacters', () => {
    expect(quoteCmdArg('--glob')).toBe('--glob');
    expect(quoteCmdArg('C:\\Program Files\\archlens')).toBe('"C:\\\\Program Files\\\\archlens"');

    for (const bad of [
      'a&calc',
      'a|calc',
      'a<in',
      'a>out',
      'a^b',
      '%COMSPEC%',
      '!VAR!',
      'a)b',
      'a\nb',
      'a\rb',
    ]) {
      expect(() => quoteCmdArg(bad)).toThrow();
      expect(() => validateRelaunchArgs(['--glob', bad])).toThrow();
    }

    expect(() => validateRelaunchArgs(['--glob', '**/*.ts', '--no-update-check'])).not.toThrow();
  });
});
