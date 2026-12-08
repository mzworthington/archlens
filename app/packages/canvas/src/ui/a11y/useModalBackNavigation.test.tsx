import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModalBackNavigation } from './useModalBackNavigation';
import {
  getModalBreadcrumbs,
  resetModalBreadcrumbsForTest,
} from '../../application/navigation/modalBreadcrumbStack';

function ModalHarness({
  open,
  onClose,
  label = 'Test Dialog',
}: {
  open: boolean;
  onClose: () => void;
  label?: string;
}) {
  useModalBackNavigation(open, onClose, label);
  return open ? <div role="dialog">{label}</div> : null;
}

describe('useModalBackNavigation', () => {
  beforeEach(() => {
    resetModalBreadcrumbsForTest();
    window.history.replaceState(null, '', '/workspace/demo');
  });

  it('registers while open and invokes onClose on popstate without leaving the route', () => {
    const onClose = vi.fn();
    const { rerender } = render(<ModalHarness open onClose={onClose} label="Validation" />);

    expect(getModalBreadcrumbs().map(m => m.label)).toEqual(['Validation']);

    window.history.replaceState(null, '', '/workspace/demo');
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));

    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<ModalHarness open={false} onClose={onClose} label="Validation" />);
    expect(getModalBreadcrumbs()).toEqual([]);
    expect(window.location.pathname).toBe('/workspace/demo');
  });
});
