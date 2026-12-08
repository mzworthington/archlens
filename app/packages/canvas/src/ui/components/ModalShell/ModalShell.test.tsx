import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalShell } from './ModalShell';
import {
  getModalBreadcrumbs,
  resetModalBreadcrumbsForTest,
} from '../../../application/navigation/modalBreadcrumbStack';

describe('ModalShell', () => {
  beforeEach(() => {
    resetModalBreadcrumbsForTest();
    window.history.replaceState(null, '', '/workspace/demo');
  });

  it('provides dialog semantics, Escape/backdrop dismissal, and Back-button closing', () => {
    const onClose = vi.fn();
    render(
      <ModalShell isOpen onClose={onClose} label="Compare systems" testId="compare-shell">
        <div className="pointer-events-auto">
          <button type="button">Action</button>
        </div>
      </ModalShell>
    );

    expect(screen.getByTestId('compare-shell')).toHaveAttribute('role', 'dialog');
    expect(screen.getByTestId('compare-shell')).toHaveAttribute('aria-modal', 'true');
    expect(getModalBreadcrumbs().map(m => m.label)).toEqual(['Compare systems']);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);

    window.history.replaceState(null, '', '/workspace/demo');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('stays open under React StrictMode without firing spurious history.back()', async () => {
    const onClose = vi.fn();
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    render(
      <React.StrictMode>
        <ModalShell isOpen onClose={onClose} label="Open workspace" testId="startup-shell">
          <div className="pointer-events-auto">Startup</div>
        </ModalShell>
      </React.StrictMode>
    );

    await Promise.resolve();

    expect(screen.getByTestId('startup-shell')).toBeInTheDocument();
    expect(backSpy).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(getModalBreadcrumbs().map(m => m.label)).toEqual(['Open workspace']);

    backSpy.mockRestore();
  });
});
