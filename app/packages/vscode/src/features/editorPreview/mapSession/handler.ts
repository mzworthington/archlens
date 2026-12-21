import { NO_LOWER_COPY, sameEditorPath } from '../copyConstants';
import { decideBack, decideDrill } from '../navigation';
import type { MapPanelAction, MapSessionHost } from './ports';

export async function handleMapAction(host: MapSessionHost, action: MapPanelAction): Promise<void> {
  if (action.type === 'sync') {
    await host.writeSynced(action.yaml, action.path);
    host.applyMapChrome();
    return;
  }
  if (action.type === 'saveBlueprint') {
    const written = await host.writeReviewed(action.files);
    if (written) await host.refreshAuthoringMap();
    return;
  }
  if (action.type === 'writeBlueprint') {
    const written = await host.writeWorkspace(action.path, action.yaml);
    if (written) {
      host.setShownPath(action.path);
      host.clearSynced();
      await host.refreshAuthoringMap();
    }
    return;
  }
  if (action.type === 'editSchema') {
    await host.openBlueprintEditor();
    return;
  }
  const view = host.readView();
  if (!view) {
    if (action.type === 'openSource') {
      host.postOpenSourceResult(action.requestId, false);
    }
    return;
  }
  const root = view.workspaceRoot;
  if (action.type === 'openSource') {
    const opened = await host.openWorkspaceSource(root, action.filepath);
    host.postOpenSourceResult(action.requestId, opened);
    return;
  }
  if (!root) {
    if (action.type === 'drill') {
      host.showMessage(NO_LOWER_COPY);
    }
    return;
  }
  const files = await host.listBlueprintFiles(root);
  if (action.type === 'drill') {
    const decision = decideDrill({
      files,
      focusedEntityRef: action.entityRef,
      currentPath: view.diagram.sourcePath,
    });
    if (decision.kind === 'none') {
      host.showMessage(decision.message);
      return;
    }
    const system = view.diagram.systems.find(item => item.entityRef === action.entityRef);
    const targetPath = decision.diagram.sourcePath;
    const prior = view.diagram.breadcrumb ?? [];
    const existing = prior.findIndex(crumb => sameEditorPath(crumb.sourcePath, targetPath));
    const currentRef = view.schema?.entityRef;
    const targetRef = decision.schema.entityRef;
    const zoomingOut =
      existing >= 0 ||
      (typeof currentRef === 'string' &&
        typeof targetRef === 'string' &&
        currentRef.startsWith(`${targetRef}/`));
    const crumb = {
      name: system?.name ?? decision.schema.name,
      sourcePath: targetPath,
    };
    const breadcrumb = zoomingOut
      ? existing >= 0
        ? prior.slice(0, existing + 1)
        : [crumb]
      : [...prior, crumb];
    host.showInSession(decision.diagram, decision.schema, breadcrumb);
    host.clearSynced();
    host.setShownPath(decision.diagram.sourcePath);
    host.paint();
    return;
  }
  const decision = decideBack({
    breadcrumb: view.diagram.breadcrumb ?? [],
    files,
    ...(action.type === 'breadcrumb' ? { sourcePath: action.sourcePath } : {}),
  });
  if (decision.kind === 'stay') return;
  host.showInSession(decision.diagram, decision.schema, decision.breadcrumb);
  host.clearSynced();
  host.setShownPath(decision.diagram.sourcePath);
  host.paint();
}
