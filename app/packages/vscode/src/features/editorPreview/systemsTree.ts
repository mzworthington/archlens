import {
  buildCatalogAncestorChain,
  buildWorkspaceCatalogFromYamlFiles,
  parseSchemaFromYaml,
  type C4Level,
  type WorkspaceCatalogEntry,
} from '@archlens/core';
import {
  summarizeBlueprintForensics,
  type BlueprintForensicsSummary,
} from '@archlens/core/forensics';
import { sameEditorPath } from './copyConstants';
import type { BlueprintFile } from './ports';

export interface SystemTreeNode {
  readonly id: string;
  readonly name: string;
  readonly level: C4Level;
  readonly entityRef: string;
  readonly path: string;
  readonly children: readonly SystemTreeNode[];
  readonly hotspotCount?: number;
}

/** Open canvas path, and the selected node when one is in scope. */
export interface SystemTreeScope {
  readonly path?: string;
  readonly entityRef?: string;
}

function visitSystemTree(
  nodes: readonly SystemTreeNode[],
  visit: (node: SystemTreeNode, parent?: SystemTreeNode) => void,
  parent?: SystemTreeNode
): void {
  for (const node of nodes) {
    visit(node, parent);
    visitSystemTree(node.children, visit, node);
  }
}

export function parentIndex(roots: readonly SystemTreeNode[]): ReadonlyMap<string, SystemTreeNode> {
  const parents = new Map<string, SystemTreeNode>();
  visitSystemTree(roots, (node, parent) => {
    if (parent) parents.set(node.id, parent);
  });
  return parents;
}

/**
 * Row to reveal for the current map.
 * A selected node that is itself a diagram wins. Otherwise the open canvas.
 * With only an entity ref, the deepest diagram that owns that node.
 */
export function findScopedSystemNode(
  roots: readonly SystemTreeNode[],
  scope: SystemTreeScope
): SystemTreeNode | undefined {
  let exactOnCanvas: SystemTreeNode | undefined;
  let exact: SystemTreeNode | undefined;
  let canvas: SystemTreeNode | undefined;
  let deepest: SystemTreeNode | undefined;
  visitSystemTree(roots, node => {
    const matchesRef = Boolean(scope.entityRef && node.entityRef === scope.entityRef);
    const matchesPath = Boolean(scope.path && sameEditorPath(node.path, scope.path));
    if (!exactOnCanvas && matchesRef && matchesPath) exactOnCanvas = node;
    if (!exact && matchesRef) exact = node;
    if (!canvas && matchesPath) canvas = node;
    if (
      scope.entityRef &&
      (scope.entityRef === node.entityRef || scope.entityRef.startsWith(`${node.entityRef}/`)) &&
      (!deepest || node.entityRef.length > deepest.entityRef.length)
    ) {
      deepest = node;
    }
  });
  return exactOnCanvas ?? exact ?? canvas ?? deepest;
}

function summarizeFiles(files: readonly BlueprintFile[]): Map<string, BlueprintForensicsSummary> {
  const summaries = new Map<string, BlueprintForensicsSummary>();
  for (const file of files) {
    try {
      summaries.set(file.path, summarizeBlueprintForensics(parseSchemaFromYaml(file.content)));
    } catch {
      // Invalid YAML is already dropped by the catalog builder.
    }
  }
  return summaries;
}

function findCatalogParent(
  entry: WorkspaceCatalogEntry,
  catalog: readonly WorkspaceCatalogEntry[],
  contextEntries: readonly WorkspaceCatalogEntry[]
): WorkspaceCatalogEntry | undefined {
  if (entry.parentEntityRef) {
    const directParent = catalog.find(
      candidate => candidate.entityRef === entry.parentEntityRef && candidate.path !== entry.path
    );
    if (directParent) return directParent;
  }

  const chain = buildCatalogAncestorChain(catalog, entry.entityRef);
  if (chain.length > 1) {
    const parent = chain[chain.length - 2];
    if (parent && parent.path !== entry.path) {
      return parent;
    }
  }

  let deepestPrefixParent: WorkspaceCatalogEntry | undefined;
  for (const candidate of catalog) {
    if (
      candidate.path !== entry.path &&
      entry.entityRef.startsWith(`${candidate.entityRef}/`) &&
      (!deepestPrefixParent || candidate.entityRef.length > deepestPrefixParent.entityRef.length)
    ) {
      deepestPrefixParent = candidate;
    }
  }
  if (deepestPrefixParent) return deepestPrefixParent;

  if (entry.level !== 'context') {
    // Match useBreadcrumbs fallback: a context diagram whose node entityRef owns or prefixes this entry.
    const owningContext = contextEntries.find(
      ctx =>
        ctx.path !== entry.path &&
        ctx.nodeEntityRefs.some(
          nodeRef => entry.entityRef === nodeRef || entry.entityRef.startsWith(`${nodeRef}/`)
        )
    );
    if (owningContext) return owningContext;
  }

  return findFolderParent(entry, catalog);
}

