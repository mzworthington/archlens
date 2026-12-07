import { useEffect } from 'react';
import type { WorkspaceCatalogEntry } from '@archlens/core';
import { resolveDiagramPathsForEntityScope } from '../../../application/forensics/resolveTraceLensScopeDiagrams';
import { ensureSystemLoaded } from '../../../application/store/states/ioState/ensureSystemLoaded';
import { useBlueprintStore } from '../../../application/store/store';

type LoadedSystem = { path: string };

const SCOPE_LOAD_CONCURRENCY = 16;

/**
 * Priority-load diagrams referenced by a TraceLens scope deep link so rankings
 * appear for the scoped entity without switching the active canvas diagram.
 */
export function useTraceLensScopeLoad({
  scopeEntityRef,
  hasScope,
  isWorkspaceOpen,
  workspaceCatalog,
  loadedSystems: _loadedSystems,
}: {
  scopeEntityRef: string | null;
  hasScope: boolean;
  isWorkspaceOpen: boolean;
  workspaceCatalog: readonly WorkspaceCatalogEntry[];
  loadedSystems: readonly LoadedSystem[];
}): void {
  useEffect(() => {
    if (!scopeEntityRef || !hasScope || !isWorkspaceOpen) return;

    const currentLoaded = useBlueprintStore.getState().loadedSystems;
    const paths = resolveDiagramPathsForEntityScope(scopeEntityRef, workspaceCatalog).filter(
      path => !currentLoaded.some(system => system.path === path)
    );

    if (paths.length === 0) return;

    let cancelled = false;
    let nextIndex = 0;

    void (async () => {
      const worker = async () => {
        while (!cancelled && nextIndex < paths.length) {
          const path = paths[nextIndex];
          nextIndex += 1;
          if (!path) continue;

          const state = useBlueprintStore.getState();
          await ensureSystemLoaded(path, {
            workspacePort: state.workspacePort,
            workingCopyPort: state.workingCopyPort,
            logger: state.logger,
            get: () => useBlueprintStore.getState(),
            set: partial => useBlueprintStore.setState(partial),
          });
        }
      };

      const workerCount = Math.min(SCOPE_LOAD_CONCURRENCY, paths.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    })();

    return () => {
      cancelled = true;
    };
  }, [scopeEntityRef, hasScope, isWorkspaceOpen, workspaceCatalog]);
}
