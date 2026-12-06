/**
 * Monotonic generation for workspace open attempts.
 * Folder and demo opens bump this so an in-flight open cannot overwrite a newer choice.
 *
 * Also tracks whether the user chose a folder workspace this session - deep-link
 * bootstrap must not force demo mode after that choice.
 */
const FOLDER_PREFERRED_KEY = 'archlens:folder-workspace-preferred';

let workspaceOpenGeneration = 0;
let folderWorkspacePreferred = false;
let demoBootstrapClaimed = false;

function persistFolderPreferred(value: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (value) {
      window.sessionStorage.setItem(FOLDER_PREFERRED_KEY, '1');
    } else {
      window.sessionStorage.removeItem(FOLDER_PREFERRED_KEY);
    }
  } catch {}
}

function readPersistedFolderPreferred(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(FOLDER_PREFERRED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Start a new open attempt; invalidates any in-flight open with a lower generation. */
export function beginWorkspaceOpen(): number {
  workspaceOpenGeneration += 1;
  return workspaceOpenGeneration;
}

/** True when this generation is still the latest open attempt. */
export function isWorkspaceOpenCurrent(generation: number): boolean {
  return generation === workspaceOpenGeneration;
}

/** User opened (or is opening) a local folder - never auto-bootstrap demo afterward. */
export function markFolderWorkspacePreferred(): void {
  folderWorkspacePreferred = true;
  demoBootstrapClaimed = true;
  persistFolderPreferred(true);
}

/**
 * Clear a folder preference that never produced an open workspace
 * (e.g. browser scan failed after the folder picker). Allows demo bootstrap again.
 */
export function clearFolderWorkspacePreferred(): void {
  folderWorkspacePreferred = false;
  persistFolderPreferred(false);
}

/** User explicitly opened the bundled demo. */
export function markDemoWorkspacePreferred(): void {
  folderWorkspacePreferred = false;
  persistFolderPreferred(false);
}

export function isFolderWorkspacePreferred(): boolean {
  return folderWorkspacePreferred || readPersistedFolderPreferred();
}

/**
 * Claim the one-shot deep-link demo bootstrap for this page session.
 * Survives React StrictMode remounts (unlike a component useRef).
 */
export function claimDemoBootstrap(): boolean {
  if (folderWorkspacePreferred || demoBootstrapClaimed) return false;
  demoBootstrapClaimed = true;
  return true;
}

export function releaseDemoBootstrapClaim(): void {
  if (!folderWorkspacePreferred) {
    demoBootstrapClaimed = false;
  }
}

/** Test helper - reset between cases. */
export function resetWorkspaceOpenSessionForTests(): void {
  workspaceOpenGeneration = 0;
  folderWorkspacePreferred = false;
  demoBootstrapClaimed = false;
  persistFolderPreferred(false);
}