function parentDirectory(filePath: string): string {
  const normalized = filePath.replaceAll('\\', '/');
  const slash = normalized.lastIndexOf('/');
  return slash >= 0 ? normalized.slice(0, slash) : '';
}

function findFolderParent(
  entry: WorkspaceCatalogEntry,
  catalog: readonly WorkspaceCatalogEntry[]
): WorkspaceCatalogEntry | undefined {
  const entryDir = parentDirectory(entry.path);
  if (!entryDir) return undefined;
  let deepest: WorkspaceCatalogEntry | undefined;
  let deepestDirLength = -1;
  for (const candidate of catalog) {
    if (candidate.path === entry.path) continue;
    const candidateDir = parentDirectory(candidate.path);
    if (!candidateDir || candidateDir === entryDir) continue;
    if (entryDir.startsWith(`${candidateDir}/`) && candidateDir.length > deepestDirLength) {
      deepest = candidate;
      deepestDirLength = candidateDir.length;
    }
  }
  return deepest;
}

function wouldCreateCycle(
  childPath: string,
  parentPath: string,
  parentByPath: ReadonlyMap<string, string>
): boolean {
  const seen = new Set<string>([childPath]);
  let current: string | undefined = parentPath;
  while (current) {
    if (seen.has(current)) return true;
    seen.add(current);
    current = parentByPath.get(current);
  }
  return false;
}

function compareEntries(left: WorkspaceCatalogEntry, right: WorkspaceCatalogEntry): number {
  const byName = left.name.localeCompare(right.name);
  if (byName !== 0) return byName;
  return left.path.localeCompare(right.path);
}

export function buildSystemsTree(
  files: readonly BlueprintFile[],
  workspaceName?: string | null
): SystemTreeNode[] {
  if (files.length === 0) return [];

  let catalog: WorkspaceCatalogEntry[];
  try {
    catalog = buildWorkspaceCatalogFromYamlFiles(
      files.map(file => ({ path: file.path, content: file.content })),
      workspaceName
    );
  } catch {
    return [];
  }

  const summaries = summarizeFiles(files);
  const byPath = new Map(catalog.map(entry => [entry.path, entry]));
  const contextEntries = catalog.filter(entry => entry.level === 'context');
  const parentByPath = new Map<string, string>();
  const childrenByPath = new Map<string, WorkspaceCatalogEntry[]>();

  for (const entry of catalog) {
    const parent = findCatalogParent(entry, catalog, contextEntries);
    if (!parent || wouldCreateCycle(entry.path, parent.path, parentByPath)) {
      continue;
    }
    parentByPath.set(entry.path, parent.path);
    const siblings = childrenByPath.get(parent.path) ?? [];
    siblings.push(entry);
    childrenByPath.set(parent.path, siblings);
  }

  const toNode = (entry: WorkspaceCatalogEntry): SystemTreeNode => {
    const summary = summaries.get(entry.path);
    const children = [...(childrenByPath.get(entry.path) ?? [])].sort(compareEntries).map(toNode);
    return {
      id: entry.path,
      name: entry.name,
      level: entry.level,
      entityRef: entry.entityRef,
      path: entry.path,
      hotspotCount: summary?.hotspotCount ?? 0,
      children,
    };
  };

  return catalog
    .filter(entry => !parentByPath.has(entry.path) && byPath.has(entry.path))
    .sort(compareEntries)
    .map(toNode);
}
