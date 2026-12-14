import type { LayoutEngineId } from '../../../core';
import type { ExternalSummaryBand, SourceProvenance } from '@archlens/core';
import type { DependencyViewMode } from '../../forensics/dependencyViewMode';
import type { LeftSlotPanelId } from '../../layout/workspacePanels';
import type { RightPanelTabId } from '../../layout/rightPanelTab';
import {
  dependencyModeForExternalToggles,
  toggleDependencyViewMode,
} from '../../forensics/dependencyViewMode';
import { isDesktopViewport } from '../layoutUtils';

export type { DependencyViewMode };

type UiStoreSlice = UiState & {
  isTraceLensPanelOpen?: boolean;
};

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastNotification {
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title?: string;
  actions?: ToastAction[];
}

export interface UiState {
  showTests: boolean;
  showUpstreamExternals: boolean;
  showDownstreamExternals: boolean;
  dependencyViewMode: DependencyViewMode;
  showCoupling: boolean;
  showCouplingSchemaDeps: boolean;
  guidedRefactorEntityRefs: string[] | null;
  showHotspotHeatmap: boolean;
  liteCanvas: boolean;
  layoutEngine: LayoutEngineId | null;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  rightPanelTab: RightPanelTabId;
  setRightPanelTab: (tab: RightPanelTabId) => void;
  activeLeftPanel: LeftSlotPanelId;
  setActiveLeftPanel: (panel: LeftSlotPanelId) => void;
  showDesignSystem: boolean;
  isDiffOpen: boolean;
  isImportMermaidOpen: boolean;
  isStartupOpen: boolean;
  isSamplesOpen: boolean;
  isCompareOpen: boolean;
  isShortcutsOpen: boolean;
  isFeatureFlagsOpen: boolean;
  isValidationOpen: boolean;
  setIsValidationOpen: (open: boolean) => void;
  childExternalsParentRef: string | null;
  expandedExternalHub: ExternalSummaryBand | null;
  isSourceCodeOpen: boolean;
  sourceCodeFilepath: string | null;
  sourceCodeProvenance: SourceProvenance | null;
  githubPat: string | null;
  setGithubPat: (pat: string | null) => void;
  notification: ToastNotification | null;
  mermaidEnrichBannerOpen: boolean;
  /** Sticky reminder after a browser lite scan - graduate to CLI for forensics. */
  browserLiteBannerOpen: boolean;
  /** Prompt to persist a browser-scan map to a blueprints folder or download. */
  isScanMapPersistOpen: boolean;
  focusedCyclePath: string[] | null;
  isLoading: boolean | string;
  diagramLoadCount: number;
  toggleShowTests: () => void;
  toggleShowUpstreamExternals: () => void;
  toggleShowDownstreamExternals: () => void;
  setShowUpstreamExternals: (show: boolean) => void;
  setShowDownstreamExternals: (show: boolean) => void;
  setDependencyViewMode: (mode: DependencyViewMode) => void;
  toggleShowSelectedDependenciesOnly: () => void;
  toggleShowCoupling: () => void;
  setShowCoupling: (show: boolean) => void;
  toggleShowCouplingSchemaDeps: () => void;
  setShowCouplingSchemaDeps: (show: boolean) => void;
  setGuidedRefactorEntityRefs: (entityRefs: string[] | null) => void;
  toggleShowHotspotHeatmap: () => void;
  toggleLiteCanvas: () => void;
  toggleLeftCollapsed: () => void;
  toggleRightCollapsed: () => void;
  setShowDesignSystem: (show: boolean) => void;
  setIsDiffOpen: (open: boolean) => void;
  setIsImportMermaidOpen: (open: boolean) => void;
  setIsStartupOpen: (open: boolean) => void;
  setIsSamplesOpen: (open: boolean) => void;
  setIsCompareOpen: (open: boolean) => void;
  setIsShortcutsOpen: (open: boolean) => void;
  setIsFeatureFlagsOpen: (open: boolean) => void;
  openChildLevelExternals: (parentEntityRef: string) => void;
  closeChildLevelExternals: () => void;
  setExpandedExternalHub: (band: ExternalSummaryBand | null) => void;
  openSourceCodeDialog: (filepath: string, source?: SourceProvenance) => void;
  closeSourceCodeDialog: () => void;
  setNotification: (notification: ToastNotification | null) => void;
  setMermaidEnrichBannerOpen: (open: boolean) => void;
  setBrowserLiteBannerOpen: (open: boolean) => void;
  setIsScanMapPersistOpen: (open: boolean) => void;
  setLayoutEngine: (engine: LayoutEngineId | null) => void;
  fitViewRequestId: number;
  requestFitView: () => void;
  focusNodeRequest: { entityRef: string; requestId: number } | null;
  requestFocusNode: (entityRef: string) => void;
  clearFocusNodeRequest: () => void;
  setFocusedCyclePath: (path: string[] | null) => void;
  setIsLoading: (loading: boolean | string) => void;
}

