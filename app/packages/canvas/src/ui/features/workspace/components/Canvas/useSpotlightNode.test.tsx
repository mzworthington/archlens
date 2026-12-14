import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlueprintRFNode } from '../../../../../application/store/layoutUtils';
import { useBlueprintStore } from '../../../../../application/store/store';
import { useSpotlightNode } from './useSpotlightNode';

const emptyNodes: BlueprintRFNode[] = [];

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    fitView: vi.fn(),
    getNodes: () => emptyNodes,
  }),
}));

function Probe() {
  useSpotlightNode(emptyNodes);
  return null;
}

describe('useSpotlightNode', () => {
  beforeEach(() => {
    useBlueprintStore.setState({ focusNodeRequest: null });
  });

  it('clears a focus request when the node is not on the graph', async () => {
    useBlueprintStore.getState().requestFocusNode('missing/node');

    render(<Probe />);

    await waitFor(
      () => {
        expect(useBlueprintStore.getState().focusNodeRequest).toBeNull();
      },
      { timeout: 2000 }
    );
  });
});
