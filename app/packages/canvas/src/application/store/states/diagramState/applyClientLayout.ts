import { hasGroupedLayout } from '@archlens/core/layout';
import {
  mapDomainNodesToRFNodes,
  refreshGroupBoundsFromChildren,
  getNodeDimensions,
  sortNodesForReactFlow,
  layoutGroupedDomainNodes,
  repositionExternalRfNodes,
  type BlueprintRFNode,
} from '../../layoutUtils';
import { computeClientLayout } from '../../../layout/computeClientLayout';
import { buildCanvasVisibleNodes } from '../../../layout/canvasVisibleGraph';
import { isDependencyFocusMode } from '../../../forensics/dependencyViewMode';
import { applyStateUpdates } from './applyStateUpdates';
import type { DiagramStateDeps } from './types';
import type { ResilienceState } from '../resilienceState';
import type { BlueprintStoreSet } from '../../store';

type SetFn = BlueprintStoreSet;
type GetFn = () => DiagramStateDeps & Partial<ResilienceState>;

function mergeLaidOutNodes(
  allNodes: BlueprintRFNode[],
  laidOutVisible: BlueprintRFNode[]
): BlueprintRFNode[] {
  const byId = new Map(laidOutVisible.map(n => [n.id, n]));
  return sortNodesForReactFlow(
    allNodes.map(n => {
      const updated = byId.get(n.id);
      if (!updated) return n;
      return {
        ...n,
        position: updated.position,
        ...(updated.style ? { style: updated.style } : {}),
        ...(updated.width !== undefined ? { width: updated.width } : {}),
        ...(updated.height !== undefined ? { height: updated.height } : {}),
      };
    })
  );
}

function hasGeometryChanges(prevNodes: BlueprintRFNode[], nextNodes: BlueprintRFNode[]): boolean {
  const prevById = new Map(prevNodes.map(n => [n.id, n]));
  return nextNodes.some(n => {
    const prev = prevById.get(n.id);
    if (!prev) return true;
    return (
      n.position.x !== prev.position.x ||
      n.position.y !== prev.position.y ||
      (n.style as { width?: number })?.width !== (prev.style as { width?: number })?.width ||
      (n.style as { height?: number })?.height !== (prev.style as { height?: number })?.height
    );
  });
}

