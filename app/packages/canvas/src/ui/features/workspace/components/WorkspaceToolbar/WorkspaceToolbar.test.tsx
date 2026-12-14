import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

  it('opens the left TraceLens panel from the extension toolbar', () => {
    render(
      <ReactFlowProvider>
        <ExtensionPreviewProvider>
          <WorkspaceToolbar />
        </ExtensionPreviewProvider>
      </ReactFlowProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show TraceLens' }));

    expect(useBlueprintStore.getState().leftCollapsed).toBe(false);
    expect(useBlueprintStore.getState().activeLeftPanel).toBe('traceLens');
    expect(useBlueprintStore.getState().isTraceLensPanelOpen).toBe(true);
    expect(screen.queryByTestId('lens-toolbar-controls')).not.toBeInTheDocument();
  });
});
