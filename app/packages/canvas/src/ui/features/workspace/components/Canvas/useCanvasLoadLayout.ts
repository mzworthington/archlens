import { useEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useBlueprintStore } from '../../../../../application/store/store';
import {
  hasSessionLayout,
  schemaLayoutFingerprint,
} from '../../../../../application/store/sessionLayoutCache';
import {
  beginDiagramLoad,
  DIAGRAM_LAYOUT_MESSAGE,
  endDiagramLoad,
} from '../../../../../application/store/diagramLoadSession';
import { yieldToUi } from '../../../../../application/store/yieldToUi';
import { shouldAutoLayoutOnLoad } from '../../../../../application/store/layoutUtils';
import { viewportForLoadedDiagram } from '../../../../../application/canvas/diagramViewport';

export function useCanvasLoadLayout(
  currentFilePath: string,
  layoutSessionId: number,
  applyClientLayout: (options?: {
    signal?: AbortSignal;
    persistToSchema?: boolean;
    recordHistory?: boolean;
    engine?: import('../../../../../core').LayoutEngineId;
  }) => Promise<void>,
  options: { layoutEveryLoad?: boolean } = {}
): void {
  const layoutEveryLoad = options.layoutEveryLoad === true;
  const { fitView, setViewport } = useReactFlow();
  const fitViewRef = useRef(fitView);
  const setViewportRef = useRef(setViewport);
  fitViewRef.current = fitView;
  setViewportRef.current = setViewport;
  const fitViewRequestId = useBlueprintStore(s => s.fitViewRequestId);

  useEffect(() => {
    if (fitViewRequestId === 0) return;
    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => {
        const { focusNodeRequest, schema } = useBlueprintStore.getState();
        if (focusNodeRequest) return;
        const nodeCount = schema.nodes.length;
        const viewport = viewportForLoadedDiagram(nodeCount);
        if (viewport.kind === 'blank') return;
        const fit = (attempt: number) => {
          void Promise.resolve(
            fitViewRef.current({
              padding: viewport.padding,
              maxZoom: viewport.maxZoom,
              includeHiddenNodes: viewport.includeHiddenNodes,
              duration: attempt === 0 ? 200 : 0,
            })
          ).then(applied => {
            if (applied !== false || attempt >= 12) return;
            innerRaf = requestAnimationFrame(() => fit(attempt + 1));
          });
        };
        fit(0);
      });
    });
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
    };
  }, [fitViewRequestId]);

  useEffect(() => {
    const controller = new AbortController();
    const layoutSessionAtStart = layoutSessionId;
    const filePathAtStart = currentFilePath;

    const run = async () => {
      const { schema, currentFilePath: activePath } = useBlueprintStore.getState();
      const fingerprint = schemaLayoutFingerprint(schema);
      const needsLayout = layoutEveryLoad
        ? schema.nodes.length > 0
        : shouldAutoLayoutOnLoad(schema) && !hasSessionLayout(activePath, fingerprint);

      let layoutStarted = false;
      let fittedAfterLayout = false;
      try {
        if (needsLayout) {
          beginDiagramLoad(
            () => useBlueprintStore.getState(),
            partial => useBlueprintStore.setState(partial),
            DIAGRAM_LAYOUT_MESSAGE
          );
          layoutStarted = true;
          await yieldToUi();
          if (controller.signal.aborted) return;
          const { layoutEngine: currentEngine } = useBlueprintStore.getState();
          if (currentEngine !== 'dagre') {
            useBlueprintStore.setState({ layoutEngine: 'dagre' });
          }
          await applyClientLayout({
            signal: controller.signal,
            engine: 'dagre',
            recordHistory: false,
          });
          if (controller.signal.aborted) return;
          // Fit after the laid-out nodes commit. An inline fitView here still sees the
          // stacked positions and leaves every node but one outside the viewport.
          useBlueprintStore.getState().requestFitView();
          fittedAfterLayout = true;
        }
      } finally {
        if (layoutStarted) {
          endDiagramLoad(
            () => useBlueprintStore.getState(),
            partial => useBlueprintStore.setState(partial)
          );
        }
      }

      const stillCurrent =
        useBlueprintStore.getState().layoutSessionId === layoutSessionAtStart &&
        useBlueprintStore.getState().currentFilePath === filePathAtStart;
      if (!stillCurrent || controller.signal.aborted || fittedAfterLayout) return;

      const loaded = useBlueprintStore.getState();
      if (loaded.focusNodeRequest) return;
      const viewport = viewportForLoadedDiagram(loaded.schema.nodes.length);
      if (viewport.kind === 'blank') {
        void setViewportRef.current?.({ x: 0, y: 0, zoom: viewport.zoom });
        return;
      }
      useBlueprintStore.getState().requestFitView();
    };

    void run();
    return () => controller.abort();
  }, [currentFilePath, layoutSessionId, applyClientLayout, layoutEveryLoad]);
}
