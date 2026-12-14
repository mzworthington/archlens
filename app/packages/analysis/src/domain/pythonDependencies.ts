import type { SystemDependency, SystemNode } from '@archlens/core';
import { EntityRef, slugify } from '@archlens/core';
import {
  componentMapKey,
  resolveContainerFromPath,
  type ResolveContainerOptions,
} from './containerGrouping';
import {
  formatFolderComponentName,
  meaningfulDirSegments,
  type ComponentIdentity,
} from './folderComponentRollup';
import { pushUniqueDependency } from './modelExtractorHelpers';
import { dependencyTypeForTarget } from './nodeTypeHydrator';
import type { ParsedImport, ParsedSourceFile } from './types';

const PYTHON_LAYOUT_ROOTS = new Set(['src', 'lib', 'app', 'source', 'sources']);

const PYTHON_STRIP_EXTENSION = /\.py$/i;

/** Common Python stdlib top-level modules - skip when not in the repo index. */
const PYTHON_STDLIB_MODULES = new Set([
  'abc',
  'argparse',
  'ast',
  'asyncio',
  'collections',
  'contextlib',
  'copy',
  'csv',
  'dataclasses',
  'datetime',
  'decimal',
  'enum',
  'functools',
  'hashlib',
  'http',
  'importlib',
  'inspect',
  'io',
  'itertools',
  'json',
  'logging',
  'math',
  'os',
  'pathlib',
  're',
  'socket',
  'sqlite3',
  'string',
  'subprocess',
  'sys',
  'tempfile',
  'textwrap',
  'threading',
  'time',
  'typing',
  'unittest',
  'urllib',
  'uuid',
  'warnings',
  'xml',
]);

export type PythonModuleTarget = {
  containerId: string;
  componentId: string;
  fileEntityRef?: string;
};

export function isPythonSourcePath(relativePath: string): boolean {
  return relativePath.replace(/\\/g, '/').toLowerCase().endsWith('.py');
}

const PYPROJECT_PACKAGE_ROOT_KEYS: ReadonlyArray<{
  section: string;
  key: string;
}> = [
  { section: 'tool.setuptools.packages.find', key: 'where' },
  { section: 'tool.pytest.ini_options', key: 'pythonpath' },
  { section: 'tool.ruff', key: 'src' },
];

/** Extract setuptools/pytest/ruff package roots from a pyproject.toml body. */
export function parsePythonPackageRootsFromPyproject(text: string): string[] {
  const roots = new Set<string>();
  const sections = splitTomlSections(text);
  for (const { section, key } of PYPROJECT_PACKAGE_ROOT_KEYS) {
    const body = sections.get(section.toLowerCase());
    if (!body) continue;
    const values = readTomlStringArray(body, key);
    for (const value of values) {
      const root = normalizePackageRoot(value);
      if (root) roots.add(root);
    }
  }
  return [...roots];
}

function splitTomlSections(text: string): Map<string, string> {
  const sections = new Map<string, string>();
  let current: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (current) sections.set(current, buf.join('\n'));
    buf = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const header = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (header) {
      flush();
      current = (header[1] ?? '').trim().toLowerCase();
      continue;
    }
    if (current) buf.push(line);
  }
  flush();
  return sections;
}

