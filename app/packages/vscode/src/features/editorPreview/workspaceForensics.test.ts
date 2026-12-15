import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { countLocAndSloc } from '@archlens/core/forensics';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import { describe, expect, it } from 'vitest';
import {
  collectWorkspaceFileMetrics,
  parseGitLog,
  resolveForensicsSettings,
} from './workspaceForensics';

describe('resolveForensicsSettings', () => {
  it('defaults forensics off with a 365-day lookback', () => {
    expect(resolveForensicsSettings({})).toEqual({ enabled: false, sinceDays: 365 });
  });

  it('turns forensics on and clamps lookback to whole days', () => {
    expect(resolveForensicsSettings({ enabled: true, sinceDays: 90.8 })).toEqual({
      enabled: true,
      sinceDays: 90,
    });
  });

  it('rejects non-positive lookbacks', () => {
    expect(resolveForensicsSettings({ enabled: true, sinceDays: 0 }).sinceDays).toBe(365);
    expect(resolveForensicsSettings({ enabled: true, sinceDays: -3 }).sinceDays).toBe(365);
  });
});

describe('parseGitLog', () => {
  it('reads --name-only path lists without lineStats', () => {
    const stdout = [
      '',
      'abc123',
      'dev@example.com',
      '2026-01-02T03:04:05Z',
      'src/pay.ts',
      'src/ledger.ts',
      '',
    ].join('\n');

    const commits = parseGitLog(`\x1e${stdout}`);

    expect(commits).toEqual([
      {
        hash: 'abc123',
        authorEmail: 'dev@example.com',
        authorDate: new Date('2026-01-02T03:04:05Z'),
        paths: ['src/pay.ts', 'src/ledger.ts'],
      },
    ]);
  });

  it('still accepts --numstat rows when present', () => {
    const stdout = [
      '',
      'def456',
      'dev@example.com',
      '2026-01-02T03:04:05Z',
      '3\t1\tsrc/pay.ts',
      '',
    ].join('\n');

    const commits = parseGitLog(`\x1e${stdout}`);

    expect(commits[0]?.paths).toEqual(['src/pay.ts']);
    expect(commits[0]?.lineStats).toEqual({ 'src/pay.ts': { added: 3, removed: 1 } });
  });
});

describe('collectWorkspaceFileMetrics', () => {
  it('counts lines from the source file instead of scaling call and type counts', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'archlens-forensics-'));
    const relativePath = 'src/pay.ts';
    const text =
      'export function pay(amount: number) {\n  if (amount > 0) return amount;\n  return 0;\n}\n';
    try {
      mkdirSync(path.join(root, 'src'));
      writeFileSync(path.join(root, relativePath), text);
      execFileSync('git', ['init'], { cwd: root });
      execFileSync('git', ['add', relativePath], { cwd: root });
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
        { cwd: root }
      );
      const parsed: ParsedSourceFile = {
        filePath: path.join(root, relativePath),
        relativePath,
        baseName: 'pay.ts',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: ['pay'],
        declaredTypes: ['Pay'],
      };

      const metrics = await collectWorkspaceFileMetrics(root, [parsed]);

      expect(metrics.get(relativePath)?.loc).toBe(countLocAndSloc(text).loc);
      expect(metrics.get(relativePath)?.churn).toBeGreaterThan(0);
      expect(metrics.get(relativePath)?.lineChurn).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('prefers in-memory source texts over a second disk read', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'archlens-forensics-'));
    const relativePath = 'src/pay.ts';
    const onDisk = 'export const disk = 1;\n';
    const inMemory =
      'export function pay(amount: number) {\n  if (amount > 0) return amount;\n  return 0;\n}\n';
    try {
      mkdirSync(path.join(root, 'src'));
      writeFileSync(path.join(root, relativePath), onDisk);
      execFileSync('git', ['init'], { cwd: root });
      execFileSync('git', ['add', relativePath], { cwd: root });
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
        { cwd: root }
      );
      const parsed: ParsedSourceFile = {
        filePath: path.join(root, relativePath),
        relativePath,
        baseName: 'pay.ts',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      };

      const metrics = await collectWorkspaceFileMetrics(root, [parsed], {
        sourceTexts: new Map([[relativePath, inMemory]]),
      });

      expect(metrics.get(relativePath)?.loc).toBe(countLocAndSloc(inMemory).loc);
      expect(metrics.get(relativePath)?.loc).not.toBe(countLocAndSloc(onDisk).loc);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
