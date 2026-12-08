import {
  normalizeWorkspaceFilepath,
  type SourceProvenance,
  type SystemDependency,
  type SystemNode,
  type SystemSchema,
} from '@archlens/core';

export type FileDependencyDirection = 'upstream' | 'downstream';

export interface FileDependencyItem {
  entityRef: string;
  name: string;
  filepath: string;
  nodeType: SystemNode['type'];
  direction: FileDependencyDirection;
  hop: number;
  dependencyType?: SystemDependency['type'];
  description?: string;
  source?: SourceProvenance;
}

export interface FileDependenciesResult {
  currentNodeName?: string;
  upstream: FileDependencyItem[];
  downstream: FileDependencyItem[];
}

interface SystemLike {
  schema: SystemSchema;
}

interface EdgeTarget {
  ref: string;
  dependencyType?: SystemDependency['type'];
  description?: string;
}

function getNodeFilepath(node: SystemNode | undefined): string | undefined {
  const raw = node?.properties?.filepath;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

function findMatchingSystemAndRefs(
  normalizedPath: string,
  schema: SystemSchema,
  loadedSystems: ReadonlyArray<SystemLike>
): { activeSchema: SystemSchema; startRefs: string[]; currentNodeName?: string } {
  const inPrimary = schema.nodes.filter(node => {
    const fp = getNodeFilepath(node);
    return fp ? normalizeWorkspaceFilepath(fp) === normalizedPath : false;
  });

  if (inPrimary.length > 0) {
    return {
      activeSchema: schema,
      startRefs: inPrimary.map(n => n.entityRef),
      currentNodeName: inPrimary[0]?.name,
    };
  }

  for (const sys of loadedSystems) {
    const matches = sys.schema.nodes.filter(node => {
      const fp = getNodeFilepath(node);
      return fp ? normalizeWorkspaceFilepath(fp) === normalizedPath : false;
    });
    if (matches.length > 0) {
      return {
        activeSchema: sys.schema,
        startRefs: matches.map(n => n.entityRef),
        currentNodeName: matches[0]?.name,
      };
    }
  }

  return { activeSchema: schema, startRefs: [] };
}

function buildLoadedNodeIndex(loadedSystems: ReadonlyArray<SystemLike>) {
  const byRef = new Map<string, { node: SystemNode; source?: SourceProvenance }>();
  for (const sys of loadedSystems) {
    for (const node of sys.schema.nodes) {
      if (node.external) continue;
      if (!byRef.has(node.entityRef)) {
        byRef.set(node.entityRef, { node, source: sys.schema.source });
      }
    }
  }
  return byRef;
}

function collectDirection(
  direction: FileDependencyDirection,
  startRefs: string[],
  currentNormalizedPath: string,
  adjacency: Map<string, EdgeTarget[]>,
  nodeByRef: Map<string, SystemNode>,
  loadedNodeByRef: Map<string, { node: SystemNode; source?: SourceProvenance }>,
  defaultSource: SourceProvenance | undefined,
  showTests: boolean
): FileDependencyItem[] {
  const visitedRefs = new Set<string>(startRefs);
  const byFilepath = new Map<string, FileDependencyItem>();
  const queue: Array<{ ref: string; hop: number; edge?: EdgeTarget }> = [];

  for (const startRef of startRefs) {
    for (const edge of adjacency.get(startRef) ?? []) {
      if (!visitedRefs.has(edge.ref)) {
        queue.push({ ref: edge.ref, hop: 1, edge });
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++]!;
    if (visitedRefs.has(current.ref)) continue;
    visitedRefs.add(current.ref);

    const localNode = nodeByRef.get(current.ref);
    const catalogEntry = loadedNodeByRef.get(current.ref);
    const resolvedNode = localNode ?? catalogEntry?.node;

    if (resolvedNode && (showTests || !resolvedNode.isTest)) {
      const rawFilepath = getNodeFilepath(localNode) ?? getNodeFilepath(catalogEntry?.node);
      if (rawFilepath) {
        const normalized = normalizeWorkspaceFilepath(rawFilepath);
        if (normalized !== currentNormalizedPath && !byFilepath.has(normalized)) {
          byFilepath.set(normalized, {
            entityRef: resolvedNode.entityRef,
            name: resolvedNode.name || resolvedNode.entityRef,
            filepath: rawFilepath,
            nodeType: resolvedNode.type,
            direction,
            hop: current.hop,
            dependencyType: current.edge?.dependencyType,
            description: current.edge?.description,
            source: catalogEntry?.source ?? defaultSource,
          });
        }
      }
    }

    for (const nextEdge of adjacency.get(current.ref) ?? []) {
      if (!visitedRefs.has(nextEdge.ref)) {
        queue.push({ ref: nextEdge.ref, hop: current.hop + 1, edge: nextEdge });
      }
    }
  }

  return Array.from(byFilepath.values()).sort(
    (a, b) => a.hop - b.hop || a.name.localeCompare(b.name) || a.filepath.localeCompare(b.filepath)
  );
}

/**
 * Resolve navigable upstream and downstream file dependencies for a given filepath
 * using the active schema and optional workspace catalog systems.
 */
export function resolveFileDependencies(params: {
  filepath?: string;
  schema: SystemSchema;
  loadedSystems?: ReadonlyArray<SystemLike>;
  showTests?: boolean;
}): FileDependenciesResult {
  const { filepath, schema, loadedSystems = [], showTests = true } = params;
  if (!filepath?.trim()) {
    return { upstream: [], downstream: [] };
  }

  const normalizedPath = normalizeWorkspaceFilepath(filepath);
  const { activeSchema, startRefs, currentNodeName } = findMatchingSystemAndRefs(
    normalizedPath,
    schema,
    loadedSystems
  );

  if (startRefs.length === 0) {
    return { upstream: [], downstream: [] };
  }

  const nodeByRef = new Map<string, SystemNode>();
  for (const node of activeSchema.nodes) {
    nodeByRef.set(node.entityRef, node);
  }

  const incoming = new Map<string, EdgeTarget[]>();
  const outgoing = new Map<string, EdgeTarget[]>();
  for (const dep of activeSchema.dependencies) {
    const outList = outgoing.get(dep.from) ?? [];
    outList.push({ ref: dep.to, dependencyType: dep.type, description: dep.description });
    outgoing.set(dep.from, outList);

    const inList = incoming.get(dep.to) ?? [];
    inList.push({ ref: dep.from, dependencyType: dep.type, description: dep.description });
    incoming.set(dep.to, inList);
  }

  const loadedNodeByRef = buildLoadedNodeIndex(loadedSystems);

  return {
    currentNodeName,
    upstream: collectDirection(
      'upstream',
      startRefs,
      normalizedPath,
      incoming,
      nodeByRef,
      loadedNodeByRef,
      activeSchema.source,
      showTests
    ),
    downstream: collectDirection(
      'downstream',
      startRefs,
      normalizedPath,
      outgoing,
      nodeByRef,
      loadedNodeByRef,
      activeSchema.source,
      showTests
    ),
  };
}
