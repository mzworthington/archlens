import { useEffect, useState } from 'react';
import type { WorkspaceCatalogEntry } from '@archlens/core';
import { resolveDiagramPathsForEntityScope } from '../../../application/forensics/resolveTraceLensScopeDiagrams';
import {
  ensureSystemsLoadedBatch,
  loadTraceLensIndexSystems,
} from '../../../application/store/states/ioState/ensureSystemLoaded';
import { useBlueprintStore } from '../../../application/store/store';

type LoadedSystem = { path: string };

export type ScopeLoadProgress = {
  isLoading: boolean;
  loaded: number;
  total: number;
};

const SCOPE_LOAD_BATCH_SIZE = 100;

/**
 * Priority-load diagrams referenced by a TraceLens scope deep link in batches
 * so large estates resolve quickly without switching the active canvas diagram.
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
}): ScopeLoadProgress | null {
  const [progress, setProgress] = useState<ScopeLoadProgress | null>(null);

  useEffect(() => {
    if (!scopeEntityRef || !hasScope || !isWorkspaceOpen) {
      setProgress(null);
      return;
    }

    const currentLoaded = useBlueprintStore.getState().loadedSystems;
    const paths = resolveDiagramPathsForEntityScope(scopeEntityRef, workspaceCatalog).filter(
      path => !currentLoaded.some(system => system.path === path)
    );

    if (paths.length === 0) {
      setProgress(null);
      return;
    }

    let cancelled = false;
    setProgress({ isLoading: true, loaded: 0, total: paths.length });

    void (async () => {
      try {
        const state = useBlueprintStore.getState();
        const deps = {
          workspacePort: state.workspacePort,
          workingCopyPort: state.workingCopyPort,
          logger: state.logger,
          get: () => useBlueprintStore.getState(),
          set: (partial: Parameters<typeof useBlueprintStore.setState>[0]) =>
            useBlueprintStore.setState(partial),
        };

        const loadedFromIndex = await loadTraceLensIndexSystems(paths, deps, () => cancelled);
        if (loadedFromIndex || cancelled) return;

        for (let i = 0; i < paths.length; i += SCOPE_LOAD_BATCH_SIZE) {
          if (cancelled) return;
          const chunk = paths.slice(i, i + SCOPE_LOAD_BATCH_SIZE);
          const currentState = useBlueprintStore.getState();
          await ensureSystemsLoadedBatch(
            chunk,
            {
              workspacePort: currentState.workspacePort,
              workingCopyPort: currentState.workingCopyPort,
              logger: currentState.logger,
              get: () => useBlueprintStore.getState(),
              set: partial => useBlueprintStore.setState(partial),
            },
            () => cancelled
          );
          if (!cancelled) {
            setProgress({
              isLoading: true,
              loaded: Math.min(i + chunk.length, paths.length),
              total: paths.length,
            });
          }
        }
      } finally {
        if (!cancelled) setProgress(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [scopeEntityRef, hasScope, isWorkspaceOpen, workspaceCatalog]);

  return progress;
}
