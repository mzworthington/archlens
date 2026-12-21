import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BlueprintRFEdge,
  BlueprintRFNode,
} from '../../../../../application/store/layoutUtils';
import { useSpotlightEdge } from './useSpotlightEdge';

const { fitView } = vi.hoisted(() => ({
  fitView: vi.fn((options?: { nodes?: unknown }) => {
    void options;
    return true;
  }),
}));

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    fitView,
  }),
}));

const sampleEdges = [{ id: 'edge-1', source: 'node-a', target: 'node-b' }] as BlueprintRFEdge[];

const sampleNodes = [
  { id: 'node-a', position: { x: 0, y: 0 }, data: { entityRef: 'node-a' } },
  { id: 'node-b', position: { x: 200, y: 0 }, data: { entityRef: 'node-b' } },
] as BlueprintRFNode[];

function Probe({
  selectedEdgeId,
  edges = sampleEdges,
  nodes = sampleNodes,
}: {
  selectedEdgeId: string | null;
  edges?: BlueprintRFEdge[];
  nodes?: BlueprintRFNode[];
}) {
  useSpotlightEdge(selectedEdgeId, edges, nodes);
  return null;
}

describe('useSpotlightEdge', () => {
  beforeEach(() => {
    fitView.mockClear();
  });

  it('frames the source and target nodes when the selected edge is present', () => {
    render(<Probe selectedEdgeId="edge-1" />);
    expect(fitView).toHaveBeenCalledTimes(1);
    expect(fitView.mock.calls[0]?.[0]?.nodes).toEqual([{ id: 'node-a' }, { id: 'node-b' }]);
  });

  it('cancels pending retry timers when unmounted', () => {
    vi.useFakeTimers();
    const view = render(<Probe selectedEdgeId="edge-1" nodes={[]} />);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    view.unmount();

    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    setTimeoutSpy.mockRestore();
    vi.useRealTimers();
  });
});
