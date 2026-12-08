import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildNavigationBreadcrumbs, navigateBack, navigateToPath } from './navigationController';
import {
  configureModalHistoryPort,
  getModalBreadcrumbs,
  pushModalBreadcrumb,
  resetModalBreadcrumbsForTest,
} from './modalBreadcrumbStack';
import { browserHistoryAdapter } from '../../infrastructure/navigation/browserHistoryAdapter';

describe('navigationController', () => {
  beforeEach(() => {
    resetModalBreadcrumbsForTest();
    configureModalHistoryPort(browserHistoryAdapter);
    window.history.replaceState(null, '', '/workspace/sys-a');
  });

  it('builds unified diagram and modal breadcrumb frames in order', () => {
    const cleanup = pushModalBreadcrumb({ label: 'Source code', onClose: vi.fn() });

    const frames = buildNavigationBreadcrumbs([
      { entityRef: 'platform', name: 'Platform', level: 'context' },
      { entityRef: 'platform/api', name: 'API', level: 'container' },
    ]);

    expect(frames.map(f => ({ kind: f.kind, label: f.label }))).toEqual([
      { kind: 'diagram', label: 'Platform' },
      { kind: 'diagram', label: 'API' },
      { kind: 'modal', label: 'Source code' },
    ]);

    cleanup();
  });

  it('navigateBack closes the topmost modal before invoking diagram or history back', () => {
    const onClose = vi.fn();
    const onDiagramBack = vi.fn();
    const historyBackSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    const cleanup = pushModalBreadcrumb({ label: 'Compare systems', onClose });

    expect(navigateBack({ onDiagramBack })).toBe('modal');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDiagramBack).not.toHaveBeenCalled();
    expect(historyBackSpy).not.toHaveBeenCalled();

    cleanup();
    historyBackSpy.mockClear();

    expect(navigateBack({ onDiagramBack })).toBe('diagram');
    expect(onDiagramBack).toHaveBeenCalledTimes(1);

    expect(navigateBack()).toBe('history');
    expect(historyBackSpy).toHaveBeenCalledTimes(1);

    historyBackSpy.mockRestore();
  });

  it('navigateToPath closes open modals before calling setLocation', () => {
    const onClose = vi.fn();
    const setLocation = vi.fn();
    pushModalBreadcrumb({ label: 'Validation', onClose });

    navigateToPath(setLocation, '/workspace/other', { replace: true });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(getModalBreadcrumbs()).toEqual([]);
    expect(setLocation).toHaveBeenCalledWith('/workspace/other', { replace: true });
  });
});
