import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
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

  it('deletes generated system folder blueprints when confirmed', async () => {
    const workspace = mkdtempSync(path.join(tmpdir(), 'archlens-workspace-'));
    roots.push(workspace);
    mkdirSync(path.join(workspace, 'blueprints', 'archlens'), { recursive: true });
    mkdirSync(path.join(workspace, 'blueprints', 'orders'), { recursive: true });
    const contextPath = path.join(workspace, 'blueprints', 'archlens', 'context.yaml');
    const ordersPath = path.join(workspace, 'blueprints', 'orders', 'context.yaml');
    writeFileSync(contextPath, 'repo: context\n');
    writeFileSync(ordersPath, 'repo: orders\n');
    const calls: string[] = [];

    const result = await clearGeneratedDiagrams({
      files: [contextPath, ordersPath],
      confirm: async () => true,
      deleteFile: async filePath => {
        unlinkSync(filePath);
      },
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
    expect(existsSync(contextPath)).toBe(false);
    expect(existsSync(ordersPath)).toBe(false);
    expect(calls).toEqual(['forget', 'problems', 'reload']);
  });

  it('keeps a hand-authored blueprint when clear removes generated system folders', async () => {
    const workspace = mkdtempSync(path.join(tmpdir(), 'archlens-workspace-'));
    roots.push(workspace);
    mkdirSync(path.join(workspace, 'blueprints', 'archlens'), { recursive: true });
    const authoredPath = path.join(workspace, 'blueprints', 'superamazingtest.yaml');
    const generatedPath = path.join(workspace, 'blueprints', 'archlens', 'context.yaml');
    writeFileSync(authoredPath, 'repo: authored\n');
    writeFileSync(generatedPath, 'repo: generated\n');

    const result = await clearGeneratedDiagrams({
      files: [authoredPath, generatedPath],
      confirm: async () => true,
      deleteFile: async filePath => {
        unlinkSync(filePath);
      },
      forgetCatalog: () => undefined,
      clearProblems: () => undefined,
      reloadMap: () => undefined,
    });

    expect(result).toBe('cleared');
    expect(existsSync(authoredPath)).toBe(true);
    expect(existsSync(generatedPath)).toBe(false);
  });
});
