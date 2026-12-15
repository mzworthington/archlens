import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBrowserLayoutRegistry } from '../../../../../infrastructure/layout/createBrowserLayoutRegistry';
import { clearSessionLayout } from '../../../../../application/store/sessionLayoutCache';
import { useBlueprintStore } from '../../../../../application/store/store';
import { useCanvasLoadLayout } from './useCanvasLoadLayout';

const { fitView } = vi.hoisted(() => ({
  fitView: vi.fn((options?: { nodes?: unknown }) => {
    void options;
    return true;
  }),
}));

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    fitView,
    setViewport: vi.fn(),
  }),
}));

const yaml = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: app/cli
  name: Cli Service Components
nodes:
  - entityRef: app/cli/domain
    type: background-worker
    name: Domain
  - entityRef: app/cli/adapters
    type: background-worker
    name: Adapters
  - entityRef: app/cli/compose
    type: background-worker
    name: Compose
dependencies:
  - from: app/cli/domain
    to: app/cli/adapters
    type: direct-call
  - from: app/cli/adapters
    to: app/cli/compose
    type: direct-call
`;

function LoadLayoutProbe({ layoutEveryLoad = false }: { layoutEveryLoad?: boolean }) {
  const applyClientLayout = useBlueprintStore(s => s.applyClientLayout);
  const currentFilePath = useBlueprintStore(s => s.currentFilePath);
  const layoutSessionId = useBlueprintStore(s => s.layoutSessionId);
  useCanvasLoadLayout(currentFilePath, layoutSessionId, applyClientLayout, { layoutEveryLoad });
  return null;
}

describe('useCanvasLoadLayout', () => {
  beforeEach(() => {
    clearSessionLayout();
    useBlueprintStore.setState({
      layoutRegistry: createBrowserLayoutRegistry(),
      layoutEngine: null,
      layoutCustomized: false,
      fitViewRequestId: 0,
      focusNodeRequest: null,
      isLoading: false,
      diagramLoadCount: 0,
    });
    fitView.mockClear();
  });

  it('lays out an unpositioned diagram on load and fits the whole graph', async () => {
    useBlueprintStore.getState().importYaml(yaml);
    const beforeFit = useBlueprintStore.getState().fitViewRequestId;

    render(<LoadLayoutProbe />);

    await waitFor(() => {
      const positions = useBlueprintStore
        .getState()
        .nodes.map(node => `${node.position.x},${node.position.y}`);
      expect(new Set(positions).size).toBe(3);
      expect(useBlueprintStore.getState().fitViewRequestId).toBeGreaterThan(beforeFit);
    });
  });

  it('fits a diagram that already has positions when the file loads', async () => {
    const positioned = yaml
      .replace('name: Domain', 'name: Domain\n    position:\n      x: 40\n      y: 80')
      .replace('name: Adapters', 'name: Adapters\n    position:\n      x: 320\n      y: 80')
      .replace('name: Compose', 'name: Compose\n    position:\n      x: 600\n      y: 80');
    useBlueprintStore.getState().importYaml(positioned);
    const beforeFit = useBlueprintStore.getState().fitViewRequestId;

    render(<LoadLayoutProbe />);

    await waitFor(() => {
      expect(useBlueprintStore.getState().fitViewRequestId).toBeGreaterThan(beforeFit);
    });
    const positions = useBlueprintStore
      .getState()
      .nodes.map(node => `${node.position.x},${node.position.y}`);
    expect(positions.sort()).toEqual(['320,80', '40,80', '600,80'].sort());
  });

  it('re-runs the dagre layout on every load when saved positions are stacked', async () => {
    const stacked = yaml
      .replace('name: Domain', 'name: Domain\n    position:\n      x: 120\n      y: 120')
      .replace('name: Adapters', 'name: Adapters\n    position:\n      x: 120\n      y: 121')
      .replace('name: Compose', 'name: Compose\n    position:\n      x: 121\n      y: 120');
    useBlueprintStore.getState().importYaml(stacked);
    const beforeFit = useBlueprintStore.getState().fitViewRequestId;

    render(<LoadLayoutProbe layoutEveryLoad />);

    await waitFor(() => {
      const ys = useBlueprintStore.getState().nodes.map(node => node.position.y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(200);
      expect(useBlueprintStore.getState().fitViewRequestId).toBeGreaterThan(beforeFit);
    });
  });

  it('fits every node after layout while a file focus is still pending', async () => {
    const stacked = yaml
      .replace('name: Domain', 'name: Domain\n    position:\n      x: 120\n      y: 120')
      .replace('name: Adapters', 'name: Adapters\n    position:\n      x: 120\n      y: 121')
      .replace('name: Compose', 'name: Compose\n    position:\n      x: 121\n      y: 120');
    useBlueprintStore.getState().importYaml(stacked);
    useBlueprintStore.setState({
      focusNodeRequest: { entityRef: 'app/cli/domain', requestId: 1 },
    });

    render(<LoadLayoutProbe layoutEveryLoad />);

    await waitFor(() => {
      expect(fitView).toHaveBeenCalled();
    });
    expect(fitView.mock.calls.at(-1)?.[0]?.nodes).toBeUndefined();
  });
});
