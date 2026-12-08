import type { C4Level } from '@archlens/core';
import {
  closeAllModalBreadcrumbs,
  closeTopModalBreadcrumb,
  getModalBreadcrumbs,
  getModalHistoryPort,
  type ModalBreadcrumbItem,
} from './modalBreadcrumbStack';

export type NavigationFrame =
  | {
      kind: 'diagram';
      id: string;
      label: string;
      entityRef: string;
      level: C4Level;
    }
  | {
      kind: 'modal';
      id: string;
      label: string;
    };

export interface DiagramBreadcrumbInput {
  entityRef: string;
  name: string;
  level: C4Level;
}

export type BackNavigationResult = 'modal' | 'diagram' | 'history';

/**
 * Combine the active C4 diagram breadcrumb trail and any open modal layers
 * into a single ordered navigation stack.
 */
export function buildNavigationBreadcrumbs(
  diagramSegments: readonly DiagramBreadcrumbInput[],
  modalBreadcrumbs: readonly ModalBreadcrumbItem[] = getModalBreadcrumbs()
): NavigationFrame[] {
  const diagramFrames: NavigationFrame[] = diagramSegments.map((seg, index) => ({
    kind: 'diagram',
    id: `diagram:${seg.entityRef}:${index}`,
    label: seg.name,
    entityRef: seg.entityRef,
    level: seg.level,
  }));

  const modalFrames: NavigationFrame[] = modalBreadcrumbs.map(crumb => ({
    kind: 'modal',
    id: crumb.id,
    label: crumb.label,
  }));

  return [...diagramFrames, ...modalFrames];
}

/**
 * Navigate to a route/workspace path, closing any open modal layers first
 * so overlays never linger across route transitions.
 */
export function navigateToPath(
  setLocation: (path: string, options?: { replace?: boolean }) => void,
  path: string,
  options?: { replace?: boolean }
): void {
  closeAllModalBreadcrumbs();
  setLocation(path, options);
}

/**
 * Unified "back" step: closes the topmost open modal if one is active,
 * otherwise runs `onDiagramBack` (e.g. C4 zoom-out) or falls back to browser history.
 */
export function navigateBack(options?: {
  onDiagramBack?: () => boolean | void;
}): BackNavigationResult {
  if (closeTopModalBreadcrumb()) {
    return 'modal';
  }
  if (options?.onDiagramBack) {
    const handled = options.onDiagramBack();
    if (handled !== false) {
      return 'diagram';
    }
  }
  getModalHistoryPort()?.back();
  return 'history';
}
