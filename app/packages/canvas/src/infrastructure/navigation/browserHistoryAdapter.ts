import type { HistoryPort } from '../../application/navigation/historyPort';

/** Browser `window.history` adapter for `HistoryPort`. */
export const browserHistoryAdapter: HistoryPort = {
  getState: () => (typeof window !== 'undefined' ? window.history.state : undefined),
  getCurrentUrl: () =>
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}${window.location.hash}`
      : '/',
  pushState: (state, url) => {
    if (typeof window === 'undefined') return;
    try {
      window.history.pushState(state, '', url);
    } catch {
      // Restricted history environments (e.g. sandboxed iframes) keep the in-memory stack.
    }
  },
  replaceState: (state, url) => {
    if (typeof window === 'undefined') return;
    try {
      window.history.replaceState(state, '', url);
    } catch {
      // Restricted history environments keep the in-memory stack.
    }
  },
  back: () => {
    if (typeof window === 'undefined') return;
    try {
      window.history.back();
    } catch {
      // Ignore history.back failures in restricted environments.
    }
  },
  subscribePopState: listener => {
    if (typeof window === 'undefined') return () => undefined;
    const onPopState = (event: PopStateEvent) => {
      listener(event.state ?? window.history.state);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  },
};
