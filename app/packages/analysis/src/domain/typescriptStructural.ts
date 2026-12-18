import type { SystemDependency } from '@archlens/core';
import { pushUniqueDependency } from './modelExtractorHelpers';
import type { ParsedSourceFile } from './types';
import { isTypeScriptSourcePath, resolveRelativeTypeScriptImportPath } from './typescriptGrouping';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'] as const;

function stripSourceExtension(relativePath: string): string {
  return relativePath.replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/i, '');
}

function findFileByResolvedImport(
  resolvedPath: string,
  filesByPath: ReadonlyMap<string, ParsedSourceFile>
): ParsedSourceFile | undefined {
  const exact = filesByPath.get(resolvedPath);
  if (exact) return exact;

  const stem = stripSourceExtension(resolvedPath);
  for (const ext of SOURCE_EXTENSIONS) {
    const candidate = filesByPath.get(`${stem}${ext}`);
    if (candidate) return candidate;
  }
  return undefined;
}

function importedSourceFiles(
  file: ParsedSourceFile,
  filesByPath: ReadonlyMap<string, ParsedSourceFile>
): ParsedSourceFile[] {
  const imported: ParsedSourceFile[] = [];
  for (const imp of file.imports) {
    const resolved = resolveRelativeTypeScriptImportPath(file.relativePath, imp.moduleSpecifier);
    if (!resolved) continue;
    const target = findFileByResolvedImport(resolved, filesByPath);
    if (target) imported.push(target);
  }
  return imported;
}

function hasImplementedInterface(
  baseTypes: ReadonlySet<string>,
  declaredInterfaces: readonly string[] | undefined
): boolean {
  if (!declaredInterfaces) return false;
  return declaredInterfaces.some(name => baseTypes.has(name));
}

/** File-level `implements` edges for TypeScript/JavaScript class → interface. */
export function extractTypeScriptStructuralDependencies(
  sourceFiles: readonly ParsedSourceFile[],
  filepathToFileEntityRef: ReadonlyMap<string, string>
): SystemDependency[] {
  const fileLevelDependencies: SystemDependency[] = [];
  const filesByPath = new Map<string, ParsedSourceFile>();
  for (const file of sourceFiles) {
    filesByPath.set(file.relativePath.replace(/\\/g, '/'), file);
  }

  for (const file of sourceFiles) {
    if (!isTypeScriptSourcePath(file.relativePath)) continue;

    const fromRef = filepathToFileEntityRef.get(file.relativePath);
    if (!fromRef) continue;

    const baseTypes = new Set(file.baseTypes ?? []);
    if (baseTypes.size === 0) continue;

    const candidates = [file, ...importedSourceFiles(file, filesByPath)];
    for (const target of candidates) {
      const toRef = filepathToFileEntityRef.get(target.relativePath);
      if (!toRef || toRef === fromRef) continue;
      if (!hasImplementedInterface(baseTypes, target.declaredInterfaces)) continue;

      pushUniqueDependency(fileLevelDependencies, {
        from: fromRef,
        to: toRef,
        type: 'implements',
        description: 'Implements interface',
      });
    }
  }

  return fileLevelDependencies;
}
