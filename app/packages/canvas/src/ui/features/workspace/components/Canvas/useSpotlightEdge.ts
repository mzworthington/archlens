import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import { fitViewPadding } from '../../../../../application/canvas/diagramViewport';
import type {
  BlueprintRFEdge,
  BlueprintRFNode,
} from '../../../../../application/store/layoutUtils';

type SpotlightRetry = {
  cancelled: boolean;
  timer?: number;
};

function centerOnEdge(
  reactFlow: ReturnType<typeof useReactFlow>,
  edge: BlueprintRFEdge,
  nodes: BlueprintRFNode[],
  retry: SpotlightRetry,
  attempt = 0
): void {
  if (retry.cancelled) return;
  const source = nodes.find(node => node.id === edge.source);
  const target = nodes.find(node => node.id === edge.target);
  if (!source || !target) {
    if (attempt < 24) {
      retry.timer = window.setTimeout(
        () => centerOnEdge(reactFlow, edge, nodes, retry, attempt + 1),
        50
      );
    }
    return;
  }

  try {
    void reactFlow.fitView({
      nodes: [{ id: source.id }, { id: target.id }],
      duration: 600,
      padding: fitViewPadding(0.35),
      maxZoom: 1.2,
    });
  } catch {
    // ReactFlow may be unavailable in tests.
  }
}

/** Pans/zooms the canvas when a connection is spotlighted from the property panel. */
export function useSpotlightEdge(
  selectedEdgeId: string | null,
  displayEdges: BlueprintRFEdge[],
  displayNodes: BlueprintRFNode[]
): void {
  const reactFlow = useReactFlow();

  useEffect(() => {
    if (!selectedEdgeId) return;
    const edge = displayEdges.find(entry => entry.id === selectedEdgeId);
    if (!edge) return;
    const retry: SpotlightRetry = { cancelled: false };
    centerOnEdge(reactFlow, edge, displayNodes, retry);
    return () => {
      retry.cancelled = true;
      if (retry.timer !== undefined) window.clearTimeout(retry.timer);
    };
  }, [selectedEdgeId, displayEdges, displayNodes, reactFlow]);
}
