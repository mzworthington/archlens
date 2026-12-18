import type { SystemNode, SystemSchema } from '@archlens/core';
import { isExternalNodeVisible } from '../forensics/externalNodeVisibility';

export type LoadedSystemRef = {
  path: string;
  name: string;
  schema: SystemSchema;
};

export type WorkspaceSearchHit = {
  node: SystemNode;
  diagramName: string;
  diagramPath: string;
  isCurrentDiagram: boolean;
};

export type WorkspaceSearchOptions = {
  showTests: boolean;
  showUpstreamExternals: boolean;
  showDownstreamExternals: boolean;
  /**
   * Every diagram in the workspace, including ones not yet opened.
   * Loaded diagrams override the same path so the open canvas stays current.
   */
  codebaseSystems?: readonly LoadedSystemRef[];
};

function systemsInSearchOrder(
  loadedSystems: readonly LoadedSystemRef[],
  codebaseSystems: readonly LoadedSystemRef[] | undefined
): LoadedSystemRef[] {
  if (!codebaseSystems || codebaseSystems.length === 0) return [...loadedSystems];

  const byPath = new Map<string, LoadedSystemRef>();
  for (const system of codebaseSystems) {
    byPath.set(system.path, system);
  }
  for (const system of loadedSystems) {
    byPath.set(system.path, system);
  }
  return [...byPath.values()];
}

function nodeMatchesQuery(node: SystemNode, query: string): boolean {
  const matchName = node.name?.toLowerCase().includes(query);
  const matchId = node.entityRef?.toLowerCase().includes(query);
  const matchType = node.type?.toLowerCase().includes(query);
  const matchProps =
    node.properties &&
    Object.values(node.properties).some(val => String(val).toLowerCase().includes(query));
  return Boolean(matchName || matchId || matchType || matchProps);
}

/**
 * Search every node in the current diagram first, then every other node in the
 * workspace. Hits from the active diagram are returned first; remaining matches
 * are sorted by node name.
 */
export function searchWorkspaceNodes(
  loadedSystems: LoadedSystemRef[],
  currentFilePath: string | null | undefined,
  query: string,
  options: WorkspaceSearchOptions
): WorkspaceSearchHit[] {
  const q = query.trim().toLowerCase();
  const systems = systemsInSearchOrder(loadedSystems, options.codebaseSystems);
  if (!q || systems.length === 0) return [];

  const hitsByRef = new Map<string, WorkspaceSearchHit>();

  for (const system of systems) {
    const isCurrentDiagram = Boolean(currentFilePath && system.path === currentFilePath);
    for (const node of system.schema.nodes) {
      const ref = node.entityRef;
      if (!ref) continue;
      if (!options.showTests && node.isTest) continue;
      if (
        node.external &&
        !isExternalNodeVisible(
          ref,
          system.schema,
          options.showUpstreamExternals,
          options.showDownstreamExternals
        )
      ) {
        continue;
      }
      if (!nodeMatchesQuery(node, q)) continue;

      const hit: WorkspaceSearchHit = {
        node,
        diagramName: system.schema.name || system.name,
        diagramPath: system.path,
        isCurrentDiagram,
      };

      const existing = hitsByRef.get(ref);
      if (!existing || (hit.isCurrentDiagram && !existing.isCurrentDiagram)) {
        hitsByRef.set(ref, hit);
      }
    }
  }

  return [...hitsByRef.values()].sort((a, b) => {
    if (a.isCurrentDiagram !== b.isCurrentDiagram) {
      return a.isCurrentDiagram ? -1 : 1;
    }
    const nameCmp = (a.node.name || '').localeCompare(b.node.name || '', undefined, {
      sensitivity: 'base',
    });
    if (nameCmp !== 0) return nameCmp;
    return (a.node.entityRef || '').localeCompare(b.node.entityRef || '', undefined, {
      sensitivity: 'base',
    });
  });
}
