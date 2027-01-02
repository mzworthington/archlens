import fs from 'node:fs';
import path from 'node:path';
import { relativePathHasParentSegment } from '@archlens/core';

function withSep(dir: string): string {
  return dir.endsWith(path.sep) ? dir : `${dir}${path.sep}`;
}

function realOrResolved(target: string): string {
  try {
    return fs.existsSync(target) ? fs.realpathSync(target) : path.resolve(target);
  } catch {
    return path.resolve(target);
  }
}

/** Resolve `candidate` and require it stay under `root`, including through symlinks. */
export function confinePathToRoot(root: string, candidate: string): string | undefined {
  if (!root || !candidate.trim()) return undefined;
  if (relativePathHasParentSegment(candidate) || relativePathHasParentSegment(root)) {
    return undefined;
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.isAbsolute(candidate)
    ? path.resolve(candidate)
    : path.resolve(resolvedRoot, candidate);
  if (resolved !== resolvedRoot && !resolved.startsWith(withSep(resolvedRoot))) {
    return undefined;
  }
  const realRoot = realOrResolved(resolvedRoot);
  const realCandidate = realOrResolved(resolved);
  if (realCandidate !== realRoot && !realCandidate.startsWith(withSep(realRoot))) {
    return undefined;
  }
  return realCandidate;
}
