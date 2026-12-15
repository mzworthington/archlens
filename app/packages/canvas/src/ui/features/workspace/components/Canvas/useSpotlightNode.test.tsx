import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlueprintRFNode } from '../../../../../application/store/layoutUtils';
import { useBlueprintStore } from '../../../../../application/store/store';
import { useSpotlightNode } from './useSpotlightNode';

const emptyNodes: BlueprintRFNode[] = [];

const { fitView } = vi.hoisted(() => ({
  fitView: vi.fn((options?: { nodes?: unknown }) => {
    void options;
    return true;
  }),
}));

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    fitView,
    getNodes: () => emptyNodes,
  }),
}));

function Probe({ nodes = emptyNodes }: { nodes?: BlueprintRFNode[] }) {
  useSpotlightNode(nodes);
  return null;
}

describe('useSpotlightNode', () => {
  beforeEach(() => {
    fitView.mockClear();
    useBlueprintStore.setState({ focusNodeRequest: null });
  });

  it('frames every node once the focused node is on the diagram', async () => {
    const nodes = [
      {
        id: 'checkout/api',
        position: { x: 0, y: 0 },
        data: { entityRef: 'checkout/api' },
      },
      {
        id: 'checkout/billing',
        position: { x: 480, y: 40 },
        data: { entityRef: 'checkout/billing' },
      },
    ] as BlueprintRFNode[];
    useBlueprintStore.getState().requestFocusNode('checkout/api');

    render(<Probe nodes={nodes} />);

    await waitFor(() => {
      expect(fitView).toHaveBeenCalled();
    });
    expect(fitView.mock.calls.at(-1)?.[0]?.nodes).toBeUndefined();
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

  it('stops spotlight retries when the canvas unmounts', () => {
    vi.useFakeTimers();
    useBlueprintStore.getState().requestFocusNode('missing/node');
    const view = render(<Probe />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    view.unmount();

    const setTimeout = vi.spyOn(window, 'setTimeout');
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(setTimeout).not.toHaveBeenCalled();
    setTimeout.mockRestore();
    vi.useRealTimers();
  });
});