export const createUiState = (
  set: {
    bivarianceHack(
      partial: Partial<UiStoreSlice> | ((state: UiStoreSlice) => Partial<UiStoreSlice>)
    ): void;
  }['bivarianceHack']
): UiState => ({
  showTests: false,
  showUpstreamExternals: false,
  showDownstreamExternals: false,
  dependencyViewMode: 'full',
  showCoupling: false,
  showCouplingSchemaDeps: false,
  guidedRefactorEntityRefs: null,
  showHotspotHeatmap: true,
  liteCanvas: false,
  layoutEngine: null,
  leftCollapsed: true,
  rightCollapsed: !isDesktopViewport(),
  rightPanelTab: 'properties',
  setRightPanelTab: tab => set({ rightPanelTab: tab }),
  activeLeftPanel: 'traceLens',
  showDesignSystem: false,
  isDiffOpen: false,
  isImportMermaidOpen: false,
  isStartupOpen: true,
  isSamplesOpen: false,
  isCompareOpen: false,
  isShortcutsOpen: false,
  isFeatureFlagsOpen: false,
  isValidationOpen: false,
  setIsValidationOpen: open => set({ isValidationOpen: open }),
  childExternalsParentRef: null,
  expandedExternalHub: null,
  isSourceCodeOpen: false,
  sourceCodeFilepath: null,
  sourceCodeProvenance: null,
  notification: null,
  mermaidEnrichBannerOpen: false,
  browserLiteBannerOpen: false,
  isScanMapPersistOpen: false,
  fitViewRequestId: 0,
  focusNodeRequest: null,
  focusedCyclePath: null,
  isLoading: false,
  diagramLoadCount: 0,
  githubPat:
    typeof window !== 'undefined' && typeof localStorage !== 'undefined'
      ? localStorage.getItem('archlens_github_pat')
      : null,
  setGithubPat: pat => {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      if (pat) {
        localStorage.setItem('archlens_github_pat', pat);
      } else {
        localStorage.removeItem('archlens_github_pat');
      }
    }
    set({ githubPat: pat });
  },
  toggleShowTests: () => set(state => ({ showTests: !state.showTests })),
  toggleShowUpstreamExternals: () =>
    set(state => {
      const showUpstreamExternals = !state.showUpstreamExternals;
      return {
        showUpstreamExternals,
        dependencyViewMode: dependencyModeForExternalToggles(
          state.dependencyViewMode,
          showUpstreamExternals,
          state.showDownstreamExternals
        ),
      };
    }),
  toggleShowDownstreamExternals: () =>
    set(state => {
      const showDownstreamExternals = !state.showDownstreamExternals;
      return {
        showDownstreamExternals,
        dependencyViewMode: dependencyModeForExternalToggles(
          state.dependencyViewMode,
          state.showUpstreamExternals,
          showDownstreamExternals
        ),
      };
    }),
  setShowUpstreamExternals: show =>
    set(state => ({
      showUpstreamExternals: show,
      dependencyViewMode: dependencyModeForExternalToggles(
        state.dependencyViewMode,
        show,
        state.showDownstreamExternals
      ),
    })),
  setShowDownstreamExternals: show =>
    set(state => ({
      showDownstreamExternals: show,
      dependencyViewMode: dependencyModeForExternalToggles(
        state.dependencyViewMode,
        state.showUpstreamExternals,
        show
      ),
    })),
  setDependencyViewMode: mode =>
    set({
      dependencyViewMode: mode,
      // Chip / TraceLens mode switches keep Callers/Targets in sync with the canvas path.
      ...(mode === 'focus-externals'
        ? { showUpstreamExternals: true, showDownstreamExternals: true }
        : mode === 'focus'
          ? { showUpstreamExternals: false, showDownstreamExternals: false }
          : {}),
    }),
  toggleShowSelectedDependenciesOnly: () =>
    set(state => ({
      dependencyViewMode: toggleDependencyViewMode(state.dependencyViewMode),
    })),
  toggleShowCoupling: () => set(state => ({ showCoupling: !state.showCoupling })),
  setShowCoupling: show => set({ showCoupling: show }),
  toggleShowCouplingSchemaDeps: () =>
    set(state => ({ showCouplingSchemaDeps: !state.showCouplingSchemaDeps })),
  setShowCouplingSchemaDeps: show => set({ showCouplingSchemaDeps: show }),
  setGuidedRefactorEntityRefs: entityRefs => set({ guidedRefactorEntityRefs: entityRefs }),
  toggleShowHotspotHeatmap: () => set(state => ({ showHotspotHeatmap: !state.showHotspotHeatmap })),
  toggleLiteCanvas: () => set(state => ({ liteCanvas: !state.liteCanvas })),
  setActiveLeftPanel: panel =>
    set({
      activeLeftPanel: panel,
      leftCollapsed: false,
      isTraceLensPanelOpen: true,
    }),
  toggleLeftCollapsed: () =>
    set(state => ({
      leftCollapsed: !state.leftCollapsed,
      ...(!state.leftCollapsed ? { isTraceLensPanelOpen: false } : { isTraceLensPanelOpen: true }),
    })),
  toggleRightCollapsed: () => set(state => ({ rightCollapsed: !state.rightCollapsed })),
  setShowDesignSystem: show => set({ showDesignSystem: show }),
  setIsDiffOpen: open => set({ isDiffOpen: open }),
  setIsImportMermaidOpen: open => set({ isImportMermaidOpen: open }),
  setIsStartupOpen: open =>
    set(state => (state.isStartupOpen === open ? state : { isStartupOpen: open })),
  setIsSamplesOpen: open =>
    set(state => (state.isSamplesOpen === open ? state : { isSamplesOpen: open })),
  setIsCompareOpen: open => set({ isCompareOpen: open }),
  setIsShortcutsOpen: open => set({ isShortcutsOpen: open }),
  setIsFeatureFlagsOpen: open => set({ isFeatureFlagsOpen: open }),
  openChildLevelExternals: parentEntityRef => set({ childExternalsParentRef: parentEntityRef }),
  closeChildLevelExternals: () => set({ childExternalsParentRef: null }),
  setExpandedExternalHub: band => set({ expandedExternalHub: band }),
  openSourceCodeDialog: (filepath, source) =>
    set({
      isSourceCodeOpen: true,
      sourceCodeFilepath: filepath,
      sourceCodeProvenance: source ?? null,
    }),
  closeSourceCodeDialog: () =>
    set({ isSourceCodeOpen: false, sourceCodeFilepath: null, sourceCodeProvenance: null }),
  setNotification: notification => set({ notification }),
  setMermaidEnrichBannerOpen: open => set({ mermaidEnrichBannerOpen: open }),
  setBrowserLiteBannerOpen: open => set({ browserLiteBannerOpen: open }),
  setIsScanMapPersistOpen: open => set({ isScanMapPersistOpen: open }),
  setLayoutEngine: engine => set({ layoutEngine: engine }),
  requestFitView: () => set(state => ({ fitViewRequestId: state.fitViewRequestId + 1 })),
  requestFocusNode: entityRef =>
    set(state => ({
      focusNodeRequest: {
        entityRef,
        requestId: (state.focusNodeRequest?.requestId ?? 0) + 1,
      },
    })),
  clearFocusNodeRequest: () => set({ focusNodeRequest: null }),
  setFocusedCyclePath: path => set({ focusedCyclePath: path }),
  setIsLoading: loading => set({ isLoading: loading }),
});
