import type { SystemDiscoveryFs } from './types';

/** Root dirs never promoted to standalone systems. */
export const STANDALONE_DENYLIST = new Set([
  'node_modules',
  '.git',
  '.github',
  '.husky',
  '.vscode',
  '.idea',
  'dist',
  'build',
  'out',
  'coverage',
  'docs',
  'documentation',
  'scripts',
  'e2e',
  'cypress',
  'playwright',
  'blueprints',
  '.archlens',
  'target',
  'tmp',
  'temp',
]);

export function titleCase(name: string): string {
  if (!name) return 'App';
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Extract unique first path segments from workspace globs.
 * `packages/*` → `packages`, `apps/web/*` → `apps` (first segment only for multi-system split).
 */
export function workspaceRootsFromGlobs(globs: string[]): string[] {
  const roots = new Set<string>();
  for (const raw of globs) {
    const cleaned = raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/$/, '');
    const first = cleaned.split('/').filter(Boolean)[0];
    if (!first || first.includes('*')) continue;
    roots.add(first);
  }
  return [...roots];
}

export function parseNpmWorkspaces(packageJsonText: string): string[] {
  try {
    const pkg = JSON.parse(packageJsonText) as {
      workspaces?: string[] | { packages?: string[] };
    };
    if (Array.isArray(pkg.workspaces)) return pkg.workspaces;
    if (pkg.workspaces && Array.isArray(pkg.workspaces.packages)) {
      return pkg.workspaces.packages;
    }
  } catch {}
  return [];
}

export function parsePnpmWorkspacePackages(yamlText: string): string[] {
  const packages: string[] = [];
  let inPackages = false;
  for (const line of yamlText.split(/\r?\n/)) {
    if (/^packages:\s*$/.test(line)) {
      inPackages = true;
      continue;
    }
    if (inPackages) {
      if (/^\S/.test(line) && !line.trim().startsWith('#')) {
        inPackages = false;
        continue;
      }
      const match = line.match(/^\s*-\s*['"]?([^'"#\s]+)['"]?\s*$/);
      if (match) packages.push(match[1].trim());
    }
  }
  return packages;
}

export function parseCargoPackageName(cargoTomlText: string): string | null {
  let inPackage = false;
  for (const rawLine of cargoTomlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[')) {
      inPackage = /^\[package\]\s*$/.test(line);
      continue;
    }
    if (!inPackage) continue;
    const match = line.match(/^name\s*=\s*["']([^"']+)["']/);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

function parseCargoWorkspaceMembers(cargoTomlText: string): string[] {
  const members: string[] = [];
  let inWorkspace = false;
  let inMembers = false;

  for (const rawLine of cargoTomlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('[')) {
      inWorkspace = /^\[workspace\]\s*$/.test(line);
      inMembers = false;
      continue;
    }
    if (!inWorkspace) continue;

    if (!inMembers && /^members\s*=\s*\[/.test(line)) {
      inMembers = true;
    }
    if (inMembers) {
      for (const match of line.matchAll(/["']([^"']+)["']/g)) {
        if (match[1]) members.push(match[1].trim());
      }
      if (line.includes(']')) {
        inMembers = false;
      }
    }
  }

  return members;
}

export function readWorkspaceGlobs(cwd: string, fs: SystemDiscoveryFs): string[] {
  const pkgPath = fs.getAbsolutePath(cwd, 'package.json');
  if (fs.exists(pkgPath)) {
    const text = fs.readText(pkgPath);
    if (text) {
      const fromNpm = parseNpmWorkspaces(text);
      if (fromNpm.length > 0) return fromNpm;
    }
  }

  const pnpmPath = fs.getAbsolutePath(cwd, 'pnpm-workspace.yaml');
  if (fs.exists(pnpmPath)) {
    const text = fs.readText(pnpmPath);
    if (text) {
      const fromPnpm = parsePnpmWorkspacePackages(text);
      if (fromPnpm.length > 0) return fromPnpm;
    }
  }

  const cargoPath = fs.getAbsolutePath(cwd, 'Cargo.toml');
  if (fs.exists(cargoPath)) {
    const text = fs.readText(cargoPath);
    if (text) return parseCargoWorkspaceMembers(text);
  }

  return [];
}

/** Solution file name at the repo root, without the `.sln` suffix. */
export function readSolutionName(cwd: string, fs: SystemDiscoveryFs): string | undefined {
  const solutions = fs
    .listDirectoryNames(cwd)
    .filter(name => name.toLowerCase().endsWith('.sln'))
    .sort((left, right) => left.localeCompare(right));
  if (solutions.length === 0) return undefined;

  const directory = cwd.split(/[\\/]/).filter(Boolean).pop()?.toLowerCase();
  const matched = directory
    ? solutions.find(name => name.slice(0, -4).toLowerCase() === directory)
    : undefined;
  const chosen = matched ?? solutions[0];
  const base = chosen?.slice(0, -4).trim();
  return base && base.length > 0 ? base : undefined;
}

export function readPackageName(cwd: string, fs: SystemDiscoveryFs): string | undefined {
  const candidates = ['package.json', 'app/package.json'];
  for (const relativePath of candidates) {
    const pkgPath = fs.getAbsolutePath(cwd, relativePath);
    if (!fs.exists(pkgPath)) continue;
    const text = fs.readText(pkgPath);
    if (!text) continue;
    try {
      const name = JSON.parse(text).name as string | undefined;
      if (!name || name === 'root') continue;
      return name.includes('/') ? name.split('/').pop() : name;
    } catch {}
  }
  return undefined;
}
