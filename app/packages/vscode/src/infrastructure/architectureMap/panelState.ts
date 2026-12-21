import { closeDiagramSession } from '../diagramSession';
import type { FileUri, VsCodeHostLike as VsCodeLike, WebviewPanel } from '../vscodeTypes';

export const panelPainters = new Map<number, () => void>();

export type MapPanel = Pick<
  WebviewPanel,
  'webview' | 'reveal' | 'dispose' | 'onDidDispose' | 'title' | 'iconPath'
>;

export type ActiveMapPanel = {
  panel: MapPanel;
  webview: MapPanel['webview'];
  shown: { session: number; path: string; synced?: string; pendingFocusEntityRef?: string };
  paint: (
    blueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => void;
  focus: (entityRef: string) => void;
};

export const activePanels = new WeakMap<object, ActiveMapPanel>();
export const emptyPanels = new WeakMap<object, MapPanel>();
export const openMapWebviews = new Set<MapPanel['webview']>();

export function isDisposedWebview(error: unknown): boolean {
  return error instanceof Error && error.message.includes('disposed');
}

export function releaseMapPanel(key: object, active: ActiveMapPanel): void {
  openMapWebviews.delete(active.webview);
  if (activePanels.get(key) === active) {
    activePanels.delete(key);
  }
  panelPainters.delete(active.shown.session);
  closeDiagramSession(active.shown.session);
}

export function panelKey<Uri extends FileUri>(api: VsCodeLike<Uri>): object {
  return api.extensionUri ?? api.window;
}
