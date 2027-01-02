import { describe, it, expect, vi, afterEach } from 'vitest';
import { useBlueprintStore } from '../store';
import { createUiState } from './uiState';

function mockDesktopViewport(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 640px') ? matches : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uiState Actions & State Management', () => {
  it('should initialize with correct default UI state', () => {
    const state = useBlueprintStore.getState();
    expect(state.showTests).toBe(false);
    expect(state.showUpstreamExternals).toBe(false);
    expect(state.showDownstreamExternals).toBe(false);
    expect(state.dependencyViewMode).toBe('full');
    expect(state.showCoupling).toBe(false);
    expect(state.showHotspotHeatmap).toBe(true);
    expect(state.liteCanvas).toBe(false);
    expect(state.leftCollapsed).toBe(true);
    expect(state.rightCollapsed).toBe(false);
    expect(state.rightPanelTab).toBe('properties');
    expect(state.activeLeftPanel).toBe('traceLens');
    expect(state.showDesignSystem).toBe(false);
    expect(state.isDiffOpen).toBe(false);
  });

  it('should set isDiffOpen value via setIsDiffOpen action', () => {
    const store = useBlueprintStore.getState();
    expect(store.isDiffOpen).toBe(false);

    store.setIsDiffOpen(true);
    expect(useBlueprintStore.getState().isDiffOpen).toBe(true);

    store.setIsDiffOpen(false);
    expect(useBlueprintStore.getState().isDiffOpen).toBe(false);
  });

  it('should toggle showTests property via toggleShowTests action', () => {
    const store = useBlueprintStore.getState();
    expect(store.showTests).toBe(false);

    store.toggleShowTests();
    expect(useBlueprintStore.getState().showTests).toBe(true);

    store.toggleShowTests();
    expect(useBlueprintStore.getState().showTests).toBe(false);
  });

  it('should toggle upstream and downstream external visibility', () => {
    const store = useBlueprintStore.getState();
    expect(store.showUpstreamExternals).toBe(false);
    expect(store.showDownstreamExternals).toBe(false);

    store.toggleShowUpstreamExternals();
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(true);

    store.toggleShowDownstreamExternals();
    expect(useBlueprintStore.getState().showDownstreamExternals).toBe(true);

    store.setShowUpstreamExternals(false);
    store.setShowDownstreamExternals(false);
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(false);
    expect(useBlueprintStore.getState().showDownstreamExternals).toBe(false);
  });

  it('promotes dependency focus to include externals when callers are turned on', () => {
    useBlueprintStore.setState({
      dependencyViewMode: 'focus',
      showUpstreamExternals: false,
      showDownstreamExternals: false,
    });
    useBlueprintStore.getState().toggleShowUpstreamExternals();
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(true);
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus-externals');
  });

  it('demotes focus-externals when both callers and targets are turned off', () => {
    useBlueprintStore.setState({
      dependencyViewMode: 'focus-externals',
      showUpstreamExternals: true,
      showDownstreamExternals: true,
    });
    useBlueprintStore.getState().setShowUpstreamExternals(false);
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus-externals');
    useBlueprintStore.getState().setShowDownstreamExternals(false);
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(false);
    expect(useBlueprintStore.getState().showDownstreamExternals).toBe(false);
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus');
  });

  it('keeps the dependency toggle when a node is selected or cleared', () => {
    useBlueprintStore.setState({ dependencyViewMode: 'full', selectedNodeId: null });
    useBlueprintStore.getState().selectNode('nodeA');
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('full');
    expect(useBlueprintStore.getState().selectedNodeId).toBe('nodeA');

    useBlueprintStore.setState({
      dependencyViewMode: 'focus-externals',
      showUpstreamExternals: true,
      showDownstreamExternals: true,
    });
    useBlueprintStore.getState().selectNode(null);
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus-externals');
    expect(useBlueprintStore.getState().selectedNodeId).toBeNull();
  });

  it('should toggle dependency focus via toggleShowSelectedDependenciesOnly', () => {
    useBlueprintStore.setState({ dependencyViewMode: 'full' });
    const store = useBlueprintStore.getState();
    expect(store.dependencyViewMode).toBe('full');

    store.toggleShowSelectedDependenciesOnly();
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus');

    store.toggleShowSelectedDependenciesOnly();
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('full');
  });

  it('should set dependency view mode via setDependencyViewMode and sync external toggles', () => {
    const store = useBlueprintStore.getState();
    store.setDependencyViewMode('focus-externals');
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus-externals');
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(true);
    expect(useBlueprintStore.getState().showDownstreamExternals).toBe(true);

    store.setDependencyViewMode('focus');
    expect(useBlueprintStore.getState().dependencyViewMode).toBe('focus');
    expect(useBlueprintStore.getState().showUpstreamExternals).toBe(false);
    expect(useBlueprintStore.getState().showDownstreamExternals).toBe(false);
  });

  it('should toggle showCoupling property via toggleShowCoupling action', () => {
    const store = useBlueprintStore.getState();
    expect(store.showCoupling).toBe(false);

    store.toggleShowCoupling();
    expect(useBlueprintStore.getState().showCoupling).toBe(true);

    store.toggleShowCoupling();
    expect(useBlueprintStore.getState().showCoupling).toBe(false);
  });

  it('should toggle showHotspotHeatmap via toggleShowHotspotHeatmap action', () => {
    const store = useBlueprintStore.getState();
    expect(store.showHotspotHeatmap).toBe(true);

    store.toggleShowHotspotHeatmap();
    expect(useBlueprintStore.getState().showHotspotHeatmap).toBe(false);

    store.toggleShowHotspotHeatmap();
    expect(useBlueprintStore.getState().showHotspotHeatmap).toBe(true);
  });

  it('should toggle liteCanvas via toggleLiteCanvas action', () => {
    const store = useBlueprintStore.getState();
    expect(store.liteCanvas).toBe(false);

    store.toggleLiteCanvas();
    expect(useBlueprintStore.getState().liteCanvas).toBe(true);

    store.toggleLiteCanvas();
    expect(useBlueprintStore.getState().liteCanvas).toBe(false);
  });

  it('should manage leftCollapsed and rightCollapsed panel states', () => {
    useBlueprintStore.setState({ leftCollapsed: true, rightCollapsed: false });
    const store = useBlueprintStore.getState();
    expect(store.leftCollapsed).toBe(true);
    expect(store.rightCollapsed).toBe(false);

    store.toggleLeftCollapsed();
    expect(useBlueprintStore.getState().leftCollapsed).toBe(false);

    store.toggleLeftCollapsed();
    expect(useBlueprintStore.getState().leftCollapsed).toBe(true);

    store.toggleRightCollapsed();
    expect(useBlueprintStore.getState().rightCollapsed).toBe(true);

    store.toggleRightCollapsed();
    expect(useBlueprintStore.getState().rightCollapsed).toBe(false);
  });

  it('should set showDesignSystem value via setShowDesignSystem action', () => {
    const store = useBlueprintStore.getState();
    expect(store.showDesignSystem).toBe(false);

    store.setShowDesignSystem(true);
    expect(useBlueprintStore.getState().showDesignSystem).toBe(true);

    store.setShowDesignSystem(false);
    expect(useBlueprintStore.getState().showDesignSystem).toBe(false);
  });

  it('should automatically expand right panel when a node is selected on desktop', () => {
    mockDesktopViewport(true);
    useBlueprintStore.setState({ rightCollapsed: true, selectedNodeId: null });

    const store = useBlueprintStore.getState();
    expect(store.rightCollapsed).toBe(true);

    store.selectNode('nodeA');

    expect(useBlueprintStore.getState().rightCollapsed).toBe(false);
    expect(useBlueprintStore.getState().selectedNodeId).toBe('nodeA');
  });

  it('should keep right panel collapsed when a node is selected on mobile', () => {
    mockDesktopViewport(false);
    useBlueprintStore.setState({ rightCollapsed: true, selectedNodeId: null });

    useBlueprintStore.getState().selectNode('nodeA');

    expect(useBlueprintStore.getState().rightCollapsed).toBe(true);
    expect(useBlueprintStore.getState().selectedNodeId).toBe('nodeA');
  });

  it('should expand right panel on mobile when expandPanel is requested', () => {
    mockDesktopViewport(false);
    useBlueprintStore.setState({ rightCollapsed: true, selectedNodeId: null });

    useBlueprintStore.getState().selectNode('nodeA', { expandPanel: true });

    expect(useBlueprintStore.getState().rightCollapsed).toBe(false);
    expect(useBlueprintStore.getState().selectedNodeId).toBe('nodeA');
  });

  it('should initialize focusedCyclePath to null and set it via setFocusedCyclePath', () => {
    const store = useBlueprintStore.getState();
    expect(store.focusedCyclePath).toBe(null);

    store.setFocusedCyclePath(['node-a', 'node-b', 'node-a']);
    expect(useBlueprintStore.getState().focusedCyclePath).toEqual(['node-a', 'node-b', 'node-a']);

    store.setFocusedCyclePath(null);
    expect(useBlueprintStore.getState().focusedCyclePath).toBe(null);
  });

  it('opens child level externals modal without leaving the diagram', () => {
    const store = useBlueprintStore.getState();
    store.openChildLevelExternals('billing/system');

    const state = useBlueprintStore.getState();
    expect(state.childExternalsParentRef).toBe('billing/system');

    store.closeChildLevelExternals();
    expect(useBlueprintStore.getState().childExternalsParentRef).toBeNull();
  });
});

describe('legacy github PAT storage (MZW-302)', () => {
  it('clears leftover archlens_github_pat from localStorage on load', () => {
    localStorage.setItem('archlens_github_pat', 'ghp_leftover');
    createUiState(vi.fn());
    expect(localStorage.getItem('archlens_github_pat')).toBeNull();
  });
});
