import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { countLocAndSloc } from '@archlens/core/forensics';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectWorkspaceFileMetrics,
  parseLookbackDays,
  resolveForensicsSettings,
} from './workspaceForensics';

describe('resolveForensicsSettings', () => {
  it('defaults forensics on with a 90-day lookback', () => {
    expect(resolveForensicsSettings({})).toEqual({ enabled: true, sinceDays: 90 });
  });

  it('keeps forensics off when the setting is false', () => {
    expect(resolveForensicsSettings({ enabled: false })).toEqual({
      enabled: false,
      sinceDays: 90,
    });
  });

  it('turns forensics on and clamps lookback to whole days', () => {
    expect(resolveForensicsSettings({ enabled: true, sinceDays: 90.8 })).toEqual({
      enabled: true,
      sinceDays: 90,
    });
  });

  it('rejects non-positive lookbacks', () => {
    expect(resolveForensicsSettings({ enabled: true, sinceDays: 0 }).sinceDays).toBe(90);
    expect(resolveForensicsSettings({ enabled: true, sinceDays: -3 }).sinceDays).toBe(90);
  });
});

describe('parseLookbackDays', () => {
  it('accepts a whole number of days and rejects empty or fractional input', () => {
    expect(parseLookbackDays('14')).toBe(14);
    expect(parseLookbackDays('0')).toBeUndefined();
    expect(parseLookbackDays('1.5')).toBeUndefined();
    expect(parseLookbackDays('')).toBeUndefined();
  });
});

describe('collectWorkspaceFileMetrics', () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) {
      rmSync(root, { recursive: true, force: true });
      root = undefined;
    }
  });

  it('counts lines from the source file instead of scaling call and type counts', async () => {
    const text =
      'export function pay(amount: number) {\n  if (amount > 0) return amount;\n  return 0;\n}\n';
    const fixture = createGitSourceRepo(text);
    root = fixture.root;

    const metrics = await collectWorkspaceFileMetrics(fixture.root, [fixture.parsed]);

    expect(metrics.get(fixture.relativePath)?.loc).toBe(countLocAndSloc(text).loc);
    expect(metrics.get(fixture.relativePath)?.churn).toBeGreaterThan(0);
    expect(metrics.get(fixture.relativePath)?.lineChurn).toBeUndefined();
  });

  it('prefers in-memory source texts over a second disk read', async () => {
    const onDisk = 'export const disk = 1;\n';
    const inMemory =
      'export function pay(amount: number) {\n  if (amount > 0) return amount;\n  return 0;\n}\n';
    const fixture = createGitSourceRepo(onDisk);
    root = fixture.root;

    const metrics = await collectWorkspaceFileMetrics(fixture.root, [fixture.parsed], {
      sourceTexts: new Map([[fixture.relativePath, inMemory]]),
    });

    expect(metrics.get(fixture.relativePath)?.loc).toBe(countLocAndSloc(inMemory).loc);
    expect(metrics.get(fixture.relativePath)?.loc).not.toBe(countLocAndSloc(onDisk).loc);
  });

  it('does not read forensics files outside the scan root', async () => {
    const fixture = createGitSourceRepo('export const disk = 1;\n');
    root = fixture.root;
    const leaked = 'export const leaked = 1;\n'.repeat(20);
    const outside = path.join(path.dirname(fixture.root), 'outside.ts');
    writeFileSync(outside, leaked);
    const parsed = {
      ...fixture.parsed,
      relativePath: '../outside.ts',
      filePath: outside,
    };

    const metrics = await collectWorkspaceFileMetrics(fixture.root, [parsed]);

    expect(metrics.get('../outside.ts')).toBeUndefined();
    expect(metrics.size).toBe(0);
  });
});

function createGitSourceRepo(text: string): {
  root: string;
  relativePath: string;
  parsed: ParsedSourceFile;
} {
  const root = mkdtempSync(path.join(tmpdir(), 'archlens-forensics-'));
  const relativePath = 'src/pay.ts';
  mkdirSync(path.join(root, 'src'));
  writeFileSync(path.join(root, relativePath), text);
  const gitEnv = { ...process.env };
  delete gitEnv.GIT_DIR;
  delete gitEnv.GIT_WORK_TREE;
  delete gitEnv.GIT_INDEX_FILE;
  execFileSync('git', ['init'], { cwd: root, env: gitEnv });
  execFileSync('git', ['add', relativePath], { cwd: root, env: gitEnv });
  execFileSync(
    'git',
    [
      '-c',
      'user.email=test@example.com',
      '-c',
      'user.name=Test',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-m',
      'add pay',
    ],
    { cwd: root, env: gitEnv }
  );
  return {
    root,
    relativePath,
    parsed: {
      filePath: path.join(root, relativePath),
      relativePath,
      baseName: 'pay.ts',
      isTestFile: false,
      imports: [],
      newExpressions: [],
      callExpressions: ['pay'],
      declaredTypes: ['Pay'],
    },
  };
}
