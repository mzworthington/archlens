import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { parseSchemaFromYaml, serializeSchemaToYaml, type SystemSchema } from '@archlens/core';
import {
  blueprintRelativeKey,
  isInsideEditorPath,
  NO_LOWER_COPY,
  readableBlueprint,
  safeBlueprintsFolder,
  sameEditorPath,
  trimTrailingSlashes,
} from '../features/editorPreview/copyConstants';
import { decideBack, decideDrill, decideOpenMap } from '../features/editorPreview/navigation';
import { resolveForensicsSettings } from '../features/editorPreview/workspaceForensics';
import type { BlueprintFile, DiagramView } from '../features/editorPreview/ports';
import { renderCanvasShell, renderEmptyMap } from '../features/editorPreview/renderMap';
import {
  closeDiagramSession,
  openDiagramSession,
  readSessionView,
  replaceDiagramSession,
  setSessionSchema,
  showInSession,
} from './diagramSession';
import { listStoredBlueprintFiles } from './extensionStorage';
import { publishMapScope } from './mapScope';
import { publishTraceLens, setEditorThemeRelay, setWorkspaceDisplayRelay } from './traceLensView';
import type { FileUri, VsCodeHostLike as VsCodeLike, WebviewPanel } from './vscodeTypes';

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

export const panelPainters = new Map<number, () => void>();

type MapPanel = Pick<WebviewPanel, 'webview' | 'reveal' | 'onDidDispose'>;

type ActiveMapPanel = {
  panel: MapPanel;
  webview: MapPanel['webview'];
  shown: { session: number; path: string; synced?: string; pendingFocusEntityRef?: string };
  paint: (
    blueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => void;
  focus: (entityRef: string) => void;
};

const blueprintCatalogs = new Map<string, readonly BlueprintFile[]>();

export function forgetBlueprintCatalog(): void {
  blueprintCatalogs.clear();
}

export function onBlueprintDiskChange(refresh: () => void): void {
  forgetBlueprintCatalog();
  refresh();
}

/** Redraw the open map from the files that remain after generated diagrams are removed. */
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

const activePanels = new WeakMap<object, ActiveMapPanel>();
const openMapWebviews = new Set<MapPanel['webview']>();

function isDisposedWebview(error: unknown): boolean {
  return error instanceof Error && error.message.includes('disposed');
}

function releaseMapPanel(key: object, active: ActiveMapPanel): void {
  openMapWebviews.delete(active.webview);
  if (activePanels.get(key) === active) {
    activePanels.delete(key);
  }
  panelPainters.delete(active.shown.session);
  closeDiagramSession(active.shown.session);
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

function panelKey<Uri extends FileUri>(api: VsCodeLike<Uri>): object {
  return api.extensionUri ?? api.window;
}

export async function readFile<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  uri: Uri
): Promise<BlueprintFile> {
  const bytes = await api.workspace.fs.readFile(uri);
  return { path: uri.fsPath, content: new TextDecoder().decode(bytes) };
}

export function configuredBlueprintsFolder<Uri extends FileUri>(api: VsCodeLike<Uri>): string {
  const configured = api.workspace
    .getConfiguration('archlens')
    .get('blueprintsFolder', 'blueprints');
  return safeBlueprintsFolder(configured);
}

export function configuredForensicsSettings<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): { enabled: boolean; sinceDays: number } {
  const section = api.workspace.getConfiguration('archlens');
  return resolveForensicsSettings({
    enabled: section.get('forensics.enabled', false),
    sinceDays: section.get('forensics.sinceDays', 365),
  });
}

export async function listBlueprintFiles<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  folderPath: string
): Promise<readonly BlueprintFile[]> {
  const catalogKey = trimTrailingSlashes(folderPath.replaceAll('\\', '/'));
  const cached = blueprintCatalogs.get(catalogKey);
  if (cached) return cached;
  const blueprintsFolder = configuredBlueprintsFolder(api);
  const uris = await api.workspace.findFiles({
    base: folderPath,
    pattern: blueprintSearchPattern(folderPath, blueprintsFolder),
  });
  const insideUris = uris.filter(uri => isInsideEditorPath(uri.fsPath, folderPath));
  const workspaceFiles = await Promise.all(insideUris.map(uri => readFile(api, uri)));
  const storedFiles = api.storageUri?.fsPath
    ? listStoredBlueprintFiles(api.storageUri.fsPath, blueprintsFolder)
    : [];
  const seen = new Set<string>();
  const combined: BlueprintFile[] = [];
  for (const file of [...storedFiles, ...workspaceFiles]) {
    const key = blueprintRelativeKey(file.path, blueprintsFolder, api.storageUri?.fsPath);
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(file);
  }
  blueprintCatalogs.set(catalogKey, combined);
  return combined;
}

