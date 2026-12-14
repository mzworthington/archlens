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

function centerOnNode(
  reactFlow: ReturnType<typeof useReactFlow>,
  entityRef: string,
  nodes: BlueprintRFNode[],
  onDone: () => void,
  attempt = 0
): number | undefined {
  const liveNodes = reactFlow.getNodes?.() ?? [];
  const target =
    liveNodes.find(node => nodeMatches(node, entityRef)) ??
    nodes.find(node => nodeMatches(node, entityRef));
  if (!target) {
    if (attempt < 24) {
      return window.setTimeout(
        () => centerOnNode(reactFlow, entityRef, nodes, onDone, attempt + 1),
        50
      );
    }
    onDone();
    return undefined;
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
  return undefined;
}

export function useSpotlightNode(displayNodes: BlueprintRFNode[]): void {
  const reactFlow = useReactFlow();
  const focusNodeRequest = useBlueprintStore(state => state.focusNodeRequest);
  const clearFocusNodeRequest = useBlueprintStore(state => state.clearFocusNodeRequest);

  useEffect(() => {
    if (!focusNodeRequest) return;
    let timer: number | undefined;
    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => {
        timer = centerOnNode(
          reactFlow,
          focusNodeRequest.entityRef,
          displayNodes,
          clearFocusNodeRequest
        );
      });
    });
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [focusNodeRequest, displayNodes, reactFlow, clearFocusNodeRequest]);
}
