import type { SystemDependency } from '@archlens/core';
import { pushUniqueDependency } from './modelExtractorHelpers';
import { isRustSourcePath, rustModulePathCandidates } from './rustGrouping';
import type { ParsedSourceFile } from './types';

/** File-level `implements` edges from `impl Trait for Type` to the trait declaration file. */
export function extractRustStructuralDependencies(
  sourceFiles: ParsedSourceFile[],
  filepathToFileEntityRef?: ReadonlyMap<string, string>
): SystemDependency[] {
  const fileLevelDependencies: SystemDependency[] = [];
  if (!filepathToFileEntityRef) return fileLevelDependencies;

  const rustFiles = sourceFiles.filter(file => isRustSourcePath(file.relativePath));
  const filesByPath = new Map(
    rustFiles.map(file => [file.relativePath.replace(/\\/g, '/'), file] as const)
  );

  for (const file of rustFiles) {
    const baseTypes = new Set(file.baseTypes ?? []);
    if (baseTypes.size === 0) continue;

    const fromRef = filepathToFileEntityRef.get(file.relativePath);
    if (!fromRef) continue;

    for (const imp of file.imports) {
      const target = rustModulePathCandidates(file.relativePath, imp.moduleSpecifier)
        .map(candidate => filesByPath.get(candidate.replace(/\\/g, '/')))
        .find(candidate => candidate !== undefined);
      if (!target) continue;

      const declaredInterfaces = new Set(target.declaredInterfaces ?? []);
      const implementsTrait = [...baseTypes].some(name => declaredInterfaces.has(name));
      if (!implementsTrait) continue;

      const toRef = filepathToFileEntityRef.get(target.relativePath);
      if (!toRef || toRef === fromRef) continue;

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
