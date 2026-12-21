import { useCallback, useState } from 'react';
import { useBlueprintStore } from '../../../../../application/store/store';
import type { LayoutEngineId } from '../../../../../core';

export const LAYOUT_ENGINE_OPTIONS: Array<{
  id: LayoutEngineId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'dagre', label: 'Dagre', shortLabel: 'DAG' },
  { id: 'elk', label: 'ELK', shortLabel: 'ELK' },
  { id: 'd3-hierarchy', label: 'd3-hierarchy', shortLabel: 'D3' },
];

export function useLayoutEnginePicker() {
  const layoutEngine = useBlueprintStore(s => s.layoutEngine);
  const hasSavedLayout = useBlueprintStore(s =>
    Boolean(
      s.layoutCustomized ||
      s.schema?.nodes?.some(
        node =>
          node.position !== undefined &&
          Number.isFinite(node.position.x) &&
          Number.isFinite(node.position.y)
      )
    )
  );
  const setLayoutEngine = useBlueprintStore(s => s.setLayoutEngine);
  const applyClientLayout = useBlueprintStore(s => s.applyClientLayout);
  const [pendingEngine, setPendingEngine] = useState<LayoutEngineId | null>(null);

  const applyEngine = useCallback(
    (engine: LayoutEngineId) => {
      setLayoutEngine(engine);
      void applyClientLayout({ clearSavedPositions: true });
    },
    [setLayoutEngine, applyClientLayout]
  );

  const pickLayoutEngine = useCallback(
    (engine: LayoutEngineId) => {
      if (hasSavedLayout) {
        setPendingEngine(engine);
        return;
      }
      applyEngine(engine);
    },
    [applyEngine, hasSavedLayout]
  );

  const confirmOverwrite = useCallback(() => {
    if (!pendingEngine) return;
    const engine = pendingEngine;
    setPendingEngine(null);
    applyEngine(engine);
  }, [applyEngine, pendingEngine]);

  const cancelOverwrite = useCallback(() => {
    setPendingEngine(null);
  }, []);

  return { layoutEngine, pickLayoutEngine, pendingEngine, confirmOverwrite, cancelOverwrite };
}
