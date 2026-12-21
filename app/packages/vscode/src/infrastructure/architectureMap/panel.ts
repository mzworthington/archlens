import { sameEditorPath } from '../../features/editorPreview/copyConstants';
import { decideOpenMap } from '../../features/editorPreview/navigation';
import type { DiagramView } from '../../features/editorPreview/ports';
import { renderEmptyMap } from '../../features/editorPreview/renderMap';
import { setEditorThemeRelay, setWorkspaceDisplayRelay } from '../traceLensView';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';
import { forgetBlueprintCatalog, listBlueprintFiles } from './catalog';
import { paintDiagram } from './paint';
import {
  activePanels,
  emptyPanels,
  isDisposedWebview,
  openMapWebviews,
  panelKey,
  releaseMapPanel,
  type MapPanel,
} from './panelState';
import { configuredBlueprintsFolder } from './settings';
import { workspaceRootFor } from './workspaceRoot';

export { panelPainters } from './panelState';

/** Redraw the open map from the files that remain after diagrams are removed. */
export async function reloadOpenArchitectureMap<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): Promise<void> {
  forgetBlueprintCatalog();
  const active = activePanels.get(panelKey(api));
  if (!active) return;
  const root =
    workspaceRootFor(api, active.shown.path) ?? api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!root) return;
  const files = await listBlueprintFiles(api, root).catch(() => []);
  const current = files.find(file => sameEditorPath(file.path, active.shown.path));
  const decision = decideOpenMap({
    files,
    ...(current ? { selectedPath: current.path } : {}),
    blueprintsFolder: configuredBlueprintsFolder(api),
  });
  if (decision.kind === 'diagram') {
    await showDiagram(api, decision.diagram);
    return;
  }
  if (decision.kind === 'empty') {
    active.panel.webview.html = renderEmptyMap();
  }
}

function postToWebview(webview: MapPanel['webview'], message: unknown): boolean {
  try {
    webview.postMessage?.(message);
    return true;
  } catch (error) {
    if (isDisposedWebview(error)) return false;
    throw error;
  }
}

function postToOpenMaps(message: unknown): void {
  for (const webview of [...openMapWebviews]) {
    if (!postToWebview(webview, message)) openMapWebviews.delete(webview);
  }
}

setWorkspaceDisplayRelay(postToOpenMaps);
setEditorThemeRelay(postToOpenMaps);

export function postMapBusy<Uri extends FileUri>(api: VsCodeLike<Uri>, busy: boolean): void {
  const key = panelKey(api);
  const active = activePanels.get(key);
  if (!active) return;
  if (!postToWebview(active.webview, { type: 'busy', busy })) {
    releaseMapPanel(key, active);
  }
}

export function showEmptyMap<Uri extends FileUri>(api: VsCodeLike<Uri>): void {
  const key = panelKey(api);
  const diagram = activePanels.get(key);
  if (diagram) {
    try {
      diagram.panel.reveal?.(undefined, false);
      return;
    } catch (error) {
      if (!isDisposedWebview(error)) throw error;
      releaseMapPanel(key, diagram);
    }
  }
  const openEmpty = emptyPanels.get(key);
  if (openEmpty) {
    try {
      openEmpty.reveal?.(undefined, false);
      return;
    } catch (error) {
      if (!isDisposedWebview(error)) throw error;
      emptyPanels.delete(key);
    }
  }
  const panel = api.window.createWebviewPanel(
    'archlens.architectureMap',
    'Architecture map',
    api.ViewColumn.Beside,
    { enableScripts: false, enableCommandUris: true }
  );
  panel.webview.html = renderEmptyMap();
  emptyPanels.set(key, panel);
  panel.onDidDispose(() => {
    if (emptyPanels.get(key) === panel) emptyPanels.delete(key);
  });
}

export async function showDiagram<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  diagram: DiagramView,
  options?: { focusEntityRef?: string; preserveFocus?: boolean }
): Promise<void> {
  const openPanel = activePanels.get(panelKey(api));
  if (
    openPanel &&
    options?.focusEntityRef &&
    sameEditorPath(openPanel.shown.path, diagram.sourcePath)
  ) {
    try {
      openPanel.focus(options.focusEntityRef);
      return;
    } catch (error) {
      if (!isDisposedWebview(error)) throw error;
      releaseMapPanel(panelKey(api), openPanel);
    }
  }
  postMapBusy(api, true);
  try {
    await paintDiagram(api, diagram, options);
  } catch (error) {
    postMapBusy(api, false);
    throw error;
  }
}
