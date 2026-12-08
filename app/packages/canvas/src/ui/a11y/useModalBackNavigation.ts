import { useEffect, useRef } from 'react';
import {
  configureModalHistoryPort,
  pushModalBreadcrumb,
} from '../../application/navigation/modalBreadcrumbStack';
import { browserHistoryAdapter } from '../../infrastructure/navigation/browserHistoryAdapter';

/**
 * Registers an open modal in the navigation breadcrumb stack so pressing the
 * browser Back button closes the modal instead of navigating to the previous page.
 */
export function useModalBackNavigation(
  active: boolean,
  onClose: () => void,
  label = 'Dialog'
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    configureModalHistoryPort(browserHistoryAdapter);
    return pushModalBreadcrumb({
      label,
      onClose: () => onCloseRef.current(),
    });
  }, [active, label]);
}