function readTomlStringArray(sectionBody: string, key: string): string[] {
  const keyPattern = new RegExp(`^\\s*${escapeRegExp(key)}\\s*=\\s*\\[([^\\]]*)\\]`, 'im');
  const match = sectionBody.match(keyPattern);
  if (!match?.[1]) return [];
  const values: string[] = [];
  for (const raw of match[1].matchAll(/["']([^"']+)["']/g)) {
    if (raw[1]) values.push(raw[1]);
  }
  return values;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Infer setuptools-style package roots when pyproject is unavailable.
 * Aligns importable top-level packages (`monitor`, `gpio_pi`) with the path
 * prefix that sits above them (`monitor/api`, `monitor/device/pi`).
 */
export function inferPythonPackageRoots(
  sourceFiles: readonly { relativePath: string; imports?: readonly ParsedImport[] }[]
): string[] {
  const importRoots = new Set<string>();
  for (const file of sourceFiles) {
    if (!isPythonSourcePath(file.relativePath)) continue;
    for (const imp of file.imports ?? []) {
      const specifier = imp.moduleSpecifier;
      if (!specifier || specifier.startsWith('.') || isPythonStdlibModule(specifier)) continue;
      const root = specifier.split('.')[0];
      if (root) importRoots.add(root);
    }
  }
  if (importRoots.size === 0) return [];

  const roots = new Set<string>();
  for (const file of sourceFiles) {
    if (!isPythonSourcePath(file.relativePath)) continue;
    let parts = file.relativePath
      .replace(/\\/g, '/')
      .replace(/\.py$/i, '')
      .split('/')
      .filter(Boolean);
    if (parts[parts.length - 1] === '__init__') {
      parts = parts.slice(0, -1);
    }
    let lastPackageIdx = -1;
    for (let i = 0; i < parts.length; i++) {
      if (importRoots.has(parts[i]!)) lastPackageIdx = i;
    }
    if (lastPackageIdx > 0) {
      roots.add(parts.slice(0, lastPackageIdx).join('/'));
    }
  }
  return [...roots];
}

function normalizePackageRoot(value: string): string {
  let root = value.replace(/\\/g, '/').trim();
  if (root.startsWith('./')) root = root.slice(2);
  while (root.endsWith('/')) root = root.slice(0, -1);
  return root;
}

function stripPythonPackageRoot(parts: string[], packageRoots: readonly string[]): string[] {
  if (packageRoots.length === 0 || parts.length === 0) return parts;
  const path = parts.join('/');
  const sorted = [...packageRoots]
    .map(normalizePackageRoot)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const root of sorted) {
    if (path === root) return [];
    if (path.startsWith(`${root}/`)) {
      return parts.slice(root.split('/').filter(Boolean).length);
    }
  }
  return parts;
}

/** Container identity for Python: skip a shared src-layout distribution package so layers become peers. */
export function resolvePythonContainerFromPath(
  relativePath: string,
  options: ResolveContainerOptions = {},
  distributionPackage?: string | null
): { containerId: string; displayName: string } {
  const generic = resolveContainerFromPath(relativePath, options);
  if (!distributionPackage) return generic;

  const parts = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const layoutIdx = parts.findIndex(part => PYTHON_LAYOUT_ROOTS.has(part.toLowerCase()));
  if (layoutIdx < 0) return generic;

  const distribution = parts[layoutIdx + 1];
  const layer = parts[layoutIdx + 2];
  if (!distribution || !layer || parts.length < layoutIdx + 4) return generic;
  if (distribution !== distributionPackage) return generic;
  if (generic.containerId !== slugify(distribution)) return generic;

  return { containerId: slugify(layer), displayName: layer };
}

export function sharedPythonDistributionPackage(
  sourceFiles: readonly { relativePath: string }[],
  packageRoots: readonly string[] = []
): string | null {
  const layersByRoot = new Map<string, Set<string>>();
  for (const file of sourceFiles) {
    if (!isPythonSourcePath(file.relativePath)) continue;
    const modulePath = modulePathFromPythonFile(file.relativePath, packageRoots);
    if (!modulePath) continue;
    const parts = modulePath.split('.').filter(Boolean);
    const root = parts[0];
    const layer = parts[1];
    if (!root || !layer) continue;
    const layers = layersByRoot.get(root) ?? new Set<string>();
    layers.add(layer);
    layersByRoot.set(root, layers);
  }
  if (layersByRoot.size !== 1) return null;
  const [root, layers] = [...layersByRoot.entries()][0]!;
  return layers.size >= 2 ? root : null;
}

export function modulePathFromPythonFile(
  relativePath: string,
  packageRoots: readonly string[] = []
): string | null {
  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.endsWith('.py')) return null;

  let parts = normalized.slice(0, -3).split('/').filter(Boolean);
  if (parts[parts.length - 1] === '__init__') {
    parts = parts.slice(0, -1);
  }

  parts = stripPythonPackageRoot(parts, packageRoots);

  while (parts.length > 0 && PYTHON_LAYOUT_ROOTS.has(parts[0]!.toLowerCase())) {
    parts.shift();
  }

  if (parts.length === 0) return null;
  return parts.join('.');
}

