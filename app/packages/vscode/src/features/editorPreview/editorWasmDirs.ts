import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  resolveTreeSitterWasmSourceDirs,
  type TreeSitterWasmSourceDirs,
} from '@archlens/core/tree-sitter-wasm';

/** Parsers copied next to the packaged extension. `dist/extension.js` is one level above `media/`. */
export function resolveEditorTreeSitterDirs(
  extensionJsPath: string,
  moduleUrl: string
): TreeSitterWasmSourceDirs {
  const bundled = path.join(path.dirname(extensionJsPath), '..', 'media', 'tree-sitter');
  if (existsSync(path.join(bundled, 'tree-sitter.wasm'))) {
    return { runtimeDir: bundled, wasmsOutDir: bundled, hclPkgDir: bundled };
  }
  return resolveTreeSitterWasmSourceDirs(moduleUrl);
}
