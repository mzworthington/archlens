import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { serializeSchemaToYaml } from '@archlens/core';
import { readableBlueprint, sameEditorPath } from '../../features/editorPreview/copyConstants';
import { decideOpenMap } from '../../features/editorPreview/navigation';
import type { DiagramView } from '../../features/editorPreview/ports';
import { renderCanvasShell } from '../../features/editorPreview/renderMap';
import {
  openDiagramSession,
  readSessionView,
  replaceDiagramSession,
  showInSession as showDiagramInSession,
} from '../diagramSession';
import { publishMapScope } from '../mapScope';
import { publishTraceLens } from '../traceLensView';
import type { FileUri, VsCodeHostLike as VsCodeLike, WebviewPanel } from '../vscodeTypes';
import { forgetBlueprintCatalog, listBlueprintFiles } from './catalog';
import { applyMapChrome } from './chrome';
import { readGitUserName } from './gitAuthor';
import { isRecord } from './messages';
import {
  activePanels,
  emptyPanels,
  isDisposedWebview,
  openMapWebviews,
  panelKey,
  panelPainters,
  releaseMapPanel,
} from './panelState';
import { onPanelMessage } from './sessionHost';
import { configuredMapTheme } from './settings';
import { workspaceRootFor } from './workspaceRoot';
import { schemaFrom } from './writes';

type OpenTraceLens = {
  yaml: string;
  hotspots: boolean;
  blueprints: readonly { name: string; content: string }[];
  entityRef?: string;
};

let openTraceLens: OpenTraceLens | undefined;

function rememberTraceLens(
  yaml: string,
  hotspots: boolean,
  blueprints: readonly { name: string; content: string }[],
  entityRef?: string
): void {
  const sameDiagram = openTraceLens?.yaml === yaml;
  openTraceLens = {
    yaml,
    hotspots,
    blueprints,
    entityRef: entityRef ?? (sameDiagram ? openTraceLens?.entityRef : undefined),
  };
  publishTraceLens(openTraceLens);
}

function publishCanvasScope(path: string, entityRef?: string): void {
  publishMapScope(entityRef ? { path, entityRef } : { path });
}

function canvasSources<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  panel: WebviewPanel<Uri>
): { scriptSrc: string; styleSrc: string; cspSource: string } {
  const extensionUri = api.extensionUri;
  if (!extensionUri || !panel.webview.asWebviewUri) {
    return {
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
    };
  }
  const directory = path.join(extensionUri.fsPath, 'media', 'canvas-preview');
  return {
    scriptSrc: panel.webview
      .asWebviewUri(api.Uri.file(path.join(directory, 'canvas-preview.js')))
      .toString(),
    styleSrc: panel.webview
      .asWebviewUri(api.Uri.file(path.join(directory, 'canvas-preview.css')))
      .toString(),
    cspSource: panel.webview.cspSource ?? '',
  };
}

