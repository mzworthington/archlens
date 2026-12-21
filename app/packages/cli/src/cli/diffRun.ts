import path from 'node:path';
import {
  compareBlueprintTrees,
  blueprintTreeDiffHasChanges,
  summarizeDiffTraceLensRisk,
} from '@archlens/core';
import { NodeFileSystemAdapter } from '../analysis/adapters/nodeFileSystem';
import { ConsoleLogger } from '../analysis/adapters/consoleLogger';
import type { DiffCliPlan } from './parseArchlensArgv';
import { loadBlueprintTree } from './publish/blueprintLoader';
import { formatBlueprintTreeDiff } from './format/formatBlueprintTreeDiff';

export async function executeDiffRun(plan: DiffCliPlan): Promise<void> {
  const baselineDir = path.resolve(process.cwd(), plan.baselinePath);
  const currentDir = path.resolve(process.cwd(), plan.currentPath);
  const fileSystem = new NodeFileSystemAdapter();
  const logger = new ConsoleLogger();

  logger.info(`Comparing blueprint trees:\n  baseline: ${baselineDir}\n  current:  ${currentDir}`);

  const [baseline, current] = await Promise.all([
    loadBlueprintTree(baselineDir, fileSystem),
    loadBlueprintTree(currentDir, fileSystem),
  ]);

  if (baseline.parseErrors.length > 0 || current.parseErrors.length > 0) {
    for (const error of [...baseline.parseErrors, ...current.parseErrors]) {
      logger.error(`Failed to parse ${error.path}`, error.message);
    }
    process.exit(1);
  }

  if (baseline.files.length === 0 && current.files.length === 0) {
    logger.warn('No blueprint schemas found in either tree.');
    process.exit(1);
  }

  const currentFiles = current.files.map(file => ({
    relativePath: file.relativePath,
    schema: file.schema,
  }));
  const treeDiff = compareBlueprintTrees(
    baseline.files.map(file => ({ relativePath: file.relativePath, schema: file.schema })),
    currentFiles
  );
  const traceLensRisk = summarizeDiffTraceLensRisk(currentFiles, treeDiff);

  process.stdout.write(formatBlueprintTreeDiff(treeDiff, plan.format, traceLensRisk));
  process.exit(blueprintTreeDiffHasChanges(treeDiff) ? 1 : 0);
}
