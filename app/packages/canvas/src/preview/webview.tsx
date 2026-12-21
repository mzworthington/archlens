import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useBlueprintStore } from '../application/store/store';
import { createBrowserLayoutRegistry } from '../infrastructure/layout/createBrowserLayoutRegistry';
import { reactFlowGraphChangeAdapter } from '../infrastructure/layout/reactFlowGraphChangeAdapter';
import '../index.css';
import { CanvasPreview } from './CanvasPreview';

type PreviewBlueprint = { name: string; content: string };

export function readBlueprintPayload(): {
  yaml: string;
  hotspots: boolean;
  blueprints: PreviewBlueprint[];
  surface: 'map' | 'tracelens' | 'display';
  authoring: boolean;
  authorName?: string;
} {
  const blueprint = document.getElementById('blueprint');
  const yaml = blueprint?.textContent ? (JSON.parse(blueprint.textContent) as string) : '';
  const listed = document.getElementById('blueprints');
  const blueprints = listed?.textContent
    ? (JSON.parse(listed.textContent) as PreviewBlueprint[])
    : [];
  const surface =
    document.body.dataset.surface === 'tracelens' || document.body.dataset.surface === 'display'
      ? document.body.dataset.surface
      : 'map';
  return {
    yaml,
    hotspots: document.body.dataset.hotspots === 'on',
    blueprints,
    surface,
    authoring: document.body.dataset.authoring === 'on',
    ...(document.body.dataset.authorName ? { authorName: document.body.dataset.authorName } : {}),
  };
}

const root = document.getElementById('root');
if (root) {
  useBlueprintStore.getState().setPorts({
    graphChangePort: reactFlowGraphChangeAdapter,
    layoutRegistry: createBrowserLayoutRegistry(),
  });
  const payload = readBlueprintPayload();
  createRoot(root).render(
    <StrictMode>
      <CanvasPreview
        yaml={payload.yaml}
        hotspots={payload.hotspots}
        blueprints={payload.blueprints}
        surface={payload.surface}
        authoring={payload.authoring}
        authorName={payload.authorName}
      />
    </StrictMode>
  );
}