export function createApplyClientLayout(set: SetFn, get: GetFn) {
  return async (
    options: {
      signal?: AbortSignal;
      persistToSchema?: boolean;
      clearSavedPositions?: boolean;
      recordHistory?: boolean;
      engine?: import('../../../../core').LayoutEngineId;
    } = {}
  ) => {
    const {
      signal,
      persistToSchema = false,
      clearSavedPositions = false,
      recordHistory = true,
      engine: engineOverride,
    } = options;
    const syncToStorage = persistToSchema || clearSavedPositions;
    const state = get();
    const {
      layoutEngine,
      layoutRegistry,
      nodes,
      edges,
      schema,
      loadedSystems,
      showTests,
      showUpstreamExternals,
      showDownstreamExternals,
      selectedNodeId,
      dependencyViewMode,
      isResilienceMode = false,
      resilienceSimulationScope,
      showCoupling,
      expandedExternalHub,
    } = state;
    if (!schema?.nodes || !nodes) return;
    if (signal?.aborted) return;

    const simulationScopeSet =
      isResilienceMode && resilienceSimulationScope?.length
        ? new Set(resilienceSimulationScope)
        : null;

    const scopeToVisibleFocus =
      (isDependencyFocusMode(dependencyViewMode) && !isResilienceMode && !!selectedNodeId) ||
      showCoupling ||
      !!simulationScopeSet;

    const visibleNodes = scopeToVisibleFocus
      ? buildCanvasVisibleNodes({
          nodes,
          edges,
          schema,
          loadedSystems,
          showTests,
          showUpstreamExternals,
          showDownstreamExternals,
          selectedNodeId,
          dependencyViewMode,
          isResilienceMode,
          simulationScopeSet,
          showCoupling,
          expandedExternalHub,
        })
      : nodes.filter(n => showTests || !n.data.isTest);
    if (visibleNodes.length === 0) return;

    const visibleNodeIds = new Set(visibleNodes.map(n => n.id));
    const grouped = hasGroupedLayout(schema.nodes);
    const engine = engineOverride ?? layoutEngine ?? 'dagre';

    if (grouped) {
      const visibleDomainNodes = schema.nodes.filter(n => visibleNodeIds.has(n.entityRef));
      const visibleDomainRefs = new Set(visibleDomainNodes.map(n => n.entityRef));
      const visibleDomainDeps = (schema.dependencies ?? []).filter(
        d => visibleDomainRefs.has(d.from) && visibleDomainRefs.has(d.to)
      );

      const laidOut = await layoutGroupedDomainNodes(
        visibleDomainNodes,
        visibleDomainDeps,
        engine,
        layoutRegistry,
        { forceEngine: syncToStorage }
      );
      if (signal?.aborted) return;

      const laidOutVisibleRf = refreshGroupBoundsFromChildren(mapDomainNodesToRFNodes(laidOut));
      const nextNodes = mergeLaidOutNodes(nodes, laidOutVisibleRf);
      if (clearSavedPositions) {
        set({ layoutCustomized: false });
      } else if (persistToSchema) {
        get().markLayoutCustomized();
      }
      if (recordHistory) {
        get().recordHistory();
      }
      applyStateUpdates(set, get, nextNodes, edges, undefined, undefined, undefined, undefined, {
        syncWorkingCopy: syncToStorage,
      });
      if (syncToStorage) {
        get().requestFitView();
      }
      return;
    }

    const packedVisible = refreshGroupBoundsFromChildren(visibleNodes);
    const topLevelNodes = packedVisible.filter(n => !n.parentId);
    const layoutNodes = topLevelNodes.filter(n => !n.data.external);
    const layoutNodeIds = new Set(layoutNodes.map(n => n.id));
    const layoutInput = layoutNodes.map(n => {
      const dims = getNodeDimensions(n);
      return {
        id: n.id,
        measured: n.measured,
        width: dims.width,
        height: dims.height,
      };
    });

    const topLevelEdges = edges
      .filter(e => layoutNodeIds.has(e.source) && layoutNodeIds.has(e.target))
      .map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        ...(typeof e.label === 'string' && e.label ? { label: e.label } : {}),
      }));

    const keep = new Map<string, { x: number; y: number }>();
    for (const node of layoutNodes) {
      keep.set(node.id, node.position);
    }

    const positions = await computeClientLayout(
      engine,
      layoutInput,
      topLevelEdges,
      layoutRegistry,
      { keep, forceEngine: syncToStorage }
    );
    if (signal?.aborted) return;

    const laidOutVisible = refreshGroupBoundsFromChildren(
      packedVisible.map(n => {
        if (n.parentId || n.data.external) return n;
        const pos = positions.get(n.id);
        return pos ? { ...n, position: pos } : n;
      })
    );

    const visibleDeps = (schema.dependencies ?? []).filter(
      d => visibleNodeIds.has(d.from) && visibleNodeIds.has(d.to)
    );
    const repositionedVisible = repositionExternalRfNodes(laidOutVisible, visibleDeps);
    const nextNodes = mergeLaidOutNodes(nodes, repositionedVisible);

    if (!clearSavedPositions && !hasGeometryChanges(nodes, nextNodes)) {
      if (syncToStorage) {
        get().requestFitView();
      }
      return;
    }
    if (clearSavedPositions) {
      set({ layoutCustomized: false });
    } else if (persistToSchema) {
      get().markLayoutCustomized();
    }
    if (recordHistory) {
      get().recordHistory();
    }
    applyStateUpdates(set, get, nextNodes, edges, undefined, undefined, undefined, undefined, {
      syncWorkingCopy: syncToStorage,
    });
    if (syncToStorage) {
      get().requestFitView();
    }
  };
}
