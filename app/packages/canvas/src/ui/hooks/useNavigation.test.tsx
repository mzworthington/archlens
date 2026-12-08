import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useNavigation } from './useNavigation';
import {
  configureModalHistoryPort,
  getModalBreadcrumbs,
  pushModalBreadcrumb,
  resetModalBreadcrumbsForTest,
} from '../../application/navigation/modalBreadcrumbStack';
import { browserHistoryAdapter } from '../../infrastructure/navigation/browserHistoryAdapter';

describe('useNavigation', () => {
  beforeEach(() => {
    resetModalBreadcrumbsForTest();
    configureModalHistoryPort(browserHistoryAdapter);
    window.history.replaceState(null, '', '/workspace/root');
  });

  it('closes open modals when navigating with goTo or goToEntity', () => {
    const onClose = vi.fn();
    pushModalBreadcrumb({ label: 'Compare systems', onClose });

    const { result } = renderHook(() => useNavigation());
    expect(result.current.modalBreadcrumbs.map(m => m.label)).toEqual(['Compare systems']);

    act(() => {
      result.current.goTo('/workspace/next');
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(getModalBreadcrumbs()).toEqual([]);
    expect(window.location.pathname).toBe('/workspace/next');

    pushModalBreadcrumb({ label: 'Source code', onClose });
    act(() => {
      const ok = result.current.goToEntity('sys-a/api', {
        workspaceCatalog: [
          {
            path: 'sys-a.yaml',
            name: 'System A',
            level: 'container',
            entityRef: 'sys-a',
            nodeEntityRefs: ['sys-a/api'],
          },
        ],
      });
      expect(ok).toBe(true);
    });

    expect(onClose).toHaveBeenCalledTimes(2);
    expect(window.location.pathname).toBe('/workspace/sys-a/api');
  });

  it('back() closes the topmost modal before diagram or history back', () => {
    const onClose = vi.fn();
    const onDiagramBack = vi.fn();
    pushModalBreadcrumb({ label: 'Validation', onClose });

    const { result } = renderHook(() => useNavigation());

    act(() => {
      expect(result.current.back({ onDiagramBack })).toBe('modal');
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDiagramBack).not.toHaveBeenCalled();

    act(() => {
      expect(result.current.back({ onDiagramBack })).toBe('diagram');
    });
    expect(onDiagramBack).toHaveBeenCalledTimes(1);
  });
});
