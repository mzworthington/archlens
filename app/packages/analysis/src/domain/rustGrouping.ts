import {
  resolveRelativeImportPath,
  resolveTrailingFolderComponent,
  type ComponentIdentity,
} from './folderComponentRollup';

const RUST_SKIP_DIRS = new Set(['crates', 'src', 'tests', 'benches', 'examples']);

const RUST_LAYOUT_ROOTS = new Set(['src', 'tests', 'benches', 'examples']);

const STRIP_EXTENSION = /\.rs$/i;

export function isRustSourcePath(relativePath: string): boolean {
  return relativePath.replace(/\\/g, '/').toLowerCase().endsWith('.rs');
}

export function resolveRustComponent(
  relativePath: string,
  baseName: string
): ComponentIdentity | null {
  return resolveTrailingFolderComponent(relativePath, baseName, {
    layoutRoots: RUST_LAYOUT_ROOTS,
    stripExtension: STRIP_EXTENSION,
    skipSegments: RUST_SKIP_DIRS,
  });
}

function resolveRustImportPath(fromRelativePath: string, moduleSpecifier: string): string | null {
  return resolveRelativeImportPath(fromRelativePath, moduleSpecifier, '.rs');
}

function rustUseSegments(moduleSpecifier: string): string[] {
  return moduleSpecifier
    .split('::')
    .map(segment => segment.split('{')[0]?.trim() ?? '')
    .filter(Boolean);
}

function withRustExtension(relativePath: string): string {
  return STRIP_EXTENSION.test(relativePath) ? relativePath : `${relativePath}.rs`;
}

function joinPathParts(baseParts: string[], rest: string[]): string | null {
  const resolved = [...baseParts];
  for (const part of rest) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }
  if (resolved.length === 0) return null;
  return withRustExtension(resolved.join('/'));
}

function crateSrcDir(fromRelativePath: string): string[] | null {
  const parts = fromRelativePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const srcIdx = parts.lastIndexOf('src');
  if (srcIdx < 0) return null;
  return parts.slice(0, srcIdx + 1);
}

function pushRestCandidates(candidates: string[], baseParts: string[], rest: string[]): void {
  if (rest.length === 0) return;
  const full = joinPathParts(baseParts, rest);
  if (full) candidates.push(full);
  if (rest.length > 1) {
    const withoutItem = joinPathParts(baseParts, rest.slice(0, -1));
    if (withoutItem) candidates.push(withoutItem);
  }
}

/**
 * Candidate source paths for a Rust `use`/`mod` specifier.
 * Relative `./` paths stay as-is; `crate::`/`self::`/`super::` map to files
 * without changing import-edge linking.
 */
export function rustModulePathCandidates(
  fromRelativePath: string,
  moduleSpecifier: string
): string[] {
  const relative = resolveRustImportPath(fromRelativePath, moduleSpecifier);
  if (relative) return [relative];

  const segments = rustUseSegments(moduleSpecifier);
  if (segments.length === 0) return [];

  const fromDir = fromRelativePath.replace(/\\/g, '/').split('/').slice(0, -1);
  const candidates: string[] = [];

  if (segments[0] === 'crate') {
    const srcDir = crateSrcDir(fromRelativePath);
    if (srcDir) pushRestCandidates(candidates, srcDir, segments.slice(1));
    return candidates;
  }

  if (segments[0] === 'self') {
    pushRestCandidates(candidates, fromDir, segments.slice(1));
    return candidates;
  }

  if (segments[0] === 'super') {
    const base = [...fromDir];
    let idx = 0;
    while (segments[idx] === 'super') {
      base.pop();
      idx += 1;
    }
    pushRestCandidates(candidates, base, segments.slice(idx));
    return candidates;
  }

  return candidates;
}

export function resolveRustImportComponentId(
  fromRelativePath: string,
  moduleSpecifier: string
): string | null {
  const targetPath = resolveRustImportPath(fromRelativePath, moduleSpecifier);
  if (!targetPath) return null;

  const fileName = targetPath.split('/').pop() ?? '';
  const baseName = fileName.replace(STRIP_EXTENSION, '');
  return resolveRustComponent(targetPath, baseName)?.componentId ?? null;
}
