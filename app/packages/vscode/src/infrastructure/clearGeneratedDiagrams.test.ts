import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { clearGeneratedDiagrams } from './clearGeneratedDiagrams';

describe('clearGeneratedDiagrams', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it('deletes stored diagrams and leaves repository files when confirmed', async () => {
    const storage = mkdtempSync(path.join(tmpdir(), 'archlens-storage-'));
    const workspace = mkdtempSync(path.join(tmpdir(), 'archlens-workspace-'));
    roots.push(storage, workspace);
    mkdirSync(path.join(storage, 'blueprints'), { recursive: true });
    mkdirSync(path.join(workspace, 'blueprints'), { recursive: true });
    writeFileSync(path.join(storage, 'blueprints', 'context.yaml'), 'stored: true\n');
    writeFileSync(path.join(workspace, 'blueprints', 'context.yaml'), 'repo: true\n');
    const calls: string[] = [];

    const result = await clearGeneratedDiagrams({
      storageRoot: storage,
      blueprintsFolder: 'blueprints',
      confirm: async () => true,
      forgetCatalog: () => {
        calls.push('forget');
      },
      clearProblems: () => {
        calls.push('problems');
      },
      reloadMap: () => {
        calls.push('reload');
      },
    });

    expect(result).toBe('cleared');
    expect(existsSync(path.join(storage, 'blueprints', 'context.yaml'))).toBe(false);
    expect(readFileSync(path.join(workspace, 'blueprints', 'context.yaml'), 'utf8')).toBe(
      'repo: true\n'
    );
    expect(calls).toEqual(['forget', 'problems', 'reload']);
  });
});