export async function paintDiagram<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  diagram: DiagramView,
  options?: { focusEntityRef?: string; preserveFocus?: boolean }
): Promise<void> {
  const document = await api.workspace.openTextDocument(api.Uri.file(diagram.sourcePath));
  const schema = schemaFrom(document.getText());
  const workspaceRoot = workspaceRootFor(api, diagram.sourcePath);

  const listed = workspaceRoot ? await listBlueprintFiles(api, workspaceRoot).catch(() => []) : [];
  const authorName = await readGitUserName(workspaceRoot);
  const blueprints = listed.map(file => ({
    name: file.path,
    content: readableBlueprint(file.content),
  }));

  const key = panelKey(api);
  const existingPanel = activePanels.get(key);
  if (existingPanel) {
    try {
      existingPanel.shown.path = diagram.sourcePath;
      existingPanel.shown.synced = undefined;
      existingPanel.shown.pendingFocusEntityRef = options?.focusEntityRef;
      if (schema) {
        showDiagramInSession(existingPanel.shown.session, diagram, schema, []);
      }
      existingPanel.paint(blueprints, options?.focusEntityRef);
      if (!options?.preserveFocus) {
        existingPanel.panel.reveal?.(undefined, false);
      }
      return;
    } catch (error) {
      if (!isDisposedWebview(error)) throw error;
      releaseMapPanel(key, existingPanel);
    }
  }

  const empty = emptyPanels.get(key);
  if (empty) {
    emptyPanels.delete(key);
    empty.dispose?.();
  }

  const mediaRoot = api.extensionUri
    ? api.Uri.file(path.join(api.extensionUri.fsPath, 'media'))
    : undefined;
  const panel = api.window.createWebviewPanel(
    'archlens.architectureMap',
    'Architecture map',
    api.ViewColumn.Beside,
    {
      enableScripts: true,
      ...(mediaRoot ? { localResourceRoots: [mediaRoot] } : {}),
    }
  );
  const shown: {
    session: number;
    path: string;
    synced?: string;
    pendingFocusEntityRef?: string;
  } = {
    session: 0,
    path: diagram.sourcePath,
    ...(options?.focusEntityRef ? { pendingFocusEntityRef: options.focusEntityRef } : {}),
  };
  shown.session = openDiagramSession(diagram, workspaceRoot, schema);
  let ready = false;
  let shellPainted = false;
  let currentBlueprints = blueprints;
  let deliveredBlueprints: readonly { name: string; content: string }[] = [];
  const paint = (
    nextBlueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => {
    applyMapChrome(panel, readSessionView(shown.session)?.schema);
    if (nextBlueprints) {
      currentBlueprints = [...nextBlueprints];
    }
    const blueprintsChanged = !sameBlueprints(currentBlueprints, deliveredBlueprints);
    if (shellPainted && !ready) {
      return;
    }
    const view = readSessionView(shown.session);
    if (!view) return;
    const resolvedFocus = focusEntityRef ?? shown.pendingFocusEntityRef;
    const update = {
      type: 'show' as const,
      yaml: view.schema ? serializeSchemaToYaml(view.schema) : '',
      hotspots: view.hotspotsOn,
      ...(blueprintsChanged ? { blueprints: currentBlueprints } : {}),
      ...(ready && resolvedFocus ? { focusEntityRef: resolvedFocus } : {}),
    };
    deliveredBlueprints = currentBlueprints;
    rememberTraceLens(update.yaml, update.hotspots, currentBlueprints, resolvedFocus || undefined);
    publishCanvasScope(shown.path, openTraceLens?.entityRef);
    if (ready) {
      shown.pendingFocusEntityRef = undefined;
      panel.webview.postMessage?.(update);
      return;
    }
    const sources = canvasSources(api, panel);
    shellPainted = true;
    panel.webview.html = renderCanvasShell({
      yaml: update.yaml,
      hotspots: update.hotspots,
      theme: configuredMapTheme(api),
      nonce: mapNonce(),
      scriptSrc: sources.scriptSrc,
      styleSrc: sources.styleSrc,
      cspSource: sources.cspSource,
      blueprints: currentBlueprints,
      authoring: true,
      ...(authorName ? { authorName } : {}),
    });
  };
  const focus = (entityRef: string) => {
    const view = readSessionView(shown.session);
    if (view) {
      rememberTraceLens(
        view.schema ? serializeSchemaToYaml(view.schema) : '',
        view.hotspotsOn,
        currentBlueprints,
        entityRef
      );
    }
    publishCanvasScope(shown.path, entityRef);
    if (ready) {
      shown.pendingFocusEntityRef = undefined;
      panel.webview.postMessage?.({ type: 'focusNode', entityRef });
      return;
    }
    shown.pendingFocusEntityRef = entityRef;
  };
  panelPainters.set(shown.session, paint);
  openMapWebviews.add(panel.webview);
  activePanels.set(key, {
    panel,
    webview: panel.webview,
    shown,
    paint,
    focus,
  });
  paint();
  const messages = panel.webview.onDidReceiveMessage(message => {
    if (isRecord(message) && message.type === 'selection' && openTraceLens) {
      const entityRef =
        typeof message.entityRef === 'string' && message.entityRef.length > 0
          ? message.entityRef
          : undefined;
      openTraceLens = { ...openTraceLens, entityRef };
      publishTraceLens(openTraceLens);
      publishCanvasScope(shown.path, entityRef);
      return;
    }
    if (isRecord(message) && message.type === 'ready') {
      ready = true;
      const pendingFocus = shown.pendingFocusEntityRef;
      paint(currentBlueprints);
      if (pendingFocus) {
        shown.pendingFocusEntityRef = undefined;
        panel.webview.postMessage?.({ type: 'focusNode', entityRef: pendingFocus });
      }
      return;
    }
    return onPanelMessage(api, panel, shown, message, paint);
  });
  const listener = api.workspace.onDidSaveTextDocument(saved => {
    forgetBlueprintCatalog();
    if (!sameEditorPath(saved.uri.fsPath, shown.path)) return;
    if (saved.getText() === shown.synced) return;
    const decision = decideOpenMap({
      files: [{ path: shown.path, content: saved.getText() }],
      selectedPath: shown.path,
    });
    if (decision.kind !== 'diagram') return;
    shown.session = replaceDiagramSession(
      shown.session,
      decision.diagram,
      workspaceRootFor(api, decision.diagram.sourcePath),
      schemaFrom(saved.getText())
    );
    panelPainters.set(shown.session, paint);
    paint();
  });
  const active = activePanels.get(key);
  panel.onDidDispose(() => {
    if (active) releaseMapPanel(key, active);
    messages.dispose();
    listener.dispose();
  });
}

function sameBlueprints(
  left: readonly { name: string; content: string }[],
  right: readonly { name: string; content: string }[]
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (file, index) => file.name === right[index]?.name && file.content === right[index]?.content
    )
  );
}

function mapNonce(): string {
  return randomBytes(16).toString('hex');
}
