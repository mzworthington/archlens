import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useShallow } from 'zustand/react/shallow';
import { buildChaosRiskContextMap } from '@archlens/core/forensics';
import { useBlueprintStore } from '../../../application/store/store';
import {
  filterRankedEstateItems,
  rankEstateItems,
  sortRankedEstateItems,
} from '../../../application/recommendations/buildEstateRecommendations';
import { buildRefactorPlanForOffender } from '../../../application/forensics/build/buildRefactorPlan';
import {
  findForensicsOffenderByEntityRef,
  rankForensicsOffenders,
  resolveLookbackDays,
  loadedSystemsHaveForensics,
  type OffenderScope,
  type OffenderSignalFilter,
  type OffenderSortKey,
  type OffenderTestFilter,
  type RankedOffender,
} from '../../../application/forensics/rankOffenders';
import { buildTraceLensScopeOptions } from '../../../application/forensics/build/buildTraceLensScopeOptions';
import { useTraceLensUrlSync } from '../forensics/useTraceLensUrlSync';
import { useTraceLensScopeLoad } from '../forensics/useTraceLensScopeLoad';
import { ADVICELENS_CHAOSLENS_FLAG_ID } from '../../../application/navigation/featureGate';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTraceLensScopeFromUrl } from '../forensics/useTraceLensScopeFromUrl';
import { parseTraceLensUrl, buildTraceLensUrl } from '../forensics/traceLensUrl';
import {
  buildAdviceLensUrl,
  isAdviceLensUrl,
  parseAdviceLensUrl,
} from '../forensics/adviceLensUrl';

export type TraceLensView = 'offenders' | 'recommendations';

export type ActivePlan =
  | (ReturnType<typeof buildRefactorPlanForOffender> & {
      offender: RankedOffender;
    })
  | null;

