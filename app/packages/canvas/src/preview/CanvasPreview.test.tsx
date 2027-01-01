import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { listChildDiagramExternals } from '@archlens/core';
import { useBlueprintStore } from '../application/store/store';
import { CanvasPreview } from './CanvasPreview';
import { readBlueprintPayload } from './webview';

vi.mock('wouter', () => ({
  useLocation: () => ['/preview', vi.fn()],
  useSearch: () => '',
  useRoute: () => [false, null],
  Router: ({ children }: { children?: ReactNode }) => children,
  Link: ({ children, to }: { children?: ReactNode; to?: string }) => <a href={to}>{children}</a>,
}));

vi.mock('@xyflow/react', () => {
  type MockFlowNode = { id: string; data?: { entityRef?: string; hotspotHeat?: number } };
  type MockReactFlowProps = {
    children?: ReactNode;
    nodes: MockFlowNode[];
    edges: unknown[];
  };
  type MockPanelProps = {
    children?: ReactNode;
    position?: string;
    'data-testid'?: string;
  };

  return {
    ReactFlow: ({ children, nodes, edges }: MockReactFlowProps) => (
      <div data-testid="react-flow">
        <div data-testid="nodes-count">{nodes.length}</div>
        <div data-testid="edges-count">{edges.length}</div>
        {children}
      </div>
    ),
    Background: () => <div data-testid="background" />,
    Controls: ({ children }: { children?: ReactNode }) => (
      <div data-testid="controls">{children}</div>
    ),
    MiniMap: () => <div data-testid="minimap" />,
    Panel: ({ children, position, ...props }: MockPanelProps) => (
      <div data-testid={props['data-testid'] ?? `panel-${position}`}>{children}</div>
    ),
    BackgroundVariant: { Dots: 'dots' },
    ReactFlowProvider: ({ children }: { children?: ReactNode }) => children,
    useReactFlow: () => ({
      fitView: vi.fn(),
      setViewport: vi.fn(),
      getNodes: () => [],
      getInternalNode: () => undefined,
      screenToFlowPosition: (pos: { x: number; y: number }) => pos,
    }),
    useViewportStore: (select: (state: { transform: [number, number, number] }) => unknown) =>
      select({ transform: [0, 0, 1] }),
    ViewportPortal: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  };
});

type PreviewWindow = Window & {
  acquireVsCodeApi?: () => { postMessage: (message: unknown) => void };
  archlensVscode?: { postMessage: (message: unknown) => void };
};

function installPreviewHost(): unknown[] {
  const messages: unknown[] = [];
  const previewWindow = window as PreviewWindow;
  delete previewWindow.archlensVscode;
  previewWindow.acquireVsCodeApi = () => ({
    postMessage: message => {
      messages.push(message);
    },
  });
  return messages;
}

const blueprint = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: billing
  name: Billing
nodes:
  - entityRef: billing/billing-service
    type: microservice
    name: Billing Service
  - entityRef: billing/payment-gateway
    type: software-system
    name: External Payment Processor
    external: true
dependencies:
  - from: billing/billing-service
    to: billing/payment-gateway
    type: direct-call
