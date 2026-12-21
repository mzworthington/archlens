import { handleMapAction } from '../../features/editorPreview/mapSession/handler';
import type { MapSessionHost } from '../../features/editorPreview/mapSession/ports';
import { readSessionView, showInSession as showDiagramInSession } from '../diagramSession';
import type { FileUri, VsCodeHostLike as VsCodeLike, WebviewPanel } from '../vscodeTypes';
import { listBlueprintFiles } from './catalog';
import { applyMapChrome } from './chrome';
import { panelAction } from './messages';
import {
  openWorkspaceSourceFile,
  refreshAuthoringMap,
  writeReviewedBlueprints,
  writeSyncedBlueprint,
  writeWorkspaceBlueprint,
} from './writes';

export async function onPanelMessage<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  panel: WebviewPanel<Uri>,
  shown: { session: number; path: string; synced?: string },
  message: unknown,
  paint: (
    blueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => void
): Promise<void> {
  const action = panelAction(message);
  if (!action) return;
  await handleMapAction(mapSessionHost(api, panel, shown, paint), action);
}

function mapSessionHost<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  panel: WebviewPanel<Uri>,
  shown: { session: number; path: string; synced?: string },
  paint: (
    blueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => void
): MapSessionHost {
  return {
    readView: () => readSessionView(shown.session),
    listBlueprintFiles: root => listBlueprintFiles(api, root),
    showMessage: message => {
      void api.window.showInformationMessage(message, {});
    },
    showInSession: (diagram, schema, breadcrumb) => {
      showDiagramInSession(shown.session, diagram, schema, breadcrumb);
    },
    setShownPath: nextPath => {
      shown.path = nextPath;
    },
    clearSynced: () => {
      shown.synced = undefined;
    },
    paint: () => {
      paint();
    },
    writeSynced: (yaml, path) => writeSyncedBlueprint(api, shown, yaml, path),
    writeReviewed: files => writeReviewedBlueprints(api, files, shown.path),
    writeWorkspace: (filePath, yaml) => writeWorkspaceBlueprint(api, filePath, yaml, shown.path),
    refreshAuthoringMap: () => refreshAuthoringMap(api, shown, paint),
    openBlueprintEditor: async () => {
      const document = await api.workspace.openTextDocument(api.Uri.file(shown.path));
      await api.window.showTextDocument(document, api.ViewColumn.One);
    },
    openWorkspaceSource: (workspaceRoot, filepath) =>
      openWorkspaceSourceFile(api, workspaceRoot, filepath),
    postOpenSourceResult: (requestId, opened) => {
      panel.webview.postMessage?.({
        type: 'openSourceResult',
        requestId,
        opened,
      });
    },
    applyMapChrome: () => {
      applyMapChrome(panel, readSessionView(shown.session)?.schema);
    },
  };
}
