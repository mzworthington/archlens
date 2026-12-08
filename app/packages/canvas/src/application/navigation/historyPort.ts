/**
 * Outbound port for synchronizing modal breadcrumb frames with host history
 * (e.g. browser `window.history` + `popstate`).
 */
export interface HistoryPort {
  getState: () => unknown;
  getCurrentUrl: () => string;
  pushState: (state: Record<string, unknown>, url: string) => void;
  replaceState: (state: Record<string, unknown>, url: string) => void;
  back: () => void;
  subscribePopState: (listener: (state: unknown) => void) => () => void;
}
