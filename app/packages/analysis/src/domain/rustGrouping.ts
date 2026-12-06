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

export function resolveRustImportComponentId(
  fromRelativePath: string,
  moduleSpecifier: string
): string | null {
  const targetPath = resolveRelativeImportPath(fromRelativePath, moduleSpecifier, '.rs');
  if (!targetPath) return null;

  const fileName = targetPath.split('/').pop() ?? '';
  const baseName = fileName.replace(STRIP_EXTENSION, '');
  return resolveRustComponent(targetPath, baseName)?.componentId ?? null;
}
