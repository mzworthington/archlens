import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveEditorTreeSitterDirs } from './editorWasmDirs';

describe('resolveEditorTreeSitterDirs', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it('reads parsers from the directory packaged next to the extension', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'archlens-editor-wasm-'));
    roots.push(root);
    const extensionJs = path.join(root, 'dist', 'extension.js');
    const wasmDir = path.join(root, 'media', 'tree-sitter');
    mkdirSync(path.dirname(extensionJs), { recursive: true });
    mkdirSync(wasmDir, { recursive: true });
    writeFileSync(extensionJs, '');
    writeFileSync(path.join(wasmDir, 'tree-sitter.wasm'), '');

    const dirs = resolveEditorTreeSitterDirs(extensionJs, import.meta.url);

    expect(dirs.runtimeDir).toBe(wasmDir);
    expect(dirs.wasmsOutDir).toBe(wasmDir);
  });
});