function shouldSkipPythonFile(relativePath: string, baseName: string): boolean {
  const normalized = relativePath.replace(/\\/g, '/');
  if (/\/migrations\//i.test(normalized)) return true;
  if (baseName === 'conftest') return true;
  if (baseName === 'setup') return true;
  return false;
}

export function resolvePythonComponent(
  relativePath: string,
  baseName: string
): ComponentIdentity | null {
  if (shouldSkipPythonFile(relativePath, baseName)) return null;

  const meaningful = meaningfulDirSegments(relativePath, {
    layoutRoots: PYTHON_LAYOUT_ROOTS,
    stripExtension: PYTHON_STRIP_EXTENSION,
  });

  if (meaningful.length === 0) {
    const leaf = slugify(baseName);
    return { componentId: leaf, componentName: formatFolderComponentName(leaf) };
  }

  const parentFolder = meaningful[meaningful.length - 1]!;
  const componentId = slugify(parentFolder);
  return { componentId, componentName: formatFolderComponentName(componentId) };
}

function pythonPackageContext(relativePath: string, modulePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/');
  if (normalized.endsWith('/__init__.py') || normalized.endsWith('__init__.py')) {
    return modulePath;
  }

  const parts = modulePath.split('.');
  return parts.length > 1 ? parts.slice(0, -1).join('.') : '';
}

function resolveRelativePythonImport(packageContext: string, specifier: string): string | null {
  let dots = 0;
  while (dots < specifier.length && specifier[dots] === '.') dots++;
  if (dots === 0) return null;

  const rest = specifier.slice(dots);
  const baseParts = packageContext ? packageContext.split('.').filter(Boolean) : [];
  const levelsUp = dots - 1;
  if (levelsUp > baseParts.length) return null;

  const resolved = baseParts.slice(0, baseParts.length - levelsUp);
  if (rest) {
    resolved.push(...rest.split('.').filter(Boolean));
  }

  return resolved.length > 0 ? resolved.join('.') : null;
}

function isPythonStdlibModule(moduleSpecifier: string): boolean {
  if (moduleSpecifier.startsWith('.')) return false;
  const root = moduleSpecifier.split('.')[0] ?? moduleSpecifier;
  return PYTHON_STDLIB_MODULES.has(root);
}

function pythonIndexRoots(index: Map<string, PythonModuleTarget>): Set<string> {
  const roots = new Set<string>();
  for (const modulePath of index.keys()) {
    const root = modulePath.split('.')[0];
    if (root) roots.add(root);
  }
  return roots;
}

function lookupPythonModulePrefix(
  specifier: string,
  index: Map<string, PythonModuleTarget>
): PythonModuleTarget | undefined {
  const parts = specifier.split('.').filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const candidate = parts.slice(0, i).join('.');
    const found = index.get(candidate);
    if (found) return found;
  }
  return undefined;
}

function resolvePythonModuleTarget(
  specifier: string,
  index: Map<string, PythonModuleTarget>,
  exactOnly = false
): PythonModuleTarget | undefined {
  const direct = exactOnly ? index.get(specifier) : lookupPythonModulePrefix(specifier, index);
  if (direct) return direct;

  // Scan roots inside a src-layout package drop the distribution name from paths
  // (`features/library.py`) while imports still use `romini.features.library`.
  const roots = pythonIndexRoots(index);
  const parts = specifier.split('.').filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    if (!roots.has(parts[i]!)) continue;
    const remainder = parts.slice(i);
    if (remainder.length < 2) return undefined;
    const remainderSpec = remainder.join('.');
    return exactOnly ? index.get(remainderSpec) : lookupPythonModulePrefix(remainderSpec, index);
  }
  return undefined;
}