function blueprintSearchPattern(folderPath: string, blueprintsFolder: string): string {
  const segments = folderPath.split(/[/\\]/).filter(segment => segment.length > 0);
  const name = segments[segments.length - 1];
  if (name === blueprintsFolder) return '**/*.{yaml,yml}';
  return `${blueprintsFolder}/**/*.{yaml,yml}`;
}

function configuredMapTheme<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): 'light' | 'dark' | 'system' {
  const configured = api.workspace.getConfiguration('archlens').get<string>('theme', 'light');
  if (configured === 'system' || configured === 'dark') return configured;
  return 'light';
}

export function showEmptyMap<Uri extends FileUri>(api: VsCodeLike<Uri>): void {
  const panel = api.window.createWebviewPanel(
    'archlens.architectureMap',
    'Architecture map',
    api.ViewColumn.Beside,
    { enableScripts: false }
  );
  panel.webview.html = renderEmptyMap();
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

async function paintDiagram<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  diagram: DiagramView,
  options?: { focusEntityRef?: string; preserveFocus?: boolean }
): Promise<void> {
  const document = await api.workspace.openTextDocument(api.Uri.file(diagram.sourcePath));
  const schema = schemaFrom(document.getText());
  const workspaceRoot = workspaceRootFor(api, diagram.sourcePath);

  const listed = workspaceRoot ? await listBlueprintFiles(api, workspaceRoot).catch(() => []) : [];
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
        showInSession(existingPanel.shown.session, diagram, schema, []);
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
  let staleBeforeReady = false;
  let currentBlueprints = blueprints;
  let deliveredBlueprints: readonly { name: string; content: string }[] = [];
  const paint = (
    nextBlueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => {
    if (nextBlueprints) {
      currentBlueprints = [...nextBlueprints];
    }
    const blueprintsChanged = !sameBlueprints(currentBlueprints, deliveredBlueprints);
    if (shellPainted && !ready) {
      staleBeforeReady = true;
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
      if (staleBeforeReady) {
        staleBeforeReady = false;
        paint(currentBlueprints);
        return;
      }
      if (shown.pendingFocusEntityRef) {
        const entityRef = shown.pendingFocusEntityRef;
        shown.pendingFocusEntityRef = undefined;
        panel.webview.postMessage?.({ type: 'focusNode', entityRef });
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

async function onPanelMessage<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  panel: WebviewPanel<Uri>,
  shown: { session: number; path: string; synced?: string },
  message: unknown,
  paint: () => void
): Promise<void> {
  const action = panelAction(message);
  if (!action) return;
  if (action.type === 'sync') {
    await writeSyncedBlueprint(api, shown, action.yaml);
    return;
  }
  const view = readSessionView(shown.session);
  if (!view) {
    if (action.type === 'openSource') {
      panel.webview.postMessage?.({
        type: 'openSourceResult',
        requestId: action.requestId,
        opened: false,
      });
    }
    return;
  }
  const root = view.workspaceRoot;
  if (action.type === 'openSource') {
    const opened = await openWorkspaceSourceFile(api, root, action.filepath);
    panel.webview.postMessage?.({
      type: 'openSourceResult',
      requestId: action.requestId,
      opened,
    });
    return;
  }
  if (!root) {
    if (action.type === 'drill') {
      void api.window.showInformationMessage(NO_LOWER_COPY, {});
    }
    return;
  }
  const files = await listBlueprintFiles(api, root);
  if (action.type === 'drill') {
    const decision = decideDrill({
      files,
      focusedEntityRef: action.entityRef,
      currentPath: view.diagram.sourcePath,
    });
    if (decision.kind === 'none') {
      void api.window.showInformationMessage(decision.message, {});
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
    showInSession(shown.session, decision.diagram, decision.schema, breadcrumb);
    shown.synced = undefined;
    shown.path = decision.diagram.sourcePath;
    paint();
    return;
  }
  const decision = decideBack({
    breadcrumb: view.diagram.breadcrumb ?? [],
    files,
    ...(action.type === 'breadcrumb' ? { sourcePath: action.sourcePath } : {}),
  });
  if (decision.kind === 'stay') return;
  showInSession(shown.session, decision.diagram, decision.schema, decision.breadcrumb);
  shown.synced = undefined;
  shown.path = decision.diagram.sourcePath;
  paint();
}

function schemaFrom(content: string): SystemSchema | undefined {
  try {
    return parseSchemaFromYaml(readableBlueprint(content));
  } catch {
    return undefined;
  }
}

function panelAction(
  message: unknown
):
  | { type: 'drill'; entityRef: string }
  | { type: 'back' }
  | { type: 'breadcrumb'; sourcePath: string }
  | { type: 'sync'; yaml: string }
  | { type: 'openSource'; requestId: string; filepath: string }
  | undefined {
  if (!isRecord(message)) return undefined;
  if (message.type === 'drill' && typeof message.entityRef === 'string') {
    return { type: 'drill', entityRef: message.entityRef };
  }
  if (message.type === 'back') return { type: 'back' };
  if (message.type === 'breadcrumb' && typeof message.sourcePath === 'string') {
    return { type: 'breadcrumb', sourcePath: message.sourcePath };
  }
  if (message.type === 'sync' && typeof message.yaml === 'string') {
    return { type: 'sync', yaml: message.yaml };
  }
  if (
    message.type === 'openSource' &&
    typeof message.requestId === 'string' &&
    typeof message.filepath === 'string'
  ) {
    return { type: 'openSource', requestId: message.requestId, filepath: message.filepath };
  }
  return undefined;
}

async function openWorkspaceSourceFile<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  workspaceRoot: string | undefined,
  filepath: string
): Promise<boolean> {
  if (!workspaceRoot || !api.workspace.isTrusted) return false;
  const clean = filepath.trim();
  if (!clean) return false;
  const resolved = path.isAbsolute(clean)
    ? path.resolve(clean)
    : path.resolve(workspaceRoot, clean);
  if (!isInsideEditorPath(resolved, workspaceRoot)) return false;
  try {
    const uri = api.Uri.file(resolved);
    const stat = await api.workspace.fs.stat(uri);
    if ((stat.type & api.FileType.File) === 0) return false;
    const document = await api.workspace.openTextDocument(uri);
    await api.window.showTextDocument(document, api.ViewColumn.One);
    return true;
  } catch {
    return false;
  }
}

async function writeSyncedBlueprint<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  shown: { session: number; path: string; synced?: string },
  yaml: string
): Promise<void> {
  const apply = api.workspace.applyTextDocument;
  const save = api.workspace.saveTextDocument;
  if (!apply || !save || yaml.trim().length === 0) return;
  const schema = schemaFrom(yaml);
  if (!schema) return;
  const uri = api.Uri.file(shown.path);
  const document = await api.workspace.openTextDocument(uri);
  const current = document.getText();
  if (document.isDirty === true && current !== shown.synced) return;
  shown.synced = yaml;
  setSessionSchema(shown.session, schema);
  if (current === yaml) return;
  forgetBlueprintCatalog();
  await apply(uri, yaml);
  await save(uri);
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

function isRecord(message: unknown): message is Record<string, unknown> {
  return typeof message === 'object' && message !== null;
}

function mapNonce(): string {
  return randomBytes(16).toString('hex');
}

function workspaceRootFor<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  blueprintPath: string
): string | undefined {
  const file = trimTrailingSlashes(blueprintPath.replaceAll('\\', '/'));
  const folders = api.workspace.workspaceFolders ?? [];
  const matches = folders
    .map(folder => folder.uri.fsPath)
    .filter(folder => {
      const root = trimTrailingSlashes(folder.replaceAll('\\', '/'));
      return file === root || file.startsWith(`${root}/`);
    })
    .sort((left, right) => right.length - left.length);
  if (matches[0]) return matches[0];
  if (api.storageUri?.fsPath) {
    const storageRoot = trimTrailingSlashes(api.storageUri.fsPath.replaceAll('\\', '/'));
    if (file === storageRoot || file.startsWith(`${storageRoot}/`)) {
      return folders[0]?.uri.fsPath;
    }
  }
  return undefined;
}
