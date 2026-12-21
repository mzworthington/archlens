import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import {
  CancellationError,
  isCancellationError,
  throwIfAborted,
} from '@archlens/analysis/cancellation';
import { GIT_LOG_RECORD_SEP, parseGitLogOutput } from '@archlens/analysis/forensics';
import type { ForensicsOptions } from '../domain/options';
import type { GitHistoryPort } from '../domain/ports';
import type { GitCommit } from '../domain/types';

export { parseGitLogOutput } from '@archlens/analysis/forensics';

const execFileAsync = promisify(execFile);

export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { cwd: string; maxBuffer: number; encoding: 'utf8'; signal?: AbortSignal }
) => Promise<{ stdout: string; stderr: string }>;

/** Map git-root-relative paths onto the analysis rootPath. Drops paths outside the scan root. */
export function relativizeCommitPaths(
  commits: readonly GitCommit[],
  gitRoot: string,
  rootPath: string
): GitCommit[] {
  return commits.map(commit => {
    const paths: string[] = [];
    const lineStats: Record<string, { added: number; removed: number }> = {};

    for (const gitRel of commit.paths) {
      const absolute = path.resolve(gitRoot, gitRel);
      const rel = path.relative(rootPath, absolute).replace(/\\/g, '/');
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue;
      paths.push(rel);
      const stats = commit.lineStats?.[gitRel];
      if (stats) lineStats[rel] = stats;
    }

    return {
      ...commit,
      paths,
      ...(Object.keys(lineStats).length > 0 ? { lineStats } : {}),
    };
  });
}

export class GitLogHistoryAdapter implements GitHistoryPort {
  constructor(private readonly execFileFn: ExecFileFn = execFileAsync as ExecFileFn) {}

  async loadHistory(
    rootPath: string,
    options: Pick<ForensicsOptions, 'sinceDays'>,
    signal?: AbortSignal
  ): Promise<GitCommit[]> {
    throwIfAborted(signal);

    try {
      const { stdout: toplevel } = await this.execFileFn('git', ['rev-parse', '--show-toplevel'], {
        cwd: rootPath,
        maxBuffer: 1024 * 1024,
        encoding: 'utf8',
        signal,
      });
      const gitRoot = toplevel.trim();

      const args = [
        'log',
        '--no-merges',
        `--since=${options.sinceDays}.days`,
        `--pretty=format:${GIT_LOG_RECORD_SEP}%H%n%ae%n%aI`,
        '--numstat',
      ];

      const { stdout } = await this.execFileFn('git', args, {
        cwd: gitRoot,
        maxBuffer: 64 * 1024 * 1024,
        encoding: 'utf8',
        signal,
      });
      throwIfAborted(signal);
      return relativizeCommitPaths(parseGitLogOutput(stdout), gitRoot, rootPath);
    } catch (error) {
      if (error instanceof CancellationError) {
        throw error;
      }
      if (isCancellationError(error)) {
        throw new CancellationError();
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to read git history at ${rootPath}: ${message}`);
    }
  }
}
