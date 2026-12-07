import React, { useCallback, useEffect, useState } from 'react';
import { getSchemaEntityRef } from '@archlens/core';
import { useLocation, useSearch } from 'wouter';
import { useShallow } from 'zustand/react/shallow';
import { DiffMenu } from '../components/DiffMenu/DiffMenu';
import { ImportMermaidDialog } from '../components/ImportMermaidDialog/ImportMermaidDialog';
import { ChaosSpecDialog } from '../components/ChaosSpecDialog/ChaosSpecDialog';
import { ChaosSpecPickerDialog } from '../components/ChaosSpecPickerDialog/ChaosSpecPickerDialog';
import { StartupWorkspaceDialog } from '../components/StartupWorkspaceDialog/StartupWorkspaceDialog';
import { SamplesDialog } from '../components/SamplesDialog/SamplesDialog';
import { CompareDialog } from '../components/CompareDialog/CompareDialog';
import { KeyboardShortcutsDialog } from '../components/KeyboardShortcutsDialog/KeyboardShortcutsDialog';
import { FeatureFlagsDialog } from '../components/FeatureFlagsDialog/FeatureFlagsDialog';
import { ChildLevelExternalsDialog } from '../components/ChildLevelExternalsDialog/ChildLevelExternalsDialog';
import { WorkspaceSourceCodeDialog } from '../components/SourceCodeDialog/WorkspaceSourceCodeDialog';
import { ValidationDialog } from '../components/ValidationDialog/ValidationDialog';
import { CollabShareDialog } from '../components/CollabShareDialog/CollabShareDialog';
import { NameBlankWorkspaceDialog } from '../components/NameBlankWorkspaceDialog/NameBlankWorkspaceDialog';
import { SaveScanMapDialog } from '../components/SaveScanMapDialog/SaveScanMapDialog';
import { navigateToActiveWorkspaceEntity } from './navigateToActiveWorkspaceEntity';
import { useBlueprintStore } from '../../../../application/store/store';
import {
  beginWorkspaceOpen,
  markFolderWorkspacePreferred,
} from '../../../../application/store/workspaceOpenSession';
import {
  EMPTY_WORKSPACE_ENTITY_REF,
  EMPTY_WORKSPACE_PATH,
} from '../../../../application/store/states/diagramState/resetToEmptyWorkspace';
import { buildWorkspaceEntityHref } from '../../../../application/store/sandboxWorkspace';
import { persistBlankCanvasSessionFromSchema } from '../../../../application/store/states/ioState/blankCanvasSession';
import { shouldPromptSaveBeforeShare } from '../../../../application/store/states/ioState/blankWorkspacePlacement';
import { collabShareAudience } from '../../../../application/collab/collabShareAudience';
import { LazyMountOnOpen } from '../components/LazyMountOnOpen';
import { useCollabShareSession } from './useCollabShareSession';
import {
  isCreateBlankWorkspaceSearch,
  withoutCreateBlankWorkspaceSearch,
} from '../../../../application/navigation/workspaceUrl';

function folderPickerAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export function useWorkspaceDialogs(): React.ReactNode {
  const [location, setLocation] = useLocation();
  const search = useSearch();
  const collabShare = useCollabShareSession();
  const [nameBlankOpen, setNameBlankOpen] = useState(() => isCreateBlankWorkspaceSearch(search));
  const [shareAfterNamed, setShareAfterNamed] = useState(false);
  const {
    isDiffOpen,
    setIsDiffOpen,
    isImportMermaidOpen,
    setIsImportMermaidOpen,
    chaosSpecDialogMode,
    openChaosSpecDialog,
    closeChaosSpecDialog,
    isChaosSpecPickerOpen,
    closeChaosSpecPicker,
    isStartupOpen,
    setIsStartupOpen,
    isSamplesOpen,
    setIsSamplesOpen,
    isCompareOpen,
    setIsCompareOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isFeatureFlagsOpen,
    setIsFeatureFlagsOpen,
    childExternalsParentRef,
    isSourceCodeOpen,
    isValidationOpen,
    isLoading,
    liteScanProgress,
    openWorkspaceDirectory,
    openBundledSample,
    openBrowserLiteScan,
    openInTabCliScan,
    stopInTabCliSession,
    cancelBrowserLiteScan,
    resetToEmptyWorkspace,
    loadSchema,
    updateSchemaName,
    saveSchema,
    saveBlankCanvasToFolder,
    persistBrowserScanMapToFolder,
    persistBrowserScanMapDownload,
    dismissScanMapPersist,
    isScanMapPersistOpen,
    setNotification,
    loadedSystems,
    selectSystem,
  } = useBlueprintStore(
    useShallow(s => ({
      isDiffOpen: s.isDiffOpen,
      setIsDiffOpen: s.setIsDiffOpen,
      isImportMermaidOpen: s.isImportMermaidOpen,
      setIsImportMermaidOpen: s.setIsImportMermaidOpen,
      chaosSpecDialogMode: s.chaosSpecDialogMode,
      openChaosSpecDialog: s.openChaosSpecDialog,
      closeChaosSpecDialog: s.closeChaosSpecDialog,
      isChaosSpecPickerOpen: s.isChaosSpecPickerOpen,
      closeChaosSpecPicker: s.closeChaosSpecPicker,
      isStartupOpen: s.isStartupOpen,
      setIsStartupOpen: s.setIsStartupOpen,
      isSamplesOpen: s.isSamplesOpen,
      setIsSamplesOpen: s.setIsSamplesOpen,
      isCompareOpen: s.isCompareOpen,
      setIsCompareOpen: s.setIsCompareOpen,
      isShortcutsOpen: s.isShortcutsOpen,
      setIsShortcutsOpen: s.setIsShortcutsOpen,
      isFeatureFlagsOpen: s.isFeatureFlagsOpen,
      setIsFeatureFlagsOpen: s.setIsFeatureFlagsOpen,
      childExternalsParentRef: s.childExternalsParentRef,
      isSourceCodeOpen: s.isSourceCodeOpen,
      isValidationOpen: s.isValidationOpen,
      isLoading: s.isLoading,
      liteScanProgress: s.liteScanProgress,
      openWorkspaceDirectory: s.openWorkspaceDirectory,
      openBundledSample: s.openBundledSample,
      openBrowserLiteScan: s.openBrowserLiteScan,
      openInTabCliScan: s.openInTabCliScan,
      stopInTabCliSession: s.stopInTabCliSession,
      cancelBrowserLiteScan: s.cancelBrowserLiteScan,
      resetToEmptyWorkspace: s.resetToEmptyWorkspace,
      loadSchema: s.loadSchema,
      updateSchemaName: s.updateSchemaName,
      saveSchema: s.saveSchema,
      saveBlankCanvasToFolder: s.saveBlankCanvasToFolder,
      persistBrowserScanMapToFolder: s.persistBrowserScanMapToFolder,
      persistBrowserScanMapDownload: s.persistBrowserScanMapDownload,
      dismissScanMapPersist: s.dismissScanMapPersist,
      isScanMapPersistOpen: s.isScanMapPersistOpen,
      setNotification: s.setNotification,
      loadedSystems: s.loadedSystems,
      selectSystem: s.selectSystem,
    }))
  );

  useEffect(() => {
    if (!isCreateBlankWorkspaceSearch(search)) return;
    setShareAfterNamed(false);
    setNameBlankOpen(true);
    setIsStartupOpen(false);
  }, [search, setIsStartupOpen]);

  const handleOpenSample = useCallback(
    async (targetEntityRef?: string) => {
      const opened = await openBundledSample(targetEntityRef);
      if (!opened) return;

      setIsSamplesOpen(false);
      setIsStartupOpen(false);
      // Canvas on selected sample with TraceLens Explorer open — Resilience/ChaosLens stays off
      // until the user toggles it. Schema YAML stays one tab over.
      useBlueprintStore.setState({
        isResilienceMode: false,
        activeLeftPanel: 'traceLens',
        leftCollapsed: false,
        isTraceLensPanelOpen: true,
      });
      if (targetEntityRef) {
        const { schema, workspaceName } = useBlueprintStore.getState();
        const openedRef = getSchemaEntityRef(schema, workspaceName);
        setLocation(buildWorkspaceEntityHref(openedRef || targetEntityRef), { replace: true });
        return;
      }
      navigateToActiveWorkspaceEntity(setLocation, { sample: true });
    },
    [openBundledSample, setIsSamplesOpen, setIsStartupOpen, setLocation]
  );

  const handleOpenDirectory = useCallback(async () => {
    try {
      const opened = await openWorkspaceDirectory();
      if (!opened) return;
      setIsStartupOpen(false);
      navigateToActiveWorkspaceEntity(setLocation);
    } catch (err) {
      console.error('Failed to open workspace directory:', err);
    }
  }, [openWorkspaceDirectory, setIsStartupOpen, setLocation]);

  const handleBrowserLiteScan = useCallback(
    async (source?: { zipFile?: File }) => {
      try {
        const opened = await openBrowserLiteScan(source);
        if (!opened) return false;
        setIsStartupOpen(false);
        navigateToActiveWorkspaceEntity(setLocation);
        return true;
      } catch (err) {
        console.error('Failed to run browser lite scan:', err);
        return false;
      }
    },
    [openBrowserLiteScan, setIsStartupOpen, setLocation]
  );

  const handleInTabFullScan = useCallback(async () => {
    try {
      const opened = await openInTabCliScan();
      if (!useBlueprintStore.getState().isWorkspaceOpen) return opened;
      setIsStartupOpen(false);
      navigateToActiveWorkspaceEntity(setLocation);
      return true;
    } catch (err) {
      console.error('Failed to run in-tab CLI scan:', err);
      return false;
    }
  }, [openInTabCliScan, setIsStartupOpen, setLocation]);

  const handleImportMermaid = useCallback(() => {
    // Invalidate any in-flight Samples open, then prefer blank for this page session.
    beginWorkspaceOpen();
    markFolderWorkspacePreferred();
    resetToEmptyWorkspace();
    setIsStartupOpen(false);
    setLocation(buildWorkspaceEntityHref(EMPTY_WORKSPACE_ENTITY_REF), { replace: true });
    setIsImportMermaidOpen(true);
  }, [resetToEmptyWorkspace, setIsStartupOpen, setIsImportMermaidOpen, setLocation]);

  const openNamedBlankCanvas = useCallback(
    async (name: string, placement: 'file' | 'folder' | 'unsaved') => {
      // Invalidate any in-flight Samples open, then prefer blank for this page session.
      beginWorkspaceOpen();
      markFolderWorkspacePreferred();
      resetToEmptyWorkspace();
      updateSchemaName(name);
      setLocation(buildWorkspaceEntityHref(EMPTY_WORKSPACE_ENTITY_REF), { replace: true });

      if (placement === 'file') {
        const saved = await saveSchema();
        if (!saved) return false;
      } else if (placement === 'folder') {
        const saved = await saveBlankCanvasToFolder();
        if (!saved) return false;
      } else {
        persistBlankCanvasSessionFromSchema(
          EMPTY_WORKSPACE_PATH,
          useBlueprintStore.getState().schema,
          'unsaved'
        );
      }

      setNameBlankOpen(false);
      setIsStartupOpen(false);
      if (shareAfterNamed) {
        setShareAfterNamed(false);
        if (shouldPromptSaveBeforeShare(placement)) {
          setNotification({
            type: 'warning',
            title: 'Save before you share',
            message: 'Download or save the diagram first so you have a copy you can keep.',
          });
        } else {
          collabShare.openShareDialog();
        }
      }
      return true;
    },
    [
      collabShare,
      resetToEmptyWorkspace,
      saveBlankCanvasToFolder,
      saveSchema,
      setIsStartupOpen,
      setLocation,
      setNotification,
      shareAfterNamed,
      updateSchemaName,
    ]
  );

  const handleStartBlankCanvas = useCallback(() => {
    setShareAfterNamed(false);
    setNameBlankOpen(true);
  }, []);

  const handleShareBlankCanvas = useCallback(() => {
    setShareAfterNamed(true);
    setNameBlankOpen(true);
  }, []);

  const handleShareDirectory = useCallback(async () => {
    try {
      const opened = await openWorkspaceDirectory();
      if (!opened) return;
      setIsStartupOpen(false);
      navigateToActiveWorkspaceEntity(setLocation);
      collabShare.openShareDialog();
    } catch (err) {
      console.error('Failed to open workspace directory for share:', err);
    }
  }, [collabShare, openWorkspaceDirectory, setIsStartupOpen, setLocation]);

  const handleShareFile = useCallback(async () => {
    try {
      const opened = await loadSchema();
      if (!opened) return;
      setIsStartupOpen(false);
      collabShare.openShareDialog();
    } catch (err) {
      console.error('Failed to open file for share:', err);
    }
  }, [collabShare, loadSchema, setIsStartupOpen]);

  return (
    <>
      <LazyMountOnOpen isOpen={isDiffOpen}>
        <DiffMenu isOpen={isDiffOpen} onClose={() => setIsDiffOpen(false)} />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isImportMermaidOpen}>
        <ImportMermaidDialog
          isOpen={isImportMermaidOpen}
          onClose={() => setIsImportMermaidOpen(false)}
        />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={chaosSpecDialogMode != null}>
        <ChaosSpecDialog
          isOpen={chaosSpecDialogMode != null}
          mode={chaosSpecDialogMode ?? 'import'}
          onModeChange={openChaosSpecDialog}
          onClose={closeChaosSpecDialog}
        />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isChaosSpecPickerOpen}>
        <ChaosSpecPickerDialog isOpen={isChaosSpecPickerOpen} onClose={closeChaosSpecPicker} />
      </LazyMountOnOpen>
      {isStartupOpen ? (
        <StartupWorkspaceDialog
          isOpen={isStartupOpen}
          onOpenSample={() => setIsSamplesOpen(true)}
          onOpenDirectory={() => void handleOpenDirectory()}
          onBrowserLiteScan={handleBrowserLiteScan}
          onInTabFullScan={handleInTabFullScan}
          onStopInTabCli={stopInTabCliSession}
          onImportMermaid={handleImportMermaid}
          onStartBlankCanvas={handleStartBlankCanvas}
          onShareBlankCanvas={handleShareBlankCanvas}
          onShareDirectory={() => void handleShareDirectory()}
          onShareFile={() => void handleShareFile()}
          loadingMessage={
            typeof isLoading === 'string' ? isLoading : isLoading ? 'Loading...' : null
          }
          scanProgress={liteScanProgress}
          onCancelScan={cancelBrowserLiteScan}
          onEscape={() => setIsStartupOpen(false)}
        />
      ) : null}
      {isSamplesOpen ? (
        <SamplesDialog
          isOpen={isSamplesOpen}
          onSelectSample={entityRef => void handleOpenSample(entityRef)}
          onClose={() => setIsSamplesOpen(false)}
          loadingMessage={
            typeof isLoading === 'string' ? isLoading : isLoading ? 'Loading...' : null
          }
        />
      ) : null}
      <NameBlankWorkspaceDialog
        isOpen={nameBlankOpen}
        folderSaveAvailable={folderPickerAvailable()}
        busy={Boolean(isLoading)}
        onSaveFile={name => {
          void openNamedBlankCanvas(name, 'file');
        }}
        onSaveFolder={name => {
          void openNamedBlankCanvas(name, 'folder');
        }}
        onContinueUnsaved={name => {
          void openNamedBlankCanvas(name, 'unsaved');
        }}
        onCancel={() => {
          setNameBlankOpen(false);
          setShareAfterNamed(false);
          if (isCreateBlankWorkspaceSearch(search)) {
            setLocation(withoutCreateBlankWorkspaceSearch(location, search), { replace: true });
          }
        }}
      />
      <SaveScanMapDialog
        isOpen={isScanMapPersistOpen}
        folderSaveAvailable={folderPickerAvailable()}
        busy={Boolean(isLoading)}
        onSaveFolder={() => {
          void persistBrowserScanMapToFolder();
        }}
        onDownload={() => {
          void persistBrowserScanMapDownload();
        }}
        onKeepInMemory={dismissScanMapPersist}
      />
      <CollabShareDialog
        isOpen={collabShare.shareOpen}
        initialName={collabShare.initialName}
        participants={collabShare.participants}
        canEndRoom={collabShare.canEndRoom}
        audience={collabShareAudience(import.meta.env.VITE_COLLAB_WS_URL)}
        diagrams={loadedSystems.map(system => ({ path: system.path, name: system.name }))}
        onOpenDiagram={path => {
          void selectSystem(path);
        }}
        onCopyLink={collabShare.handleCopyLink}
        onSaveName={collabShare.onSaveName}
        onEndRoom={collabShare.handleEndRoom}
        onCancel={collabShare.onCancelShare}
      />
      <LazyMountOnOpen isOpen={isCompareOpen}>
        <CompareDialog isOpen={isCompareOpen} onClose={() => setIsCompareOpen(false)} />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isShortcutsOpen}>
        <KeyboardShortcutsDialog
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
        />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isFeatureFlagsOpen}>
        <FeatureFlagsDialog
          isOpen={isFeatureFlagsOpen}
          onClose={() => setIsFeatureFlagsOpen(false)}
        />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={childExternalsParentRef != null}>
        <ChildLevelExternalsDialog />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isSourceCodeOpen}>
        <WorkspaceSourceCodeDialog />
      </LazyMountOnOpen>
      <LazyMountOnOpen isOpen={isValidationOpen}>
        <ValidationDialog />
      </LazyMountOnOpen>
    </>
  );
}
