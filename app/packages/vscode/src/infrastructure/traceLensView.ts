import path from 'node:path';
import { renderCanvasShell, type MapColorTheme } from '../features/editorPreview/renderMap';
import {
  traceLensSectionTarget,
  type TraceLensBlueprint,
} from '../features/editorPreview/traceLensSection';

export const TRACE_LENS_VIEW_ID = 'archlens.traceLens';
export const WORKSPACE_DISPLAY_VIEW_ID = 'archlens.workspaceDisplay';

type SidebarSurface = 'tracelens' | 'display';

export interface TraceLensWebview {
  html: string;
  cspSource?: string;
  postMessage(message: unknown): void;
  asWebviewUri?(uri: { fsPath: string }): { toString(): string };
  onDidReceiveMessage?(listener: (message: unknown) => void | Promise<void>): void;
  onDidDispose?(listener: () => void): void;
}

interface TraceLensSnapshot {
  yaml: string;
  hotspots: boolean;
  blueprints: readonly TraceLensBlueprint[];
  entityRef?: string;
}

interface BoundSidebarView {
  webview: TraceLensWebview;
  extensionFsPath: string;
  theme: MapColorTheme;
  nonce: string;
  surface: SidebarSurface;
}

const boundViews = new Map<SidebarSurface, BoundSidebarView>();
let latest: TraceLensSnapshot | undefined;
let displayRelay: (message: unknown) => void = () => undefined;
let themeRelay: (message: unknown) => void = () => undefined;

export function setWorkspaceDisplayRelay(
  relay: (message: unknown) => void
): (message: unknown) => void {
  const previous = displayRelay;
  displayRelay = relay;
  return previous;
}

export function setEditorThemeRelay(relay: (message: unknown) => void): (message: unknown) => void {
  const previous = themeRelay;
  themeRelay = relay;
  return previous;
}

export function publishEditorTheme(theme: MapColorTheme): void {
  const message = { type: 'theme', theme };
  themeRelay(message);
  for (const view of [...boundViews.values()]) {
    view.theme = theme;
    postToBoundView(view, message);
  }
}

function isDisposedWebview(error: unknown): boolean {
  return error instanceof Error && error.message.includes('disposed');
}

function unbindView(view: BoundSidebarView): void {
  if (boundViews.get(view.surface) === view) {
    boundViews.delete(view.surface);
  }
}

function postToBoundView(view: BoundSidebarView, message: unknown): boolean {
  try {
    view.webview.postMessage(message);
    return true;
  } catch (error) {
    if (!isDisposedWebview(error)) throw error;
    unbindView(view);
    return false;
  }
}

function resourceUri(webview: TraceLensWebview, extensionFsPath: string, fileName: string): string {
  const fsPath = path.join(extensionFsPath, 'media', 'canvas-preview', fileName);
  if (!webview.asWebviewUri) return fileName;
  return webview.asWebviewUri({ fsPath }).toString();
}

function snapshotFor(snapshot: TraceLensSnapshot | undefined): TraceLensSnapshot | undefined {
  if (!snapshot) return undefined;
  const target = traceLensSectionTarget(snapshot);
  return { ...snapshot, yaml: target.yaml, entityRef: target.entityRef };
}

function paint(view: BoundSidebarView, snapshot: TraceLensSnapshot | undefined): void {
  const shown = snapshotFor(snapshot);
  try {
    view.webview.html = renderCanvasShell({
      yaml: shown?.yaml ?? '',
      hotspots: shown?.hotspots ?? false,
      theme: view.theme,
      nonce: view.nonce,
      scriptSrc: resourceUri(view.webview, view.extensionFsPath, 'canvas-preview.js'),
      styleSrc: resourceUri(view.webview, view.extensionFsPath, 'canvas-preview.css'),
      cspSource: view.webview.cspSource ?? '',
      blueprints: shown?.blueprints ?? [],
      surface: view.surface,
    });
  } catch (error) {
    if (!isDisposedWebview(error)) throw error;
    unbindView(view);
  }
}

function showMessage(snapshot: TraceLensSnapshot): {
  type: 'show';
  yaml: string;
  hotspots: boolean;
  blueprints: readonly TraceLensBlueprint[];
  focusEntityRef?: string;
} {
  return {
    type: 'show',
    yaml: snapshot.yaml,
    hotspots: snapshot.hotspots,
    blueprints: snapshot.blueprints,
    ...(snapshot.entityRef ? { focusEntityRef: snapshot.entityRef } : {}),
  };
}

function deliver(snapshot: TraceLensSnapshot): void {
  for (const view of [...boundViews.values()]) {
    const shown = snapshotFor(snapshot);
    if (shown) postToBoundView(view, showMessage(shown));
  }
}

function bindSidebarView(input: BoundSidebarView): void {
  boundViews.set(input.surface, input);
  input.webview.onDidDispose?.(() => {
    unbindView(input);
  });
  paint(input, latest);
  input.webview.onDidReceiveMessage?.(async message => {
    if (
      input.surface === 'display' &&
      message !== null &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === 'display'
    ) {
      displayRelay(message);
      const trace = boundViews.get('tracelens');
      if (trace) postToBoundView(trace, message);
      return;
    }
    if (
      message !== null &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === 'ready' &&
      latest
    ) {
      const shown = snapshotFor(latest);
      if (shown) postToBoundView(input, showMessage(shown));
    }
  });
  const shown = snapshotFor(latest);
  if (shown) postToBoundView(input, showMessage(shown));
}

let onTraceLensOpen: (() => void) | undefined;

export function setTraceLensOpenListener(listener: (() => void) | undefined): void {
  onTraceLensOpen = listener;
}

export function bindTraceLensView(input: {
  webview: TraceLensWebview;
  extensionFsPath: string;
  theme: MapColorTheme;
  nonce: string;
}): void {
  bindSidebarView({ ...input, surface: 'tracelens' });
  onTraceLensOpen?.();
}

export function bindWorkspaceDisplayView(input: {
  webview: TraceLensWebview;
  extensionFsPath: string;
  theme: MapColorTheme;
  nonce: string;
}): void {
  bindSidebarView({ ...input, surface: 'display' });
}

export function publishTraceLens(input: {
  yaml: string;
  hotspots: boolean;
  blueprints: readonly TraceLensBlueprint[];
  entityRef?: string;
}): void {
  latest = {
    yaml: input.yaml,
    hotspots: input.hotspots,
    blueprints: input.blueprints,
    entityRef: input.entityRef,
  };
  deliver(latest);
}
