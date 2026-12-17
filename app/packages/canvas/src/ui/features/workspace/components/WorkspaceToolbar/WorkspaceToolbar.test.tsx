import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { WorkspaceToolbar } from './WorkspaceToolbar';
import { ExtensionPreviewProvider } from '../../extensionPreview';
import { useBlueprintStore } from '../../../../../application/store/store';

vi.mock('wouter', () => ({
  useLocation: () => ['/preview', vi.fn()],
  useSearch: () => '',
}));

describe('WorkspaceToolbar', () => {
  beforeEach(() => {
    useBlueprintStore.setState({
      leftCollapsed: true,
      activeLeftPanel: 'codeViewer',
      isTraceLensPanelOpen: false,
    });
  });

  it('keeps TraceLens off the extension toolbar', () => {
    render(
      <ReactFlowProvider>
        <ExtensionPreviewProvider>
          <WorkspaceToolbar />
        </ExtensionPreviewProvider>
      </ReactFlowProvider>
    );

    expect(screen.queryByRole('button', { name: /tracelens/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('toolbar-resilience-lens')).not.toBeInTheDocument();
    expect(useBlueprintStore.getState().leftCollapsed).toBe(true);
  });
});