function resolvePythonSpecifier(
  relativePath: string,
  moduleSpecifier: string,
  index: Map<string, PythonModuleTarget>,
  exactOnly = false,
  packageRoots: readonly string[] = []
): PythonModuleTarget | undefined {
  if (isPythonStdlibModule(moduleSpecifier)) return undefined;

  const currentModule = modulePathFromPythonFile(relativePath, packageRoots);
  if (!currentModule) return undefined;

  let resolvedSpecifier = moduleSpecifier;
  if (moduleSpecifier.startsWith('.')) {
    const packageContext = pythonPackageContext(relativePath, currentModule);
    const relative = resolveRelativePythonImport(packageContext, moduleSpecifier);
    if (!relative) return undefined;
    resolvedSpecifier = relative;
  }

  return resolvePythonModuleTarget(resolvedSpecifier, index, exactOnly);
}

export function resolvePythonImport(
  relativePath: string,
  moduleSpecifier: string,
  index: Map<string, PythonModuleTarget>,
  packageRoots: readonly string[] = []
): PythonModuleTarget | undefined {
  return resolvePythonSpecifier(relativePath, moduleSpecifier, index, false, packageRoots);
}

function joinPythonSubmoduleSpecifier(baseSpecifier: string, importedName: string): string {
  if (baseSpecifier.endsWith('.')) {
    return `${baseSpecifier}${importedName}`;
  }
  return `${baseSpecifier}.${importedName}`;
}

