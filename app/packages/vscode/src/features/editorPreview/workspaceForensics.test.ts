import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { countLocAndSloc } from '@archlens/core/forensics';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import { describe, expect, it } from 'vitest';
import { collectWorkspaceFileMetrics } from './workspaceForensics';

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
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
