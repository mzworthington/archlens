import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LayoutEngineControls } from './LayoutEngineControls';
import { useBlueprintStore } from '../../../../../application/store/store';

describe('LayoutEngineControls', () => {
  beforeEach(() => {
    useBlueprintStore.setState({
      layoutEngine: null,
      layoutCustomized: false,
      schema: {
        version: '4.0.0',
        name: 'Test',
        level: 'context',
        nodes: [],
        dependencies: [],
      },
      setLayoutEngine: engine => useBlueprintStore.setState({ layoutEngine: engine }),
      applyClientLayout: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('updates store and applies layout when an engine is picked without saved positions', () => {
    const applyClientLayout = vi.fn().mockResolvedValue(undefined);
    useBlueprintStore.setState({ applyClientLayout });

    render(<LayoutEngineControls />);
    fireEvent.click(screen.getByRole('radio', { name: 'Dagre' }));

    expect(useBlueprintStore.getState().layoutEngine).toBe('dagre');
    expect(applyClientLayout).toHaveBeenCalledWith({ clearSavedPositions: true });
  });

  it('confirms before overwriting saved node positions', () => {
    const applyClientLayout = vi.fn().mockResolvedValue(undefined);
    useBlueprintStore.setState({
      applyClientLayout,
      schema: {
        version: '4.0.0',
        name: 'Test',
        level: 'context',
        nodes: [
          {
            entityRef: 'test/a',
            type: 'software-system',
            name: 'A',
            position: { x: 40, y: 40 },
          },
          {
            entityRef: 'test/b',
            type: 'software-system',
            name: 'B',
            position: { x: 400, y: 40 },
          },
        ],
        dependencies: [],
      },
    });

    render(<LayoutEngineControls />);
    fireEvent.click(screen.getByRole('radio', { name: 'ELK' }));

    expect(applyClientLayout).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(applyClientLayout).not.toHaveBeenCalled();
    expect(useBlueprintStore.getState().layoutEngine).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'ELK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Overwrite' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(useBlueprintStore.getState().layoutEngine).toBe('elk');
    expect(applyClientLayout).toHaveBeenCalledWith({ clearSavedPositions: true });
  });

  it('shows the confirmation modal even when only some nodes have saved x/y positions', () => {
    const applyClientLayout = vi.fn().mockResolvedValue(undefined);
    useBlueprintStore.setState({
      applyClientLayout,
      schema: {
        version: '4.0.0',
        name: 'Test',
        level: 'context',
        nodes: [
          {
            entityRef: 'test/a',
            type: 'software-system',
            name: 'A',
            position: { x: 40, y: 40 },
          },
          {
            entityRef: 'test/b',
            type: 'software-system',
            name: 'B',
          },
        ],
        dependencies: [],
      },
    });

    render(<LayoutEngineControls />);
    fireEvent.click(screen.getByRole('radio', { name: 'd3-hierarchy' }));

    expect(applyClientLayout).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