`;

describe('canvas preview', () => {
  it('draws a blueprint with the workspace canvas', async () => {
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.getByTestId('nodes-count')).toHaveTextContent('2');
    expect(screen.getByTestId('edges-count')).toHaveTextContent('1');
    expect(screen.getByTestId('background')).toBeInTheDocument();
  });

  it('uses a progress cursor while the extension map is loading', async () => {
    const view = render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('archlens-busy');
    });

    act(() => {
      useBlueprintStore.setState({ isLoading: 'Arranging diagram...' });
    });
    await waitFor(() => {
      expect(document.documentElement).toHaveClass('archlens-busy');
      expect(document.documentElement.style.cursor).toBe('wait');
      expect(document.getElementById('archlens-busy-cursor')?.textContent).toContain(
        'cursor: wait !important'
      );
    });

    act(() => {
      useBlueprintStore.setState({ isLoading: false });
    });
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('archlens-busy');
    });
    view.unmount();
  });

  it('uses a progress cursor while the extension host reports work in progress', async () => {
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('archlens-busy');
    });

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'busy', busy: true },
          origin: window.location.origin,
        })
      );
    });
    await waitFor(() => {
      expect(document.documentElement).toHaveClass('archlens-busy');
    });

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'busy', busy: false },
          origin: window.location.origin,
        })
      );
    });
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('archlens-busy');
    });
  });

  it('ignores an open-source result whose request id is not a pending callback', async () => {
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    expect(() => {
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            data: { type: 'openSourceResult', requestId: 'toString', opened: true },
            origin: window.location.origin,
          })
        );
      });
    }).not.toThrow();
    expect(screen.getByTestId('react-flow')).toBeInTheDocument();
  });

  it('hands the cursor from the host to the layout once the next diagram arrives', async () => {
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'busy', busy: true },
          origin: window.location.origin,
        })
      );
    });
    await waitFor(() => {
      expect(document.documentElement).toHaveClass('archlens-busy');
    });

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'show', yaml: blueprint.replace('name: Billing\n', 'name: Ledger\n') },
          origin: window.location.origin,
        })
      );
    });
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('archlens-busy');
    });
  });

  it('shows explorer while hiding the site header and ChaosLens controls', async () => {
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tracelens/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^ARCHLENS$/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-resilience-lens')).not.toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-resilience-simulate')).not.toBeInTheDocument();
  });

  it('hides share, chaos specs, and browser scan on the extension map', async () => {
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-share-collab')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'More actions' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByRole('menuitem', { name: 'Import Mermaid' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Clear Canvas' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Browse ChaosSpecs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Load ChaosSpec' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Export ChaosSpec' })).not.toBeInTheDocument();
  });

  it('keeps a child blueprint in the catalog so a package can open', async () => {
    const child = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: repo/vscode
  name: Vscode Components
nodes:
  - entityRef: repo/vscode/editorpreview
    type: component
    name: Editor Preview
dependencies: []
`;
    render(
      <CanvasPreview
        yaml={blueprint
          .replace('entityRef: billing', 'entityRef: repo')
          .replace('entityRef: billing/billing-service', 'entityRef: repo/vscode')}
        blueprints={[{ name: 'vscode-components.yaml', content: child }]}
      />
    );

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(
      useBlueprintStore.getState().workspaceCatalog.some(entry => entry.entityRef === 'repo/vscode')
    ).toBe(true);
  });

  it('leaves child externals unloaded so the container matches the app', async () => {
    const child = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: repo/vscode
  name: Vscode Components
nodes:
  - entityRef: repo/vscode/editorpreview
    type: component
    name: Editor Preview
  - entityRef: npm/react
    type: software-system
    name: React
    external: true
dependencies: []
`;
    render(
      <CanvasPreview
        yaml={blueprint
          .replace('entityRef: billing', 'entityRef: repo')
          .replace('entityRef: billing/billing-service', 'entityRef: repo/vscode')}
        blueprints={[{ name: 'vscode-components.yaml', content: child }]}
      />
    );

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    const state = useBlueprintStore.getState();
    expect(state.loadedSystems.map(system => system.path)).toEqual(['active.yaml']);
    expect(
      listChildDiagramExternals(state.workspaceCatalog, state.loadedSystems, 'repo/vscode')
    ).toEqual([]);
  });

  it('opens the extension map for editing without a read-only banner', async () => {
    installPreviewHost();
    render(<CanvasPreview yaml={blueprint} authoring />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('extension-readonly-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('right-panel')).toBeInTheDocument();
  });

  it('applies the next diagram the panel posts and leaves the page in place', async () => {
    const messages = installPreviewHost();
    const { container } = render(<CanvasPreview yaml={blueprint} />);
    const page = container.firstElementChild;

    expect(await screen.findByTestId('nodes-count')).toHaveTextContent('2');
    await waitFor(() => {
      expect(messages).toContainEqual({ type: 'ready' });
    });

    const next = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: billing
  name: Billing
nodes:
  - entityRef: billing/treasury
    type: microservice
    name: Treasury
dependencies: []
`;
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'show', yaml: next, hotspots: true },
        origin: window.location.origin,
      })
    );

    await waitFor(() => {
      expect(screen.getByTestId('nodes-count')).toHaveTextContent('1');
    });
    expect(useBlueprintStore.getState().showHotspotHeatmap).toBe(true);
    expect(container.firstElementChild).toBe(page);
  });

  it('selects and requests focus on a node when focusNode or show with focusEntityRef arrives', async () => {
    const messages = installPreviewHost();
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('nodes-count')).toHaveTextContent('2');
    await waitFor(() => {
      expect(messages).toContainEqual({ type: 'ready' });
    });

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'focusNode', entityRef: 'checkout/api' },
          origin: window.location.origin,
        })
      );
    });

    expect(useBlueprintStore.getState().selectedNodeId).toBe('checkout/api');
    expect(useBlueprintStore.getState().focusNodeRequest?.entityRef).toBe('checkout/api');
  });

  it('fits the open diagram when focusNode arrives', async () => {
    installPreviewHost();
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('nodes-count')).toHaveTextContent('2');
    const beforeFit = useBlueprintStore.getState().fitViewRequestId;

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'focusNode', entityRef: 'checkout/api' },
          origin: window.location.origin,
        })
      );
    });

    expect(useBlueprintStore.getState().fitViewRequestId).toBeGreaterThan(beforeFit);
    expect(useBlueprintStore.getState().selectedNodeId).toBe('checkout/api');
  });

  it('ignores a diagram posted from another origin', async () => {
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('nodes-count')).toHaveTextContent('2');
    act(() => {
      useBlueprintStore.setState({ showHotspotHeatmap: false });
    });

    const foreign = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: billing
  name: Billing
nodes:
  - entityRef: billing/treasury
    type: microservice
    name: Treasury
dependencies: []
`;
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'show', yaml: foreign, hotspots: true },
          origin: 'https://evil.example',
        })
      );
    });

    expect(screen.getByTestId('nodes-count')).toHaveTextContent('2');
    expect(useBlueprintStore.getState().showHotspotHeatmap).toBe(false);
  });

  it('does not send blueprint edits back to the extension host', async () => {
    const messages = installPreviewHost();
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.setState({ yamlCode: `${blueprint}\n# note\n` });
    });
    await act(async () => {
      await new Promise(resolve => {
        setTimeout(resolve, 250);
      });
    });

    expect(messages).not.toContainEqual(expect.objectContaining({ type: 'sync' }));
  });

  it('asks the host to open the blueprint YAML from Edit schema', async () => {
    const messages = installPreviewHost();
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('left-tab-schema')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit schema/i }));

    expect(messages).toContainEqual({ type: 'editSchema' });
    expect(screen.queryByTestId('left-tab-schema')).not.toBeInTheDocument();
    expect(screen.queryByTestId('extension-readonly-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('right-panel')).toBeInTheDocument();
  });

  it('keeps Schema off the authoring map', async () => {
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: '/repo/blueprints/billing.yaml', content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('left-tab-schema')).not.toBeInTheDocument();
    expect(screen.getByTestId('right-panel')).toBeInTheDocument();
  });

  it('shows the component catalog when Schema authoring starts', async () => {
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: '/repo/blueprints/billing.yaml', content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.getByTestId('right-panel')).toBeInTheDocument();
    expect(screen.getByText('Component Catalog')).toBeInTheDocument();
    expect(screen.getByTestId('right-tab-catalog')).toHaveAttribute('aria-selected', 'true');
  });

  it('writes an added canvas node into the open blueprint YAML', async () => {
    const messages = installPreviewHost();
    const empty = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  entityRef: test3
  name: Test3
nodes: []
dependencies: []
`;
    render(
      <CanvasPreview
        yaml={empty}
        authoring
        blueprints={[{ name: '/repo/.archlens/blueprints/test3.yaml', content: empty }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.getState().addNode('person');
    });

    await waitFor(() => {
      expect(messages).toContainEqual(
        expect.objectContaining({
          type: 'sync',
          yaml: expect.stringContaining('type: person'),
        })
      );
    });
  });

  it('keeps canvas edits on the nested blueprint after the map refreshes', async () => {
    const messages = installPreviewHost() as { type?: string; yaml?: string; path?: string }[];
    const nestedPath = '/repo/.archlens/blueprints/test/context.yaml';
    const nested = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: test
  name: test
nodes: []
dependencies: []
`;
    render(
      <CanvasPreview yaml={nested} authoring blueprints={[{ name: nestedPath, content: nested }]} />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    const refreshed = nested.replace(
      'nodes: []',
      `nodes:
  - entityRef: test/api
    type: microservice
    name: API`
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'show',
          yaml: refreshed,
          blueprints: [{ name: nestedPath, content: refreshed }],
        },
        origin: window.location.origin,
      })
    );
    await waitFor(() => {
      expect(screen.getByTestId('nodes-count')).toHaveTextContent('1');
    });

    act(() => {
      useBlueprintStore.getState().addNode('person');
    });

    await waitFor(() => {
      expect(messages.some(message => message.type === 'sync')).toBe(true);
    });
    const syncs = messages.filter(message => message.type === 'sync');
    expect(syncs.length).toBeGreaterThan(0);
    expect(syncs.every(message => message.path === nestedPath)).toBe(true);
    expect(syncs.some(message => message.path === 'test.yaml')).toBe(false);
  });

  it('writes a Create zoom child into the workspace', async () => {
    const messages = installPreviewHost();
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: '/repo/blueprints/billing.yaml', content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    await act(async () => {
      await useBlueprintStore.getState().createChildZoom('billing/billing-service');
    });

    expect(messages).toContainEqual(
      expect.objectContaining({
        type: 'writeBlueprint',
        path: expect.stringMatching(/billing-service/),
      })
    );
  });

  it('does not sync a Create zoom child onto the open parent blueprint', async () => {
    const messages = installPreviewHost() as { type?: string; yaml?: string; path?: string }[];
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: '/repo/blueprints/billing.yaml', content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    await act(async () => {
      await useBlueprintStore.getState().createChildZoom('billing/billing-service');
    });

    const childSyncs = messages.filter(
      message => message.type === 'sync' && message.yaml?.includes('billing/billing-service')
    );
    expect(childSyncs.length).toBeGreaterThan(0);
    expect(childSyncs.every(message => message.path?.includes('billing-service'))).toBe(true);
  });

  it('omits path in sync message when currentFilePath is empty', async () => {
    const messages = installPreviewHost() as Record<string, unknown>[];
    render(<CanvasPreview yaml={blueprint} authoring />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.setState({ currentFilePath: '' });
      useBlueprintStore.getState().addNode('container', { x: 20, y: 20 });
    });

    const sync = messages.find(message => message.type === 'sync');
    expect(sync).toBeDefined();
    expect('path' in (sync ?? {})).toBe(false);
  });

  it('tells the extension which canvas node is selected', async () => {
    const messages = installPreviewHost() as { type?: string; entityRef?: string }[];
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.getState().selectNode('billing/billing-service');
    });

    expect(messages).toContainEqual({ type: 'selection', entityRef: 'billing/billing-service' });
  });

  it('clears the in-scope node when the canvas selection is cleared', async () => {
    const messages = installPreviewHost() as { type?: string; entityRef?: string }[];
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.getState().selectNode('billing/billing-service');
    });
    act(() => {
      useBlueprintStore.getState().selectNode(null);
    });

    expect(messages).toContainEqual({ type: 'selection' });
  });

  it('keeps the sidebar on the IDE colour theme when the map theme changes', async () => {
    document.documentElement.dataset.theme = 'ide';
    render(<CanvasPreview yaml={blueprint} surface="display" />);
    expect(await screen.findByTestId('workspace-display-controls')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'theme', theme: 'dark' },
          origin: window.location.origin,
        })
      );
    });

    expect(document.documentElement.dataset.theme).toBe('ide');
  });

  it('switches the open preview when the theme changes', async () => {
    document.documentElement.dataset.theme = 'light';
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'theme', theme: 'dark' },
          origin: window.location.origin,
        })
      );
    });

    expect(document.documentElement.dataset.theme).toBe('blueprint');
  });

  it('applies workspace display toggles on the map', async () => {
    render(<CanvasPreview yaml={blueprint} />);
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'display',
            showTests: true,
            showUpstreamExternals: false,
            showDownstreamExternals: true,
            dependencyViewMode: 'focus',
            showHotspotHeatmap: true,
            showCoupling: true,
            showCouplingSchemaDeps: false,
          },
          origin: window.location.origin,
        })
      );
    });

    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus');
    expect(useBlueprintStore.getState().showHotspotHeatmap).toBe(true);
    expect(useBlueprintStore.getState().showCoupling).toBe(true);
    expect(useBlueprintStore.getState().showTests).toBe(true);
  });

  it('sends workspace display toggles from the display panel', async () => {
    const messages = installPreviewHost() as { type?: string; showHotspotHeatmap?: boolean }[];
    act(() => {
      useBlueprintStore.setState({ showHotspotHeatmap: false });
    });
    render(<CanvasPreview yaml={blueprint} surface="display" />);
    fireEvent.click(await screen.findByTestId('toggle-show-hotspot-heatmap'));

    expect(messages).toContainEqual(
      expect.objectContaining({ type: 'display', showHotspotHeatmap: true })
    );
  });

  it('shows workspace display controls in their own panel', async () => {
    render(<CanvasPreview yaml={blueprint} surface="display" />);

    expect(await screen.findByTestId('workspace-display-controls')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /workspace display/i })).toBeInTheDocument();
    expect(screen.queryByTestId('forensics-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('react-flow')).not.toBeInTheDocument();
  });

  it('turns coupling lens and schema dependencies on by default in the extension', async () => {
    act(() => {
      useBlueprintStore.setState({ showCoupling: false, showCouplingSchemaDeps: false });
    });
    render(<CanvasPreview yaml={blueprint} surface="display" />);

    expect(await screen.findByTestId('toggle-show-coupling-lens')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByTestId('toggle-show-coupling-schema-deps')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(useBlueprintStore.getState().showCoupling).toBe(true);
    expect(useBlueprintStore.getState().showCouplingSchemaDeps).toBe(true);
  });

  it('shows TraceLens metrics and the churn graph for the selected node', async () => {
    const traced = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: app/writers
  name: Writers Components
nodes:
  - entityRef: app/writers/analyzer
    type: code-module
    name: Analyzer
    properties:
      filepath: src/analyzer.ts
    forensics:
      complexity: 12
      churn: 8
      hotspotScore: 0.8
      classifications:
        - hotspot
      churnByWeek:
        - 1
        - 2
        - 5
dependencies: []
`;
    render(<CanvasPreview yaml={traced} surface="tracelens" />);

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'focusNode', entityRef: 'app/writers/analyzer' },
          origin: window.location.origin,
        })
      );
    });

    expect(await screen.findByTestId('forensics-trend-churn')).toBeInTheDocument();
    expect(screen.getByTestId('forensics-metric-hotspotScore')).toBeInTheDocument();
    expect(screen.queryByTestId('react-flow')).not.toBeInTheDocument();
  });

  it('reads the blueprint and hotspot flag the panel embedded', () => {
    document.body.innerHTML =
      '<script type="application/json" id="blueprint">"name: Billing\\n"</script>';
    document.body.dataset.hotspots = 'on';
    delete document.body.dataset.surface;

    expect(readBlueprintPayload()).toEqual({
      yaml: 'name: Billing\n',
      hotspots: true,
      blueprints: [],
      surface: 'map',
      authoring: false,
    });
  });

  it('reads the TraceLens surface the section embedded', () => {
    document.body.innerHTML = '<script type="application/json" id="blueprint">""</script>';
    document.body.dataset.hotspots = 'off';
    document.body.dataset.surface = 'tracelens';

    expect(readBlueprintPayload().surface).toBe('tracelens');
  });

  it('clears stale currentFilePath when openPath is undefined', async () => {
    const nestedPath = '/repo/.archlens/blueprints/test/context.yaml';
    const nested = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: test
  name: test
nodes: []
dependencies: []
`;
    render(
      <CanvasPreview yaml={nested} authoring blueprints={[{ name: nestedPath, content: nested }]} />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    await waitFor(() => {
      expect(useBlueprintStore.getState().currentFilePath).toBe(nestedPath);
    });

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'show',
            yaml: blueprint,
            blueprints: [],
          },
          origin: window.location.origin,
        })
      );
    });

    await waitFor(() => {
      expect(useBlueprintStore.getState().currentFilePath).toBe('');
    });
  });

  it('does not overwrite currentFilePath in loadedSystems on standalone importYaml', async () => {
    const workspacePath = '/repo/.archlens/blueprints/billing.yaml';
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: workspacePath, content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    await waitFor(() => {
      expect(useBlueprintStore.getState().currentFilePath).toBe(workspacePath);
    });

    const standaloneYaml = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  entityRef: standalone
  name: Standalone
nodes: []
dependencies: []
`;
    act(() => {
      useBlueprintStore.getState().importYaml(standaloneYaml);
    });

    const systems = useBlueprintStore.getState().loadedSystems;
    const original = systems.find(system => system.path === workspacePath);
    expect(original?.schema.entityRef).toBe('billing');
    expect(useBlueprintStore.getState().currentFilePath).toBe('standalone.yaml');
  });

  it('keeps the properties tab while a name edit refreshes the authoring map', async () => {
    installPreviewHost();
    const workspacePath = '/repo/.archlens/blueprints/billing.yaml';
    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        blueprints={[{ name: workspacePath, content: blueprint }]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.getByTestId('right-tab-catalog')).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByTestId('right-tab-properties'));
    const nameInput = screen.getByLabelText(/^Name$/i);
    fireEvent.change(nameInput, { target: { value: 'Bill' } });
    expect(screen.getByTestId('right-tab-properties')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/^Name$/i)).toHaveValue('Bill');

    const refreshed = blueprint.replace('name: Billing', 'name: Bill');
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'show',
            yaml: refreshed,
            blueprints: [{ name: workspacePath, content: refreshed }],
          },
          origin: window.location.origin,
        })
      );
    });

    await waitFor(() => {
      expect(useBlueprintStore.getState().schema.name).toBe('Bill');
    });
    expect(screen.getByTestId('right-tab-properties')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/^Name$/i)).toHaveValue('Bill');
    expect(screen.queryByText('Component Catalog')).not.toBeInTheDocument();
  });

  it('adds and loads node comments via the sidecar in authoring preview', async () => {
    const messages = installPreviewHost();
    const workspacePath = '/repo/.archlens/blueprints/billing.yaml';
    const sidecarPath = '/repo/.archlens/blueprints/billing.comments.yaml';
    const existingSidecar = `comments:
  c1:
    id: c1
    nodeEntityRef: billing/billing-service
    authorName: Ada
    authorClientId: 0
    authorKey: ada-key
    body: Existing note
    createdAtMs: 1700000000000
    status: open
`;

    render(
      <CanvasPreview
        yaml={blueprint}
        authoring
        authorName="Grace Hopper"
        blueprints={[
          { name: workspacePath, content: blueprint },
          { name: sidecarPath, content: existingSidecar },
        ]}
      />
    );
    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

    act(() => {
      useBlueprintStore.getState().selectNode('billing/billing-service');
    });

    fireEvent.click(screen.getByTestId('right-tab-properties'));
    expect(await screen.findByText('Existing note')).toBeInTheDocument();

    const textarea = screen.getByLabelText(/comment/i);
    fireEvent.change(textarea, { target: { value: 'Needs circuit breaker' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add comment' }));

    expect(await screen.findByText('Needs circuit breaker')).toBeInTheDocument();
    await waitFor(() => {
      const write = messages.find(
        (m): m is { type: string; path: string; yaml: string } =>
          typeof m === 'object' &&
          m !== null &&
          (m as { type?: string }).type === 'writeBlueprint' &&
          (m as { path?: string }).path === sidecarPath
      );
      expect(write).toBeDefined();
      expect(write?.yaml).toContain('Needs circuit breaker');
      expect(write?.yaml).toContain('authorName: Grace Hopper');
    });
  });

  it('stores a CSPRNG preview author key when crypto.randomUUID is unavailable', async () => {
    const originalRandomUUID = crypto.randomUUID.bind(crypto);
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: undefined,
    });
    window.localStorage.removeItem('archlens.preview.authorKey');
    installPreviewHost();

    try {
      render(<CanvasPreview yaml={blueprint} authoring authorName="Grace Hopper" />);
      expect(await screen.findByTestId('react-flow')).toBeInTheDocument();

      await waitFor(() => {
        expect(useBlueprintStore.getState().collabSessionPort.localAuthorKey()).toMatch(
          /^[0-9a-f]{32}$/
        );
      });
      expect(window.localStorage.getItem('archlens.preview.authorKey')).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', {
        configurable: true,
        writable: true,
        value: originalRandomUUID,
      });
      window.localStorage.removeItem('archlens.preview.authorKey');
    }
  });
});
