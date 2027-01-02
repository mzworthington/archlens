import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { confinedPosixRelative } from '@archlens/core';

export type GitBaselineMaterialization =
  { ok: true; directory: string; cleanup: () => Promise<void> } | { ok: false; reason: string };

/** SHA, tag, or branch. Rejects refs that git would treat as options. */
function isAllowlistedGitRef(ref: string): boolean {
  if (!ref || ref.length > 255 || ref.startsWith('-')) return false;
  if (ref.includes('..') || /[\s\\:@^{}~?*[\]]/.test(ref)) return false;
  return /^(?:[0-9a-f]{7,40}|HEAD|[A-Za-z0-9][A-Za-z0-9._/-]*)$/.test(ref);
}

function gitSpawnEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env, PATH: '/usr/bin:/bin' };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return env;
}

function runGit(
  args: string[],
  cwd: string
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise(resolve => {
    const child = spawn('/usr/bin/git', args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: gitSpawnEnv(),
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => {
      stdout += String(chunk);
    });
    child.stderr.on('data', chunk => {
      stderr += String(chunk);
    });
    child.on('close', code => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

/**
 * Extract `blueprintsPath` (relative to repo root) from `commitRef` into a temp directory.
 * Uses `git archive` so existing codebases can compare without a full worktree checkout.
 */
export async function materializeGitBaselineBlueprints(
  repoRoot: string,
  commitRef: string,
  blueprintsPath: string
): Promise<GitBaselineMaterialization> {
  if (!isAllowlistedGitRef(commitRef)) {
    return {
      ok: false,
      reason: `Commit ref "${commitRef}" is not an allowed SHA, tag, or branch.`,
    };
  }
  const normalized = confinedPosixRelative(blueprintsPath.replace(/^\.\//, '').replace(/\/$/, ''));
  if (!normalized) {
    return { ok: false, reason: `Blueprints path "${blueprintsPath}" is outside the repository.` };
  }
  const list = await runGit(
    ['ls-tree', '-r', '--name-only', '--end-of-options', commitRef, '--', normalized],
    repoRoot
  );
  if (list.code !== 0) {
    return {
      ok: false,
      reason: `Could not read commit "${commitRef}" (${list.stderr.trim() || 'git ls-tree failed'}).`,
    };
  }
  if (!list.stdout.trim()) {
    return {
      ok: false,
      reason:
        `No blueprints at "${normalized}" in commit ${commitRef}. ` +
        `Scan that revision into a folder and pass --baseline=<dir>.`,
    };
  }

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'archlens-baseline-'));
  const strip = normalized === '.' ? 0 : normalized.split('/').filter(Boolean).length;
  const archive = spawn(
    '/usr/bin/git',
    ['archive', '--end-of-options', commitRef, '--', normalized],
    {
      cwd: repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: gitSpawnEnv(),
    }
  );
  const tar = spawn('/usr/bin/tar', ['-x', `-C`, tempRoot, `--strip-components=${strip}`], {
    stdio: [archive.stdout, 'pipe', 'pipe'],
    env: gitSpawnEnv(),
  });

  let archiveErr = '';
  let tarErr = '';
  archive.stderr.on('data', chunk => {
    archiveErr += String(chunk);
  });
  tar.stderr.on('data', chunk => {
    tarErr += String(chunk);
  });

  const [archiveCode, tarCode] = await Promise.all([
    new Promise<number>(resolve => archive.on('close', code => resolve(code ?? 1))),
    new Promise<number>(resolve => tar.on('close', code => resolve(code ?? 1))),
  ]);

  if (archiveCode !== 0 || tarCode !== 0) {
    await rm(tempRoot, { recursive: true, force: true });
    return {
      ok: false,
      reason: `Failed to extract blueprints from ${commitRef}: ${(archiveErr || tarErr).trim()}`,
    };
  }

  return {
    ok: true,
    directory: tempRoot,
    cleanup: async () => {
      await rm(tempRoot, { recursive: true, force: true });
    },
  };
}
