import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MODAL_HISTORY_STATE_KEY,
  closeAllModalBreadcrumbs,
  closeTopModalBreadcrumb,
  configureModalHistoryPort,
  getModalBreadcrumbs,
  pushModalBreadcrumb,
  resetModalBreadcrumbsForTest,
} from './modalBreadcrumbStack';
import { browserHistoryAdapter } from '../../infrastructure/navigation/browserHistoryAdapter';

describe('modalBreadcrumbStack', () => {
  beforeEach(() => {
    resetModalBreadcrumbsForTest();
    configureModalHistoryPort(browserHistoryAdapter);
    window.history.replaceState(null, '', '/workspace/sys-a');
  });

  it('pushes a history entry on open and closes the modal on popstate without leaving the page', () => {
    const onClose = vi.fn();
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    const cleanup = pushModalBreadcrumb({ label: 'Source Code', onClose });

    expect(getModalBreadcrumbs()).toHaveLength(1);
    expect(getModalBreadcrumbs()[0]?.label).toBe('Source Code');
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/workspace/sys-a');
    expect(window.history.state?.[MODAL_HISTORY_STATE_KEY]).toBeTruthy();

    // Simulate browser Back button: history.state reverts to null before popstate fires.
    window.history.replaceState(null, '', '/workspace/sys-a');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(getModalBreadcrumbs()).toEqual([]);

    // Cleanup after popstate-driven close must NOT call history.back() again.
    cleanup();
    expect(backSpy).not.toHaveBeenCalled();

    pushSpy.mockRestore();
    backSpy.mockRestore();
  });

  it('pops the synthetic history entry when closed programmatically', async () => {
    const onClose = vi.fn();
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    const cleanup = pushModalBreadcrumb({ label: 'Compare systems', onClose });
    expect(getModalBreadcrumbs()).toHaveLength(1);

    cleanup();
    await Promise.resolve();
    expect(getModalBreadcrumbs()).toEqual([]);
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    backSpy.mockRestore();
  });

  it('does not call history.back() when another route navigation already replaced history.state', () => {
    const onClose = vi.fn();
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    const cleanup = pushModalBreadcrumb({ label: 'Samples', onClose });
    // Simulate wouter navigating to a new route while closing the modal.
    window.history.pushState(null, '', '/workspace/sys-b');

    cleanup();
    expect(backSpy).not.toHaveBeenCalled();

    backSpy.mockRestore();
  });

  it('closes nested modals in LIFO order on successive back events', () => {
    const onCloseOuter = vi.fn();
    const onCloseInner = vi.fn();

    const cleanupOuter = pushModalBreadcrumb({ label: 'Startup', onClose: onCloseOuter });
    const outerState = window.history.state;
    const cleanupInner = pushModalBreadcrumb({ label: 'Samples', onClose: onCloseInner });

    expect(getModalBreadcrumbs().map(m => m.label)).toEqual(['Startup', 'Samples']);

    // First Back closes Samples only, leaving Startup open.
    window.history.replaceState(outerState, '', '/workspace/sys-a');
    window.dispatchEvent(new PopStateEvent('popstate', { state: outerState }));

    expect(onCloseInner).toHaveBeenCalledTimes(1);
    expect(onCloseOuter).not.toHaveBeenCalled();
    expect(getModalBreadcrumbs().map(m => m.label)).toEqual(['Startup']);
    cleanupInner();

    // Second Back closes Startup.
    window.history.replaceState(null, '', '/workspace/sys-a');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));

    expect(onCloseOuter).toHaveBeenCalledTimes(1);
    expect(getModalBreadcrumbs()).toEqual([]);
    cleanupOuter();
  });

  it('supports closeTopModalBreadcrumb and closeAllModalBreadcrumbs', () => {
    const onCloseA = vi.fn();
    const onCloseB = vi.fn();
    pushModalBreadcrumb({ label: 'A', onClose: onCloseA });
    pushModalBreadcrumb({ label: 'B', onClose: onCloseB });

    expect(closeTopModalBreadcrumb()).toBe(true);
    expect(onCloseB).toHaveBeenCalledTimes(1);

    closeAllModalBreadcrumbs();
    expect(onCloseA).toHaveBeenCalledTimes(1);
    expect(getModalBreadcrumbs()).toEqual([]);
  });
});
