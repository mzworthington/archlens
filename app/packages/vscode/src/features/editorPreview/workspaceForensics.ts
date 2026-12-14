import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  collectFileMetricsFromPorts,
  ContentComplexityAdapter,
  type FileMetrics,
} from '@archlens/analysis/forensics';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import type { GitCommit } from '@archlens/core/forensics';

const execFileAsync = promisify(execFile);
const RECORD_SEP = '\x1e';

function parseGitLog(stdout: string): GitCommit[] {
  const commits: GitCommit[] = [];
  for (const record of stdout.split(RECORD_SEP)) {
    if (!record) continue;
    const lines = record.replace(/^\n+/, '').split('\n');
    if (lines.length < 3) continue;
    const hash = lines[0]?.trim();
    const authorEmail = lines[1]?.trim();
    const authorDateRaw = lines[2]?.trim();
    if (!hash || !authorEmail || !authorDateRaw) continue;
    const authorDate = new Date(authorDateRaw);
    if (Number.isNaN(authorDate.getTime())) continue;

    const paths: string[] = [];
    const lineStats: Record<string, { added: number; removed: number }> = {};
    for (let i = 3; i < lines.length; i += 1) {
      const line = lines[i]?.trim().replace(/\\/g, '/');
      if (!line) continue;
      const match = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
      if (match) {
        const added = match[1] === '-' ? 0 : Number(match[1]);
        const removed = match[2] === '-' ? 0 : Number(match[2]);
        const filePath = match[3]?.trim();
        if (filePath) {
          paths.push(filePath);
          lineStats[filePath] = { added, removed };
        }
      } else {
        paths.push(line);
      }
    }
    if (paths.length > 0) {
      commits.push({ hash, authorEmail, authorDate, paths, lineStats });
    }
  }
  return commits;
}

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
        `--format=${RECORD_SEP}%H%n%ae%n%aI`,
        '--numstat',
      ],
      { cwd: root, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' }
    );
    return parseGitLog(stdout);
  } catch {
    return [];
  }
}

function readSourceTexts(root: string, relativePaths: readonly string[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const relativePath of relativePaths) {
    try {
      files.set(relativePath, fs.readFileSync(path.join(root, relativePath), 'utf8'));
    } catch {
      // A path that disappeared between parse and forensics is omitted.
    }
  }
  return files;
}

export async function collectWorkspaceFileMetrics(
  root: string,
  files: readonly ParsedSourceFile[]
): Promise<Map<string, FileMetrics>> {
  if (files.length === 0 || !fs.existsSync(path.join(root, '.git'))) {
    return new Map();
  }
  const byRelative = new Map<string, ParsedSourceFile>();
  for (const file of files) {
    const rel = file.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (rel) byRelative.set(rel, file);
  }
  const paths = [...byRelative.keys()];
  if (paths.length === 0) return new Map();

  return collectFileMetricsFromPorts(
    {
      fileLister: { listSourceFiles: async () => paths },
      complexity: new ContentComplexityAdapter(readSourceTexts(root, paths)),
      gitHistory: {
        loadHistory: async (rootPath, options) => readGitCommits(rootPath, options.sinceDays),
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
    { rootPath: root, explicitPaths: paths }
  );
}
