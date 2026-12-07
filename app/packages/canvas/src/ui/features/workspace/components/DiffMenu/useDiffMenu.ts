import { useCallback, useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { summarizeDiffTraceLensRisk } from '@archlens/core';
import { useBlueprintStore } from '../../../../../application/store/store';
import type { SchemaDiff } from '../../../../../core';
import {
  keepDiskConfirmMessage,
  keepDiskRequiresRoomPush,
  shouldPreviewCollabVsDisk,
} from '../../../../../application/workspace/collabVsDisk';

export function useDiffMenu(isOpen: boolean, onClose: () => void) {
  const {
    checkPendingChanges,
    currentFilePath,
    initSchema,
    loadedSystems,
    logger,
    saveActiveDiagram,
    setNotification,
    workingCopyPort,
    collabSessionPort,
    isWorkspaceOpen,
  } = useBlueprintStore(
    useShallow(s => ({
      checkPendingChanges: s.checkPendingChanges,
      currentFilePath: s.currentFilePath,
      initSchema: s.initSchema,
      loadedSystems: s.loadedSystems,
      logger: s.logger,
      saveActiveDiagram: s.saveActiveDiagram,
      setNotification: s.setNotification,
      workingCopyPort: s.workingCopyPort,
      collabSessionPort: s.collabSessionPort,
      isWorkspaceOpen: s.isWorkspaceOpen,
    }))
  );
  const [diff, setDiff] = useState<SchemaDiff | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchDiff = useCallback(async () => {
    setLoading(true);
    try {
      const result = await workingCopyPort.computeSchemaDiff(currentFilePath);
      setDiff(result);
    } catch (err) {
      logger.error('Failed to compute schema diff', err);
    } finally {
      setLoading(false);
    }
  }, [currentFilePath, logger, workingCopyPort]);

  useEffect(() => {
    if (isOpen) {
      fetchDiff();
    }
  }, [isOpen, fetchDiff]);

  const handleRevert = async () => {
    const collabActive = Boolean(collabSessionPort?.isActive());
    if (!confirm(keepDiskConfirmMessage(collabActive))) {
      return;
    }

    try {
      const system = loadedSystems.find(s => s.path === currentFilePath);
      const originalSchema = await workingCopyPort.revertWorkingSchema({
        filePath: currentFilePath,
        systemName: system?.schema.name,
        systemVersion: system?.schema.version,
        systemLevel: system?.schema.level,
        systemEntityRef: system?.schema.entityRef,
      });

      initSchema(originalSchema);
      if (keepDiskRequiresRoomPush(Boolean(collabSessionPort?.isActive()))) {
        collabSessionPort.pushSchema(originalSchema);
      }
      await checkPendingChanges?.();
      logger.info('Reverted active diagram changes to baseline version');
      onClose();
    } catch (err) {
      logger.error('Failed to revert active diagram draft changes', err);
    }
  };

  const handleCommit = async () => {
    setLoading(true);
    try {
      const success = await saveActiveDiagram();
      if (success) {
        setNotification({
          type: 'success',
          title: 'Changes Committed',
          message: `Successfully committed pending draft changes to ${currentFilePath.split('/').pop()}`,
        });
        await fetchDiff();
      }
    } catch (err) {
      logger.error('Failed to commit active diagram changes', err);
      setNotification({
        type: 'error',
        title: 'Commit Failed',
        message: (err as Error).message || 'Failed to commit draft changes.',
      });
    } finally {
      setLoading(false);
    }
  };

  const hasChanges =
    !!diff &&
    (diff.nodes.added.length > 0 ||
      diff.nodes.modified.length > 0 ||
      diff.nodes.deleted.length > 0 ||
      diff.dependencies.added.length > 0 ||
      diff.dependencies.deleted.length > 0);

  const previewCollabVsDisk = shouldPreviewCollabVsDisk({
    collabActive: Boolean(collabSessionPort?.isActive()),
    isWorkspaceOpen: Boolean(isWorkspaceOpen),
  });

  const traceLensRisk = useMemo(() => {
    if (!diff || !hasChanges) return null;
    const system = loadedSystems.find(s => s.path === currentFilePath);
    if (!system) return null;
    return summarizeDiffTraceLensRisk([{ relativePath: system.path, schema: system.schema }], {
      files: [{ relativePath: system.path, status: 'modified', diff }],
    });
  }, [currentFilePath, diff, hasChanges, loadedSystems]);

  return {
    diff,
    loading,
    hasChanges,
    traceLensRisk,
    handleRevert,
    handleCommit,
    previewCollabVsDisk,
  };
}
