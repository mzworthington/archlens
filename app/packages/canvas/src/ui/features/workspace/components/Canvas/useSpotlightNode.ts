import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import { fitViewPadding } from '../../../../../application/canvas/diagramViewport';
import type { BlueprintRFNode } from '../../../../../application/store/layoutUtils';
import { useBlueprintStore } from '../../../../../application/store/store';

function nodeMatches(node: { id: string; data?: unknown }, entityRef: string): boolean {
  if (node.id === entityRef) return true;
  const data = node.data;
  return (
    typeof data === 'object' && data !== null && 'entityRef' in data && data.entityRef === entityRef
  );
}

type SpotlightRetry = {
  cancelled: boolean;
  timer?: number;
};

function centerOnNode(
  reactFlow: ReturnType<typeof useReactFlow>,
  entityRef: string,
  nodes: BlueprintRFNode[],
  onDone: () => void,
  retry: SpotlightRetry,
  attempt = 0
): void {
  if (retry.cancelled) return;
  const liveNodes = reactFlow.getNodes?.() ?? [];
  const target =
    liveNodes.find(node => nodeMatches(node, entityRef)) ??
    nodes.find(node => nodeMatches(node, entityRef));
  if (!target) {
    if (attempt < 24) {
      retry.timer = window.setTimeout(
        () => centerOnNode(reactFlow, entityRef, nodes, onDone, retry, attempt + 1),
        50
      );
      return;
    }
    onDone();
    return;
  }

  try {
    void reactFlow.fitView({
      nodes: [{ id: target.id }],
      duration: 450,
      padding: fitViewPadding(0.35),
      maxZoom: 1.2,
    });
  } catch {
    // ReactFlow may be unavailable in tests.
  }
  onDone();
}

export function useSpotlightNode(displayNodes: BlueprintRFNode[]): void {
  const reactFlow = useReactFlow();
  const focusNodeRequest = useBlueprintStore(state => state.focusNodeRequest);
  const clearFocusNodeRequest = useBlueprintStore(state => state.clearFocusNodeRequest);

  useEffect(() => {
    if (!focusNodeRequest) return;
    const retry: SpotlightRetry = { cancelled: false };
    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => {
        centerOnNode(
          reactFlow,
          focusNodeRequest.entityRef,
          displayNodes,
          clearFocusNodeRequest,
          retry
        );
      });
    });
    return () => {
      retry.cancelled = true;
      cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
      if (retry.timer !== undefined) window.clearTimeout(retry.timer);
    };
  }, [focusNodeRequest, displayNodes, reactFlow, clearFocusNodeRequest]);
}