function resolvePythonImportTargets(
  relativePath: string,
  imp: ParsedImport,
  index: Map<string, PythonModuleTarget>,
  packageRoots: readonly string[] = []
): PythonModuleTarget[] {
  if (isPythonStdlibModule(imp.moduleSpecifier)) return [];

  if (imp.importedNames && imp.importedNames.length > 0) {
    const matched: PythonModuleTarget[] = [];
    const seen = new Set<string>();
    for (const name of imp.importedNames) {
      const candidate = joinPythonSubmoduleSpecifier(imp.moduleSpecifier, name);
      const target = resolvePythonSpecifier(relativePath, candidate, index, true, packageRoots);
      if (!target) continue;
      const key = `${target.containerId}/${target.componentId}/${target.fileEntityRef ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matched.push(target);
    }
    if (matched.length > 0) return matched;
  }

  const fallback = resolvePythonImport(relativePath, imp.moduleSpecifier, index, packageRoots);
  return fallback ? [fallback] : [];
}

/**
 * Merge pyproject roots with import-based inference.
 * Explicit roots only apply when they actually prefix a scanned Python file,
 * so a leftover root-level `src` entry cannot block nested `where` layouts.
 */
export function resolvePythonPackageRoots(
  sourceFiles: readonly { relativePath: string; imports?: readonly ParsedImport[] }[],
  explicitRoots: readonly string[] = []
): string[] {
  const applicableExplicit = explicitRoots
    .map(normalizePackageRoot)
    .filter(Boolean)
    .filter(root =>
      sourceFiles.some(file => {
        if (!isPythonSourcePath(file.relativePath)) return false;
        const path = file.relativePath.replace(/\\/g, '/');
        return path === root || path.startsWith(`${root}/`);
      })
    );
  return [...new Set([...applicableExplicit, ...inferPythonPackageRoots(sourceFiles)])];
}

function resolvePackageRootsForFiles(
  sourceFiles: ParsedSourceFile[],
  explicitRoots?: readonly string[]
): string[] {
  return resolvePythonPackageRoots(sourceFiles, explicitRoots ?? []);
}

export function buildPythonModuleIndex(
  sourceFiles: ParsedSourceFile[],
  resolveOptions: ResolveContainerOptions,
  filepathToFileEntityRef?: ReadonlyMap<string, string>,
  packageRoots?: readonly string[]
): Map<string, PythonModuleTarget> {
  const index = new Map<string, PythonModuleTarget>();
  const roots = resolvePackageRootsForFiles(sourceFiles, packageRoots);
  const distributionPackage = sharedPythonDistributionPackage(sourceFiles, roots);

  for (const file of sourceFiles) {
    if (!isPythonSourcePath(file.relativePath)) continue;

    const modulePath = modulePathFromPythonFile(file.relativePath, roots);
    if (!modulePath) continue;

    const componentIdentity = resolvePythonComponent(file.relativePath, file.baseName);
    if (!componentIdentity) continue;
    const { containerId } = resolvePythonContainerFromPath(
      file.relativePath,
      resolveOptions,
      distributionPackage
    );
    index.set(modulePath, {
      containerId,
      componentId: componentIdentity.componentId,
      fileEntityRef: filepathToFileEntityRef?.get(file.relativePath),
    });
  }

  return index;
}

function pushContainerDependency(
  containerDependencies: SystemDependency[],
  parentRef: string,
  fromContainerId: string,
  toContainerId: string
) {
  if (!fromContainerId || !toContainerId || fromContainerId === toContainerId) return;

  const fromRef = EntityRef.child(parentRef, fromContainerId);
  const toRef = EntityRef.child(parentRef, toContainerId);
  const exists = containerDependencies.some(d => d.from === fromRef && d.to === toRef);
  if (exists) return;

  containerDependencies.push({
    from: fromRef,
    to: toRef,
    type: 'inter-container',
  });
}

export function extractPythonDependencies(
  parentRef: string,
  sourceFiles: ParsedSourceFile[],
  componentNodesMap: Map<string, SystemNode>,
  resolveOptions: ResolveContainerOptions,
  filepathToFileEntityRef?: ReadonlyMap<string, string>,
  packageRoots?: readonly string[]
): {
  componentDependencies: SystemDependency[];
  containerDependencies: SystemDependency[];
  fileLevelDependencies: SystemDependency[];
} {
  const componentDependencies: SystemDependency[] = [];
  const containerDependencies: SystemDependency[] = [];
  const fileLevelDependencies: SystemDependency[] = [];
  const roots = resolvePackageRootsForFiles(sourceFiles, packageRoots);
  const moduleIndex = buildPythonModuleIndex(
    sourceFiles,
    resolveOptions,
    filepathToFileEntityRef,
    roots
  );
  const distributionPackage = sharedPythonDistributionPackage(sourceFiles, roots);

  for (const file of sourceFiles) {
    if (!isPythonSourcePath(file.relativePath)) continue;

    const fromIdentity = resolvePythonComponent(file.relativePath, file.baseName);
    if (!fromIdentity) continue;
    const { containerId: fromContainerId } = resolvePythonContainerFromPath(
      file.relativePath,
      resolveOptions,
      distributionPackage
    );
    const fromComponent = componentNodesMap.get(
      componentMapKey(fromContainerId, fromIdentity.componentId)
    );
    if (!fromComponent) continue;

    const fromFileRef = filepathToFileEntityRef?.get(file.relativePath);

    for (const imp of file.imports) {
      for (const target of resolvePythonImportTargets(file.relativePath, imp, moduleIndex, roots)) {
        const toComponent = componentNodesMap.get(
          componentMapKey(target.containerId, target.componentId)
        );
        if (!toComponent) continue;

        const edge = dependencyTypeForTarget(toComponent);
        const toFileRef = target.fileEntityRef ?? toComponent.entityRef;
        if (fromFileRef && toFileRef && fromFileRef !== toFileRef) {
          pushUniqueDependency(fileLevelDependencies, {
            from: fromFileRef,
            to: toFileRef,
            type: edge.type,
            description: edge.description,
          });
        }

        if (fromComponent.entityRef === toComponent.entityRef) continue;

        const edgeExists = componentDependencies.some(
          d => d.from === fromComponent.entityRef && d.to === toComponent.entityRef
        );
        if (!edgeExists) {
          componentDependencies.push({
            from: fromComponent.entityRef,
            to: toComponent.entityRef,
            type: edge.type,
            description: edge.description,
          });
        }

        pushContainerDependency(
          containerDependencies,
          parentRef,
          fromContainerId,
          target.containerId
        );
      }
    }
  }

  return { componentDependencies, containerDependencies, fileLevelDependencies };
}
