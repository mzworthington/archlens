import type { HistoryPort } from './historyPort';

export const MODAL_HISTORY_STATE_KEY = '__archlensModalId';

export interface ModalBreadcrumbItem {
  id: string;
  label: string;
}

interface InternalModalEntry extends ModalBreadcrumbItem {
  onClose: () => void;
}

let nextModalId = 0;
let stack: InternalModalEntry[] = [];
const closedByPopState = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: readonly ModalBreadcrumbItem[] = [];
let historyPort: HistoryPort | null = null;
let unsubscribePopState: (() => void) | null = null;
let pendingBackId: string | null = null;
let pendingProgrammaticBacks = 0;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readHistoryModalId(state: unknown): string | undefined {
  if (!isPlainObject(state)) return undefined;
  const value = state[MODAL_HISTORY_STATE_KEY];
  return typeof value === 'string' ? value : undefined;
}

function emitChange(): void {
  snapshot = stack.map(({ id, label }) => ({ id, label }));
  for (const listener of listeners) {
    listener();
  }
}

function handlePopState(state: unknown): void {
  if (pendingProgrammaticBacks > 0) {
    pendingProgrammaticBacks--;
    return;
  }

  const top = stack[stack.length - 1];
  if (!top) return;

  const currentHistoryModalId = readHistoryModalId(state ?? historyPort?.getState());

  // If the current history entry still belongs to the top modal (e.g. a nested
  // modal above it was just popped programmatically), keep this modal open.
  if (currentHistoryModalId === top.id) return;

  stack = stack.slice(0, -1);
  closedByPopState.add(top.id);
  emitChange();
  top.onClose();
}

/** Configure the outbound history port (called by the UI/composition root). */
export function configureModalHistoryPort(port: HistoryPort): void {
  if (historyPort === port) return;
  unsubscribePopState?.();
  historyPort = port;
  unsubscribePopState = port.subscribePopState(handlePopState);
}

export function getModalHistoryPort(): HistoryPort | null {
  return historyPort;
}

/**
 * Push an open modal onto the navigation breadcrumb stack and mirror it in
 * host history so the Back button closes the modal instead of leaving the page.
 * Returns a cleanup callback to invoke when the modal closes or unmounts.
 */
export function pushModalBreadcrumb(entry: { label: string; onClose: () => void }): () => void {
  const id = `archlens-modal-${++nextModalId}`;
  stack = [...stack, { id, label: entry.label, onClose: entry.onClose }];
  emitChange();

  if (historyPort) {
    const rawState = historyPort.getState();
    const baseState = isPlainObject(rawState) ? rawState : {};
    const nextState = { ...baseState, [MODAL_HISTORY_STATE_KEY]: id };
    const url = historyPort.getCurrentUrl();

    // If a cleanup from the same synchronous commit (e.g. React StrictMode)
    // scheduled a history.back(), reuse its history entry instead of racing.
    if (pendingBackId !== null && readHistoryModalId(rawState) === pendingBackId) {
      pendingBackId = null;
      historyPort.replaceState(nextState, url);
    } else {
      pendingBackId = null;
      historyPort.pushState(nextState, url);
    }
  }

  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;

    if (closedByPopState.has(id)) {
      closedByPopState.delete(id);
      return;
    }

    const hadEntry = stack.some(item => item.id === id);
    if (hadEntry) {
      stack = stack.filter(item => item.id !== id);
      emitChange();
    }

    if (historyPort && readHistoryModalId(historyPort.getState()) === id) {
      const targetPort = historyPort;
      pendingBackId = id;
      queueMicrotask(() => {
        if (pendingBackId !== id) return;
        pendingBackId = null;
        if (readHistoryModalId(targetPort.getState()) === id) {
          pendingProgrammaticBacks++;
          targetPort.back();
        }
      });
    }
  };
}

/** Close the topmost open modal (if any) using the same path as Back navigation. */
export function closeTopModalBreadcrumb(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  stack = stack.slice(0, -1);
  emitChange();
  top.onClose();
  return true;
}

/** Close all open modals from top to bottom. */
export function closeAllModalBreadcrumbs(): void {
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    stack = stack.slice(0, -1);
    emitChange();
    top.onClose();
  }
}

export function getModalBreadcrumbs(): readonly ModalBreadcrumbItem[] {
  return snapshot;
}

export function subscribeModalBreadcrumbs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetModalBreadcrumbsForTest(): void {
  stack = [];
  closedByPopState.clear();
  nextModalId = 0;
  pendingBackId = null;
  pendingProgrammaticBacks = 0;
  emitChange();
}
