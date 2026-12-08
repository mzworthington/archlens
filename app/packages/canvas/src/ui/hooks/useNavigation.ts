import { useCallback, useSyncExternalStore } from 'react';
import { useLocation } from 'wouter';
import {
  closeAllModalBreadcrumbs,
  closeTopModalBreadcrumb,
  getModalBreadcrumbs,
  subscribeModalBreadcrumbs,
} from '../../application/navigation/modalBreadcrumbStack';
import { navigateBack, navigateToPath } from '../../application/navigation/navigationController';
import {
  navigateToWorkspaceEntity,
  type NavigateToWorkspaceEntityActions,
} from '../../application/navigation/navigateToWorkspaceEntity';

/**
 * Unified navigation facade for UI components: wraps route navigation,
 * workspace entity zooming, and the modal breadcrumb stack.
 */
export function useNavigation() {
  const [location, setLocation] = useLocation();
  const modalBreadcrumbs = useSyncExternalStore(
    subscribeModalBreadcrumbs,
    getModalBreadcrumbs,
    getModalBreadcrumbs
  );

  const goTo = useCallback(
    (path: string, options?: { replace?: boolean }) => {
      navigateToPath(setLocation, path, options);
    },
    [setLocation]
  );

  const goToEntity = useCallback(
    (entityRef: string, options: Omit<NavigateToWorkspaceEntityActions, 'setLocation'>) => {
      closeAllModalBreadcrumbs();
      return navigateToWorkspaceEntity(entityRef, {
        ...options,
        setLocation,
      });
    },
    [setLocation]
  );

  const back = useCallback(
    (options?: { onDiagramBack?: () => boolean | void }) => navigateBack(options),
    []
  );

  return {
    location,
    setLocation,
    goTo,
    goToEntity,
    back,
    modalBreadcrumbs,
    closeTopModal: closeTopModalBreadcrumb,
    closeAllModals: closeAllModalBreadcrumbs,
  };
}
