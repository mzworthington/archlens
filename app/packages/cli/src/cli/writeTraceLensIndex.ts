import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildTraceLensIndexFromSchemas,
  serializeTraceLensIndex,
  TRACELENS_INDEX_PATH,
} from '@archlens/core';
import type { NodeFileSystemAdapter } from '../analysis/adapters/nodeFileSystem';
import { loadBlueprintTree } from './publish/blueprintLoader';

export async function writeTraceLensIndexFile(
  rootDir: string,
  fileSystem: NodeFileSystemAdapter
): Promise<void> {
  const { files } = await loadBlueprintTree(rootDir, fileSystem);
  if (files.length === 0) return;
  const index = buildTraceLensIndexFromSchemas(
    files.map(file => ({ path: file.relativePath, schema: file.schema })),
    path.basename(rootDir)
  );
  await fs.writeFile(
    path.join(rootDir, TRACELENS_INDEX_PATH),
    serializeTraceLensIndex(index),
    'utf8'
  );
}
