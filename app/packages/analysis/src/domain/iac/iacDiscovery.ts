import type { AnalysisFileSystemPort } from '../ports';

const IAC_SKIP_DIR_NAMES = new Set([
  'node_modules',
  '.terraform',
  '.pulumi',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  '.turbo',
]);

/** Slug from the last path segment (used for IaC roots and infra-repo scan roots). */
export function directorySlug(dirPath: string, fallback: string): string {
  const base = dirPath.replace(/\\/g, '/').replace(/\/$/, '').split('/').filter(Boolean).pop();
  if (!base) return fallback;
  // match/join — not replace chains — to avoid CodeQL js/polynomial-redos on `-+`.
  return (
    base
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.join('-') || fallback
  );
}

export function slugFromPath(rootPath: string, scanRoot: string, scanRootSlug: string): string {
  const normalizedRoot = rootPath.replace(/\\/g, '/').replace(/\/$/, '');
  const scanBase = scanRoot.replace(/\\/g, '/').replace(/\/$/, '');
  if (normalizedRoot === scanBase) return scanRootSlug;

  return directorySlug(normalizedRoot, scanRootSlug);
}

function relativeSegments(rootPath: string, scanRoot: string): string[] {
  const normRoot = rootPath.replace(/\\/g, '/').replace(/\/$/, '');
  const normScan = scanRoot.replace(/\\/g, '/').replace(/\/$/, '');
  const rel = normRoot.startsWith(`${normScan}/`)
    ? normRoot.slice(normScan.length + 1)
    : normRoot === normScan
      ? ''
      : normRoot;
  return rel.split('/').filter(Boolean);
}

/**
 * Disambiguate colliding `systemId` slugs when multiple IaC roots share the same
 * leaf directory name (e.g. `services/api/infra` vs `services/worker/infra`).
 */
export function disambiguateIacRootSystemIds<T extends { rootPath: string; systemId: string }>(
  roots: readonly T[],
  scanRoot: string
): T[] {
  const counts = new Map<string, number>();
  for (const root of roots) {
    counts.set(root.systemId, (counts.get(root.systemId) ?? 0) + 1);
  }

  const hasCollision = [...counts.values()].some(count => count > 1);
  if (!hasCollision) return [...roots];

  const resolved = roots.map(root => {
    if ((counts.get(root.systemId) ?? 0) <= 1) return root.systemId;
    const segments = relativeSegments(root.rootPath, scanRoot);
    if (segments.length >= 2) {
      const parentSegment = segments[segments.length - 2]!;
      const parentSlug = directorySlug(parentSegment, parentSegment);
      return `${parentSlug}-${root.systemId}`;
    }
    return root.systemId;
  });

  for (let depth = 2; depth <= 10; depth++) {
    const passCounts = new Map<string, number>();
    for (const id of resolved) {
      passCounts.set(id, (passCounts.get(id) ?? 0) + 1);
    }
    let changed = false;
    for (let i = 0; i < roots.length; i++) {
      if ((passCounts.get(resolved[i]!) ?? 0) <= 1) continue;
      const segments = relativeSegments(roots[i]!.rootPath, scanRoot);
      if (segments.length > depth) {
        const prefix = segments
          .slice(segments.length - 1 - depth, segments.length - 1)
          .map(s => directorySlug(s, s))
          .join('-');
        resolved[i] = `${prefix}-${roots[i]!.systemId}`;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const seen = new Map<string, number>();
  return roots.map((root, i) => {
    const base = resolved[i]!;
    let candidate = base;
    const count = seen.get(base) ?? 0;
    if (count > 0) {
      let suffix = count + 1;
      while (seen.has(`${base}-${suffix}`)) {
        suffix += 1;
      }
      candidate = `${base}-${suffix}`;
      seen.set(base, count + 1);
    }
    seen.set(candidate, (seen.get(candidate) ?? 0) + 1);
    return candidate === root.systemId ? root : { ...root, systemId: candidate };
  });
}

function isUnder(parent: string, child: string): boolean {
  const p = parent.replace(/\\/g, '/').replace(/\/$/, '');
  const c = child.replace(/\\/g, '/').replace(/\/$/, '');
  return c === p || c.startsWith(`${p}/`);
}

/** Keep shallowest root when a nested directory would also match. */
function dedupeNestedRootDirs(dirs: string[]): string[] {
  const sorted = [...dirs].sort((a, b) => a.length - b.length);
  const roots: string[] = [];
  for (const dir of sorted) {
    if (roots.some(r => isUnder(r, dir))) continue;
    roots.push(dir);
  }
  return roots;
}

export function walkForProjectRoots(
  scanRoot: string,
  fileSystem: AnalysisFileSystemPort,
  isProjectDir: (entryNames: string[]) => boolean,
  shouldSkipEntry: (name: string) => boolean
): string[] {
  const absScan = fileSystem.getAbsolutePath(scanRoot);
  if (!fileSystem.exists(absScan)) return [];

  const dirs: string[] = [];

  const walk = (dir: string): void => {
    const names = fileSystem.listDirectoryNames(dir);
    if (isProjectDir(names)) {
      dirs.push(dir);
    }

    for (const name of names) {
      if (IAC_SKIP_DIR_NAMES.has(name) || name.startsWith('.')) continue;
      if (shouldSkipEntry(name)) continue;
      walk(fileSystem.getAbsolutePath(dir, name));
    }
  };

  walk(absScan);
  return dedupeNestedRootDirs(dirs);
}
