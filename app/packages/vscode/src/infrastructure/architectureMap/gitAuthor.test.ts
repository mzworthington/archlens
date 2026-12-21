import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readGitUserName } from './gitAuthor';

describe('readGitUserName', () => {
  it('reads git config user.name from the workspace', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'archlens-git-author-'));
    try {
      execFileSync('git', ['init'], { cwd: dir });
      execFileSync('git', ['config', 'user.name', 'Ada Lovelace'], { cwd: dir });
      expect(await readGitUserName(dir)).toBe('Ada Lovelace');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('returns undefined when workspaceRoot is missing', async () => {
    expect(await readGitUserName(undefined)).toBeUndefined();
  });
});
