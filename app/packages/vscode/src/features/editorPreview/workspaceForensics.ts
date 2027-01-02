import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  collectFileMetricsFromPorts,
  ContentComplexityAdapter,
  GIT_LOG_RECORD_SEP,
  parseGitLogOutput,
  type FileMetrics,
} from '@archlens/analysis/forensics';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import type { GitCommit } from '@archlens/core/forensics';
import { confinePathToRoot } from '../../lib/pathConfine';

const execFileAsync = promisify(execFile);
export const DEFAULT_FORENSICS_ENABLED = true;
export const DEFAULT_FORENSICS_SINCE_DAYS = 90;

export interface ForensicsSettings {
  readonly enabled: boolean;
  readonly sinceDays: number;
}

/** Resolve editor forensics settings. On by default with a 90-day lookback. */
export function resolveForensicsSettings(input: {
  readonly enabled?: unknown;
  readonly sinceDays?: unknown;
}): ForensicsSettings {
  const enabled = input.enabled !== false;
  const raw =
    typeof input.sinceDays === 'number'
      ? input.sinceDays
      : typeof input.sinceDays === 'string'
        ? Number(input.sinceDays)
        : DEFAULT_FORENSICS_SINCE_DAYS;
  const sinceDays =
    Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : DEFAULT_FORENSICS_SINCE_DAYS;
  return { enabled, sinceDays };
}

export function parseLookbackDays(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

function gitSubprocessEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return env;
}

/**
 * Load non-merge commits for forensics.
 *
 * Uses `--name-only` instead of `--numstat`: on ArchLens-sized repos numstat
 * dominates generate time (~10s) while hotspot scoring already falls back to
 * commit-touch churn when lineStats are absent.
 */
async function readGitCommits(root: string, sinceDays: number): Promise<GitCommit[]> {
  if (!fs.existsSync(path.join(root, '.git'))) return [];
  try {
    const sinceDate = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const { stdout } = await execFileAsync(
      'git',
      [
        'log',
        '--no-merges',
        `--since=${sinceDate}`,
        `--format=${GIT_LOG_RECORD_SEP}%H%n%ae%n%aI`,
        '--name-only',
      ],
      {
        cwd: root,
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
        env: gitSubprocessEnv(),
      }
    );
    return parseGitLogOutput(stdout);
  } catch {
    return [];
  }
}

function readSourceTexts(root: string, relativePaths: readonly string[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const relativePath of relativePaths) {
    const confined = confinePathToRoot(root, relativePath);
    if (!confined) continue;
    try {
      files.set(relativePath, fs.readFileSync(confined, 'utf8'));
    } catch {
      // A path that disappeared between parse and forensics is omitted.
    }
  }
  return files;
}

export async function collectWorkspaceFileMetrics(
  root: string,
  files: readonly ParsedSourceFile[],
  options?: {
    readonly sourceTexts?: ReadonlyMap<string, string>;
    readonly sinceDays?: number;
  }
): Promise<Map<string, FileMetrics>> {
  if (files.length === 0 || !fs.existsSync(path.join(root, '.git'))) {
    return new Map();
  }
  const byRelative = new Map<string, ParsedSourceFile>();
  for (const file of files) {
    const rel = file.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rel || !confinePathToRoot(root, rel)) continue;
    byRelative.set(rel, file);
  }
  const paths = [...byRelative.keys()];
  if (paths.length === 0) return new Map();

  const sourceTexts =
    options?.sourceTexts && options.sourceTexts.size > 0
      ? fillMissingSourceTexts(root, paths, options.sourceTexts)
      : readSourceTexts(root, paths);
  const sinceDays = resolveForensicsSettings({
    enabled: true,
    sinceDays: options?.sinceDays,
  }).sinceDays;

  return collectFileMetricsFromPorts(
    {
      fileLister: { listSourceFiles: async () => paths },
      complexity: new ContentComplexityAdapter(sourceTexts),
      gitHistory: {
        loadHistory: async (rootPath, historyOptions) =>
          readGitCommits(rootPath, historyOptions.sinceDays),
      },
      importGraph: {
        extractImports: async targetPaths => {
          const map = new Map<string, string[]>();
          for (const rel of targetPaths) {
            const parsed = byRelative.get(rel);
            map.set(rel, parsed ? parsed.imports.map(i => i.moduleSpecifier) : []);
          }
          return map;
        },
      },
      reporters: [],
    },
    { rootPath: root, explicitPaths: paths, options: { sinceDays } }
  );
}

/** Prefer in-memory texts from the generate pass; fill gaps from disk. */
function fillMissingSourceTexts(
  root: string,
  relativePaths: readonly string[],
  provided: ReadonlyMap<string, string>
): Map<string, string> {
  const files = new Map<string, string>();
  const missing: string[] = [];
  for (const relativePath of relativePaths) {
    const text = provided.get(relativePath);
    if (text !== undefined) files.set(relativePath, text);
    else missing.push(relativePath);
  }
  if (missing.length === 0) return files;
  for (const [relativePath, text] of readSourceTexts(root, missing)) {
    files.set(relativePath, text);
  }
  return files;
}
