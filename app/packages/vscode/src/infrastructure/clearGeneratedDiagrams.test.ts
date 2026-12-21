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
      blueprintsFolder: 'blueprints',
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
      blueprintsFolder: 'blueprints',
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

  it('respects configured blueprintsFolder and keeps hand-authored newDiagram folders', async () => {
    const workspace = mkdtempSync(path.join(tmpdir(), 'archlens-workspace-'));
    roots.push(workspace);
    mkdirSync(path.join(workspace, '.archlens', 'custom', 'orders'), { recursive: true });
    mkdirSync(path.join(workspace, '.archlens', 'custom', 'billing'), { recursive: true });
    const handAuthoredPath = path.join(workspace, '.archlens', 'custom', 'orders', 'context.yaml');
    const generatedPath = path.join(workspace, '.archlens', 'custom', 'billing', 'context.yaml');
    writeFileSync(
      handAuthoredPath,
      [
        'version: https://archlens.dev/schemas/v4/blueprint.schema.json',
        'level: context',
        'metadata:',
        '  entityRef: orders',
        '  name: Orders',
        'nodes: []',
        'dependencies: []',
        '',
      ].join('\n')
    );
    writeFileSync(
      generatedPath,
      [
        'version: https://archlens.dev/schemas/v4/blueprint.schema.json',
        'level: context',
        'metadata:',
        '  entityRef: billing',
        '  name: Billing',
        '  source:',
        '    scanRoot: .',
        'nodes: []',
        'dependencies: []',
        '',
      ].join('\n')
    );

    const { readFileSync } = await import('node:fs');
    const result = await clearGeneratedDiagrams({
      files: [handAuthoredPath, generatedPath],
      blueprintsFolder: '.archlens/custom',
      readFile: async filePath => readFileSync(filePath, 'utf8'),
      confirm: async () => true,
      deleteFile: async filePath => {
        unlinkSync(filePath);
      },
      forgetCatalog: () => undefined,
      clearProblems: () => undefined,
      reloadMap: () => undefined,
    });

    expect(result).toBe('cleared');
    expect(existsSync(handAuthoredPath)).toBe(true);
    expect(existsSync(generatedPath)).toBe(false);
  });
});