export function useTraceLensPanelModel() {
  const {
    loadedSystems,
    workspaceCatalog,
    isWorkspaceOpen,
    isBrowserLiteWorkspace,
    browserScanGit,
    isSourceCodeOpen,
    sourceCodeFilepath,
    openSourceCodeDialog,
    closeSourceCodeDialog,
    resilienceSimulationResult,
    resilienceSafeguards,
  } = useBlueprintStore(
    useShallow(state => ({
      loadedSystems: state.loadedSystems,
      workspaceCatalog: state.workspaceCatalog,
      isWorkspaceOpen: state.isWorkspaceOpen,
      isBrowserLiteWorkspace: state.isBrowserLiteWorkspace,
      browserScanGit: state.browserScanGit,
      isSourceCodeOpen: state.isSourceCodeOpen,
      sourceCodeFilepath: state.sourceCodeFilepath,
      openSourceCodeDialog: state.openSourceCodeDialog,
      closeSourceCodeDialog: state.closeSourceCodeDialog,
      resilienceSimulationResult: state.resilienceSimulationResult,
      resilienceSafeguards: state.resilienceSafeguards,
    }))
  );

  const [location, setLocation] = useLocation();
  const search = useSearch();
  const adviceLensActive = isAdviceLensUrl(location, search);
  const urlState = adviceLensActive
    ? parseAdviceLensUrl(location, search)
    : parseTraceLensUrl(location, search);
  const scopeEntityRef = urlState.entityRef ?? null;
  const traceLensUrlState = adviceLensActive ? undefined : parseTraceLensUrl(location, search);
  const [scope, setScopeState] = useState<OffenderScope>(
    () => traceLensUrlState?.scope ?? 'components'
  );
  const manualScopeRef = useRef(Boolean(traceLensUrlState?.scope));
  const [filter, setFilterState] = useState<OffenderSignalFilter>(
    () => traceLensUrlState?.filter ?? 'all'
  );
  const [testFilter, setTestFilterState] = useState<OffenderTestFilter>(
    () => traceLensUrlState?.testFilter ?? 'prod'
  );
  const [sortKey, setSortKeyState] = useState<OffenderSortKey>(
    () => traceLensUrlState?.sortKey ?? 'default'
  );

  const syncFilterUrl = useCallback(
    (next: {
      scope?: OffenderScope;
      filter?: OffenderSignalFilter;
      testFilter?: OffenderTestFilter;
      sortKey?: OffenderSortKey;
    }) => {
      if (adviceLensActive) return;
      setLocation(
        buildTraceLensUrl(scopeEntityRef, {
          planEntityRef: urlState.planEntityRef,
          showSource: urlState.showSource,
          scope: next.scope ?? scope,
          filter: next.filter ?? filter,
          testFilter: next.testFilter ?? testFilter,
          sortKey: next.sortKey ?? sortKey,
        }),
        { replace: true }
      );
    },
    [
      adviceLensActive,
      filter,
      scope,
      scopeEntityRef,
      setLocation,
      sortKey,
      testFilter,
      urlState.planEntityRef,
      urlState.showSource,
    ]
  );

  const setScope = useCallback(
    (nextScope: OffenderScope) => {
      manualScopeRef.current = true;
      setScopeState(nextScope);
      syncFilterUrl({ scope: nextScope });
    },
    [syncFilterUrl]
  );
  const setFilter = useCallback(
    (nextFilter: OffenderSignalFilter) => {
      setFilterState(nextFilter);
      syncFilterUrl({ filter: nextFilter });
    },
    [syncFilterUrl]
  );
  const setTestFilter = useCallback(
    (nextTestFilter: OffenderTestFilter) => {
      setTestFilterState(nextTestFilter);
      syncFilterUrl({ testFilter: nextTestFilter });
    },
    [syncFilterUrl]
  );
  const setSortKey = useCallback(
    (nextSortKey: OffenderSortKey) => {
      setSortKeyState(nextSortKey);
      syncFilterUrl({ sortKey: nextSortKey });
    },
    [syncFilterUrl]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const traceLensView: TraceLensView = adviceLensActive ? 'recommendations' : 'offenders';
  const [activePlan, setActivePlan] = useState<ActivePlan>(null);

  const clearActivePlan = useCallback(() => {
    setActivePlan(null);
    closeSourceCodeDialog();
  }, [closeSourceCodeDialog]);

  const setActivePlanFromUrl = useCallback(
    (plan: NonNullable<ActivePlan>) => setActivePlan(plan),
    []
  );

  const hasScope = loadedSystems.length > 0 || isWorkspaceOpen;
  const hasForensicsData = loadedSystemsHaveForensics(loadedSystems);
  const rankingSystems = loadedSystems;

  const chaosContext = useMemo(
    () =>
      resilienceSimulationResult
        ? buildChaosRiskContextMap(loadedSystems, resilienceSimulationResult, resilienceSafeguards)
        : undefined,
    [loadedSystems, resilienceSimulationResult, resilienceSafeguards]
  );

  const includeChaosLensInAdvice = useFeatureFlag(ADVICELENS_CHAOSLENS_FLAG_ID);

  const estateRanking = useMemo(() => {
    const ranking = rankEstateItems(rankingSystems, {
      includeChaosLens: includeChaosLensInAdvice,
    });
    if (!chaosContext) return ranking;

    return {
      ...ranking,
      items: ranking.items.map(item => {
        if (!item.offender) return item;
        const offender = findForensicsOffenderByEntityRef(
          [...rankingSystems],
          item.offender.entityRef,
          chaosContext
        );
        return offender ? { ...item, offender } : item;
      }),
    };
  }, [rankingSystems, chaosContext, includeChaosLensInAdvice]);

  const ranked = useMemo(
    () => rankForensicsOffenders(rankingSystems, 'components', 'all', chaosContext, testFilter),
    [rankingSystems, chaosContext, testFilter]
  );

  const estateItems = useMemo(
    () =>
      sortRankedEstateItems(
        filterRankedEstateItems(estateRanking.items, {
          scope,
          scopeEntityRef,
          systems: rankingSystems,
          filter,
          testFilter,
          query: searchQuery,
        }),
        sortKey
      ),
    [
      estateRanking.items,
      scope,
      scopeEntityRef,
      rankingSystems,
      filter,
      testFilter,
      searchQuery,
      sortKey,
    ]
  );

  const scopeOptions = useMemo(
    () => buildTraceLensScopeOptions(rankingSystems, workspaceCatalog, ranked),
    [rankingSystems, workspaceCatalog, ranked]
  );

  useEffect(() => {
    if (manualScopeRef.current || loadedSystems.length === 0) return;
    const hasComponentDiagrams = loadedSystems.some(
      system => system.schema.level === 'component' || system.schema.level === 'code'
    );
    const hasContainerDiagrams = loadedSystems.some(
      system => system.schema.level === 'container' || system.schema.level === 'context'
    );
    if (!hasComponentDiagrams && hasContainerDiagrams) {
      setScopeState('containers');
    } else if (hasComponentDiagrams && !scopeEntityRef) {
      setScopeState('components');
    }
  }, [loadedSystems, scopeEntityRef]);

  useTraceLensScopeFromUrl({
    scopeEntityRef,
    workspaceCatalog,
    loadedSystems,
    setScope: setScopeState,
  });

  const scopeLoadProgress = useTraceLensScopeLoad({
    scopeEntityRef,
    hasScope,
    isWorkspaceOpen,
    workspaceCatalog,
    loadedSystems,
  });

  const offenders = estateItems;

  const refactorPlanOptions = useMemo(
    () => ({
      simulation: resilienceSimulationResult,
      sessionSafeguards: resilienceSafeguards,
    }),
    [resilienceSimulationResult, resilienceSafeguards]
  );

  useTraceLensUrlSync({
    loadedSystems,
    scopeEntityRef,
    activePlanEntityRef: activePlan?.offender.entityRef ?? null,
    setActivePlan: setActivePlanFromUrl,
    clearActivePlan,
    isSourceCodeOpen,
    sourceCodeFilepath,
    openSourceCodeDialog,
    closeSourceCodeDialog,
    refactorPlanOptions,
  });

  const lookback = useMemo(() => resolveLookbackDays(ranked), [ranked]);

  const resolveSourceProvenance = useCallback(
    (entityRef: string) => {
      for (const system of loadedSystems) {
        if (system.schema.nodes.some(node => node.entityRef === entityRef)) {
          return system.schema.source;
        }
      }
      return undefined;
    },
    [loadedSystems]
  );

  const setEntityScope = useCallback(
    (entityRef: string | null) => {
      clearActivePlan();
      setLocation(adviceLensActive ? buildAdviceLensUrl(entityRef) : buildTraceLensUrl(entityRef));
    },
    [adviceLensActive, clearActivePlan, setLocation]
  );

  const setTraceLensView = useCallback(
    (view: TraceLensView) => {
      const buildUrl = view === 'recommendations' ? buildAdviceLensUrl : buildTraceLensUrl;
      setLocation(
        buildUrl(scopeEntityRef, {
          planEntityRef: urlState.planEntityRef,
          showSource: urlState.showSource,
        }),
        { replace: true }
      );
    },
    [scopeEntityRef, setLocation, urlState.planEntityRef, urlState.showSource]
  );

  return {
    loadedSystems,
    setLocation,
    scopeEntityRef,
    urlState,
    scope,
    setScope,
    filter,
    setFilter,
    testFilter,
    setTestFilter,
    sortKey,
    setSortKey,
    searchQuery,
    setSearchQuery,
    traceLensView,
    activePlan,
    setActivePlan,
    clearActivePlan,
    hasScope,
    hasForensicsData,
    isBrowserLiteWorkspace,
    browserScanGit,
    estateRanking,
    offenders,
    scopeOptions,
    scopeLoadProgress,
    refactorPlanOptions,
    lookback,
    resolveSourceProvenance,
    setEntityScope,
    setTraceLensView,
  };
}

export type TraceLensPanelModel = ReturnType<typeof useTraceLensPanelModel>;
