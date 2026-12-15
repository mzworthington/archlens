import React from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { LeftWorkspacePanel } from './layout/LeftWorkspacePanel';
import { Canvas } from './components/Canvas/Canvas';
import { TraceLensPanel } from '../tracelens/TraceLensPanel';
import { PropertyPanel } from './components/PropertyPanel/PropertyPanel';
import { Header } from './components/Header/Header';
import { ExtensionReadOnlyBanner } from './components/Canvas/ExtensionReadOnlyBanner';
import { CatalogRefreshOffer } from './components/CatalogRefreshOffer/CatalogRefreshOffer';
import { useWorkspaceDialogs } from './hooks/useWorkspaceDialogs';
import { useBundledWorkspaceBootstrap } from './hooks/useBundledWorkspaceBootstrap';
import { useBlankCanvasUnloadGuard } from './hooks/useBlankCanvasUnloadGuard';
import { useUrlSync } from './hooks/useUrlSync';
import { useWorkspaceLensSync } from './hooks/useWorkspaceLensSync';
import { useCollabRoomSync } from './hooks/useCollabRoomSync';
import { useCollabDiskAutosave } from './hooks/useCollabDiskAutosave';
import { CollabNameDialog } from './components/CollabNameDialog/CollabNameDialog';
import { useKeyboardNavigation } from './hooks/useKeyboardNavigation';
import { useBlueprintStore } from '../../../application/store/store';
import { WorkspacePanelRail } from './layout/WorkspacePanelRail';
import { useWorkspacePanelLayout } from './layout/useWorkspacePanelLayout';
import { WORKSPACE_PANEL_WIDTH } from './layout/workspacePanelLayout';
import { useWorkspaceSurfacePolicy } from './extensionPreview';
export const WorkspacePage: React.FC = () => {
  const setIsShortcutsOpen = useBlueprintStore(s => s.setIsShortcutsOpen);
  const layout = useWorkspacePanelLayout();
  const workspaceDialogs = useWorkspaceDialogs();
  const policy = useWorkspaceSurfacePolicy();

  useBundledWorkspaceBootstrap();
  useBlankCanvasUnloadGuard();
  useUrlSync();
  useWorkspaceLensSync();
  const collabJoin = useCollabRoomSync();
  useCollabDiskAutosave();

  useKeyboardNavigation({
    onShortcutsOpen: () => setIsShortcutsOpen(true),
  });

  const showLeftPanel = layout.showLeftSlot;
  const showLeftChrome = policy.showFullExplorer || policy.showTraceLensPanel;

  return (
    <ReactFlowProvider>
      <div className="flex flex-col h-dvh w-full bg-bp-canvas overflow-hidden text-slate-100">
        {policy.showSiteHeader ? <Header /> : null}
        {policy.showReadOnlyBanner ? <ExtensionReadOnlyBanner /> : null}
        <CatalogRefreshOffer />
        <div className="flex-1 flex overflow-hidden relative min-h-0">
          {showLeftPanel && showLeftChrome ? <LeftWorkspacePanel /> : null}
          {layout.isTraceLensMode ? <TraceLensPanel /> : <Canvas />}
          {policy.showPropertiesPanel && layout.showRightSlot ? <PropertyPanel /> : null}

          {!layout.isTraceLensMode && showLeftChrome ? (
            <>
              <WorkspacePanelRail
                slot="left"
                collapsed={layout.leftCollapsed}
                onToggle={layout.toggleLeftSlot}
                panelWidthPx={WORKSPACE_PANEL_WIDTH.left}
                expandTitle={
                  policy.showFullExplorer ? layout.leftRailTitle.expand : 'Show TraceLens'
                }
                collapseTitle={
                  policy.showFullExplorer ? layout.leftRailTitle.collapse : 'Hide TraceLens'
                }
                alwaysVisible={!policy.showFullExplorer}
              />
              {policy.showPropertiesPanel ? (
                <WorkspacePanelRail
                  slot="right"
                  collapsed={layout.rightCollapsed}
                  onToggle={layout.toggleRightSlot}
                  panelWidthPx={WORKSPACE_PANEL_WIDTH.right}
                  expandTitle="Show properties"
                  collapseTitle="Hide properties"
                />
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      {workspaceDialogs}
      {policy.showCollabFeatures ? (
        <CollabNameDialog
          isOpen={collabJoin.needsDisplayName}
          initialName={collabJoin.prefillName}
          joinError={collabJoin.joinError}
          onConfirm={collabJoin.confirmJoin}
          onCancel={collabJoin.cancelJoin}
        />
      ) : null}
    </ReactFlowProvider>
  );
};
