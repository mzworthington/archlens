import { useCallback } from 'react';
import type { SourceProvenance } from '@archlens/core';
import { useBlueprintStore } from '../../../../application/store/store';
import { useExtensionOpenSource } from '../extensionPreview';

export function useOpenSourceHandler(): (filepath: string, source?: SourceProvenance) => void {
  const openSourceCodeDialog = useBlueprintStore(state => state.openSourceCodeDialog);
  const openInEditor = useExtensionOpenSource();

  return useCallback(
    (filepath: string, source?: SourceProvenance) => {
      if (openInEditor) {
        void openInEditor(filepath).then(opened => {
          if (!opened) {
            openSourceCodeDialog(filepath, source);
          }
        });
        return;
      }
      openSourceCodeDialog(filepath, source);
    },
    [openInEditor, openSourceCodeDialog]
  );
}
