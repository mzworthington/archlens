import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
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
    expect(screen.getAllByRole('button', { name: 'Show TraceLens' })).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /^ARCHLENS$/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-resilience-lens')).not.toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-resilience-simulate')).not.toBeInTheDocument();
  });

  it('hides edit actions, file/folder pickers, compare, share, chaos specs, and browser scan in extension preview', async () => {
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-share-collab')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Redo' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'More actions' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.queryByRole('menuitem', { name: 'Import Mermaid' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Clear Canvas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Open Folder' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Open File' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Compare Systems' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Browser lite scan' })).not.toBeInTheDocument();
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

  it('hides the properties panel and shows the web app notification banner', async () => {
    installPreviewHost();
    render(<CanvasPreview yaml={blueprint} />);

    expect(await screen.findByTestId('react-flow')).toBeInTheDocument();
    useBlueprintStore.setState({ rightCollapsed: false, rightPanelTab: 'properties' });

    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show properties' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide properties' })).not.toBeInTheDocument();

    const banner = screen.getByTestId('extension-readonly-banner');
    expect(banner).toHaveTextContent('Read-only preview');
    expect(screen.getByRole('link', { name: /Open ArchLens App/i })).toHaveAttribute(
      'href',
      'https://archlens.dev/workspace'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByTestId('extension-readonly-banner')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'More actions' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Save' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    const shortcuts = await screen.findByTestId('keyboard-shortcuts-dialog');
    expect(shortcuts).not.toHaveTextContent('Editing');
    expect(shortcuts).not.toHaveTextContent('Undo');
    expect(shortcuts).not.toHaveTextContent('Explorer / Props');
    expect(shortcuts).toHaveTextContent('Explorer');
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

  it('reads the blueprint and hotspot flag the panel embedded', () => {
    document.body.innerHTML =
      '<script type="application/json" id="blueprint">"name: Billing\\n"</script>';
    document.body.dataset.hotspots = 'on';

    expect(readBlueprintPayload()).toEqual({
      yaml: 'name: Billing\n',
      hotspots: true,
      blueprints: [],
    });
  });
});
