import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { viewportForLoadedDiagram } from '../../../../../application/canvas/diagramViewport';
import type { BlueprintRFNode } from '../../../../../application/store/layoutUtils';
import { useBlueprintStore } from '../../../../../application/store/store';
import { useSpotlightRetry } from './useSpotlightRetry';

function nodeMatches(node: { id: string; data?: unknown }, entityRef: string): boolean {
  if (node.id === entityRef) return true;
  const data = node.data;
  return (
    typeof data === 'object' && data !== null && 'entityRef' in data && data.entityRef === entityRef
  );
}

export function useSpotlightNode(displayNodes: BlueprintRFNode[]): void {
  const reactFlow = useReactFlow();
  const focusNodeRequest = useBlueprintStore(state => state.focusNodeRequest);
  const clearFocusNodeRequest = useBlueprintStore(state => state.clearFocusNodeRequest);

  const tryFocus = useCallback(() => {
    if (!focusNodeRequest) return true;
    const liveNodes = reactFlow.getNodes?.() ?? [];
    const target =
      liveNodes.find(node => nodeMatches(node, focusNodeRequest.entityRef)) ??
      displayNodes.find(node => nodeMatches(node, focusNodeRequest.entityRef));
    if (!target) return false;

    const viewport = viewportForLoadedDiagram(Math.max(liveNodes.length, displayNodes.length, 1));
    if (viewport.kind !== 'blank') {
      try {
        void reactFlow.fitView({
          duration: 200,
          padding: viewport.padding,
          maxZoom: viewport.maxZoom,
          includeHiddenNodes: viewport.includeHiddenNodes,
        });
      } catch {
        // ReactFlow may be unavailable in tests.
      }
    }
    return true;
  }, [reactFlow, focusNodeRequest, displayNodes]);

  useSpotlightRetry(Boolean(focusNodeRequest), tryFocus, {
    useRaf: true,
    onSettled: clearFocusNodeRequest,
  });
}
