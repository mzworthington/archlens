import React from 'react';
import { Searchbar } from '../Searchbar/Searchbar';
import { MobilePanelToggles } from '../MobilePanelToggles/MobilePanelToggles';
import {
  ToolbarEditActions,
  ToolbarOverflowMenu,
  ToolbarPendingChangesButton,
  ToolbarShortcutsButton,
} from '../ActionControls/ActionControls';
import { LayoutEngineControls } from '../LayoutEngineControls/LayoutEngineControls';
import { useWorkspaceSurfacePolicy } from '../../extensionPreview';
import { LensToolbarControls } from './LensToolbarControls';
import { LiteCanvasButton } from './LiteCanvasButton';
import { CollabDiagramSwitcher } from './CollabDiagramSwitcher';
import { ToolbarShareButton } from './ToolbarShareButton';

const toolbarActions = (
  <>
    <ToolbarShortcutsButton />
    <ToolbarShareButton />
    <ToolbarPendingChangesButton />
    <ToolbarEditActions />
    <ToolbarOverflowMenu />
  </>
);

function ExtensionWorkspaceToolbar() {
  return (
    <div
      className="flex items-center gap-2 w-full min-w-0 overflow-x-auto flex-nowrap [scrollbar-width:thin]"
      onPointerDown={e => e.stopPropagation()}
      data-testid="workspace-toolbar"
    >
      <div className="flex-1 min-w-[9rem]">
        <Searchbar fillWidth />
      </div>
      <LayoutEngineControls />
      <LiteCanvasButton />
      <LensToolbarControls />
      <div className="flex items-center gap-1 shrink-0">{toolbarActions}</div>
    </div>
  );
}

export const WorkspaceToolbar: React.FC = () => {
  const { host } = useWorkspaceSurfacePolicy();
  if (host === 'extension') return <ExtensionWorkspaceToolbar />;

  return (
    <div
      className="flex flex-col gap-2 w-full min-w-0 max-w-full"
      onPointerDown={e => e.stopPropagation()}
      data-testid="workspace-toolbar"
    >
      <MobilePanelToggles />

      {/* Row 1: search + primary actions - never competes with layout/lens controls */}
      <div className="flex items-center gap-2 w-full min-w-0">
        <div className="flex-1 min-w-0 max-w-md">
          <Searchbar collapsibleOnMobile fillWidth />
        </div>
        <div className="flex items-center gap-1 shrink-0">{toolbarActions}</div>
      </div>

      {/* Row 2: layout + lenses - horizontal scroll on narrow viewports */}
      <div className="flex items-center gap-2 w-full min-w-0 overflow-x-auto flex-nowrap [scrollbar-width:thin]">
        <CollabDiagramSwitcher />
        <LayoutEngineControls />
        <LiteCanvasButton />
        <div className="h-6 w-px bg-slate-800 shrink-0" aria-hidden />
        <LensToolbarControls />
      </div>
    </div>
  );
};
