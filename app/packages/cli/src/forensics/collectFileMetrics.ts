import path from 'path';
import { ConsoleLogger } from '../analysis/adapters/consoleLogger';
import {
  collectFileMetricsFromPorts,
  type FileMetrics,
  type ForensicsOptions,
} from '@archlens/analysis/forensics';
import { GitLogHistoryAdapter } from './adapters/gitLogHistory';
import { TreeSitterImportGraphAdapter } from './adapters/treeSitterImportGraph';
import type { TreeSitterScanCache } from '@archlens/analysis/tree-sitter-extract';
import { loadForensicsConfig, resolveForensicsOptions } from './adapters/loadForensicsConfig';
import { SourceFileListerAdapter } from './adapters/sourceFileLister';
import { TreeSitterComplexityAdapter } from './adapters/treeSitterComplexity';

export interface GitForensicsCliFlags {
  sinceDays: number | undefined;
  maxCouplingCommitFiles: number | undefined;
  glob: string | undefined;
  ignore: string[];
  targetPath: string;
}

/**
 * Collect per-file forensics metrics for attaching onto architecture nodes.
 * Does not write reports - blueprints YAML is the deliverable.
 */
export async function collectFileMetrics(
  git: GitForensicsCliFlags,
  cwd: string = process.cwd(),
  signal?: AbortSignal,
  deps: {
    explicitPaths?: string[];
    scanCache?: TreeSitterScanCache;
  } = {}
): Promise<Map<string, FileMetrics>> {
  const rootPath = path.resolve(cwd, git.targetPath);
  const fileConfig = loadForensicsConfig(rootPath);
  const options = resolveForensicsOptions(fileConfig, {
    sinceDays: git.sinceDays,
    maxFilesPerCommitForCoupling: git.maxCouplingCommitFiles,
    glob: git.glob,
    ignore: [...(fileConfig.ignore ?? []), ...(git.ignore ?? [])],
  } satisfies Partial<ForensicsOptions>);

  const logger = new ConsoleLogger();
  const scanCache = deps.scanCache;

  return collectFileMetricsFromPorts(
    {
      fileLister: new SourceFileListerAdapter(rootPath),
      complexity: new TreeSitterComplexityAdapter(logger, rootPath, { scanCache }),
      gitHistory: new GitLogHistoryAdapter(),
      importGraph: new TreeSitterImportGraphAdapter(rootPath, scanCache),
      reporters: [],
    },
    {
      rootPath,
      options,
      explicitPaths: deps.explicitPaths,
      signal,
    }
  );
}
