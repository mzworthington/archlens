import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { fitViewPadding } from '../../../../../application/canvas/diagramViewport';
import type {
  BlueprintRFEdge,
  BlueprintRFNode,
} from '../../../../../application/store/layoutUtils';
import { useSpotlightRetry } from './useSpotlightRetry';

/** Pans/zooms the canvas when a connection is spotlighted from the property panel. */
export function useSpotlightEdge(
  selectedEdgeId: string | null,
  displayEdges: BlueprintRFEdge[],
  displayNodes: BlueprintRFNode[]
): void {
  const reactFlow = useReactFlow();
  const edge = selectedEdgeId ? displayEdges.find(entry => entry.id === selectedEdgeId) : undefined;

  const tryFocus = useCallback(() => {
    if (!edge) return true;
    const source = displayNodes.find(node => node.id === edge.source);
    const target = displayNodes.find(node => node.id === edge.target);
    if (!source || !target) return false;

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
    return true;
  }, [reactFlow, edge, displayNodes]);

  useSpotlightRetry(Boolean(edge), tryFocus);
}
