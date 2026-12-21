import { EMPTY_MAP_COPY } from './copyConstants';

export type MapColorTheme = 'light' | 'dark' | 'system';

type MapSurface = 'map' | 'tracelens' | 'display';

const BUSY_CURSOR = 'html.archlens-busy, html.archlens-busy * { cursor: wait !important; }';
const FLOW_DRAG =
  '.react-flow__node,.react-flow__node *,.react-flow__pane,.react-flow__edge{user-select:none;-webkit-user-drag:none;touch-action:none;}';
const BOOT_STYLE =
  '.archlens-boot{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font:13px/1.4 var(--vscode-font-family,system-ui,sans-serif);color:var(--vscode-descriptionForeground,#64748b);background:var(--vscode-editor-background,transparent);} .archlens-boot-spinner{width:28px;height:28px;border-radius:50%;border:3px solid var(--vscode-editorWidget-border,rgba(100,116,139,.3));border-top-color:var(--vscode-progressBar-background,#3b82f6);animation:archlens-spin .8s linear infinite;} @keyframes archlens-spin{to{transform:rotate(360deg);}} @media (prefers-reduced-motion:reduce){.archlens-boot-spinner{animation:none;}}';

export function renderEmptyMap(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; " />
<title>Architecture map</title>
<style>
  html, body { height: 100%; }
  body { font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; color: #f1f5f9; background: #020617; margin: 0; }
</style>
</head>
<body>
<main>
<p>${escapeHtml(EMPTY_MAP_COPY)}</p>
<p>
<a href="command:archlens.newDiagram">New diagram</a>
<a href="command:archlens.generateFromWorkspace">Generate from workspace</a>
</p>
</main>
</body>
</html>`;
}

export function renderCanvasShell(input: {
  yaml: string;
  hotspots: boolean;
  nonce: string;
  scriptSrc: string;
  styleSrc: string;
  cspSource: string;
  theme?: MapColorTheme;
  blueprints?: readonly { name: string; content: string }[];
  surface?: MapSurface;
  authoring?: boolean;
  authorName?: string;
}): string {
  const surface = mapSurface(input.surface);
  const copy = surfaceCopy(surface);
  const theme = input.theme === 'system' || input.theme === 'dark' ? input.theme : 'light';
  const documentTheme = surface === 'map' ? (theme === 'dark' ? 'blueprint' : 'light') : 'ide';
  const nonce = escapeHtml(input.nonce);
  const csp = input.cspSource ? ` ${input.cspSource}` : '';

  const authorAttr = input.authorName ? ` data-author-name="${escapeHtml(input.authorName)}"` : '';

  return `<!DOCTYPE html>
<html lang="en" data-theme="${documentTheme}" class="archlens-busy">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src${csp} data: blob:; style-src${csp} 'unsafe-inline' https://fonts.googleapis.com; font-src${csp} https://fonts.gstatic.com; script-src 'nonce-${nonce}'${csp};" />
<style id="archlens-busy-cursor">${BUSY_CURSOR}</style>
<link rel="stylesheet" href="${escapeHtml(input.styleSrc)}" />
<title>${copy.title}</title>
<style>${BOOT_STYLE}</style>
<style>html,body,#root{height:100%;margin:0;} ${FLOW_DRAG}</style>
</head>
<body data-hotspots="${input.hotspots ? 'on' : 'off'}" data-surface="${surface}" data-authoring="${input.authoring ? 'on' : 'off'}"${authorAttr}>
<div id="root"><div class="archlens-boot" role="status" aria-live="polite"><div class="archlens-boot-spinner" aria-hidden="true"></div><span>${copy.loading}</span></div></div>
${jsonScript('blueprint', nonce, input.yaml)}
${jsonScript('blueprints', nonce, input.blueprints ?? [])}
${surface === 'map' && theme === 'system' ? systemThemeScript(nonce) : ''}
<script nonce="${nonce}">
${POINTER_BRIDGE_SCRIPT}
</script>
<script nonce="${nonce}" src="${escapeHtml(input.scriptSrc)}"></script>
</body>
</html>`;
}

function mapSurface(surface: MapSurface | undefined): MapSurface {
  if (surface === 'tracelens' || surface === 'display') return surface;
  return 'map';
}

function surfaceCopy(surface: MapSurface): { title: string; loading: string } {
  switch (surface) {
    case 'map':
      return { title: 'Architecture map', loading: 'Loading architecture map…' };
    case 'tracelens':
      return { title: 'TraceLens', loading: 'Loading TraceLens…' };
    case 'display':
      return { title: 'Workspace display', loading: 'Loading Workspace display…' };
    default: {
      const unknown: never = surface;
      return unknown;
    }
  }
}

function systemThemeScript(nonce: string): string {
  return `<script nonce="${nonce}">
window.archlensThemeMode = 'system';
const scheme = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  if (window.archlensThemeMode !== 'system') return;
  document.documentElement.dataset.theme = scheme.matches ? 'blueprint' : 'light';
};
applyTheme();
scheme.addEventListener('change', applyTheme);
</script>`;
}

function jsonScript(id: string, nonce: string, value: unknown): string {
  const json = JSON.stringify(value).replaceAll('<', '\\u003c');
  return `<script nonce="${nonce}" type="application/json" id="${id}">${json}</script>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** React Flow drags on mouse events. The webview delivers pointer events, so this bridge translates them. */
const POINTER_BRIDGE_SCRIPT = `let lastClickAt = 0;
let lastClickElement = null;
let bridgingPointer = false;
const flowSurface = '.react-flow__node, .react-flow__pane, .react-flow__edge';
const flowChrome = '.react-flow__panel, .react-flow__controls, .react-flow__minimap';
function mouseInit(event) {
  return {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: event.clientX,
    clientY: event.clientY,
    screenX: event.screenX,
    screenY: event.screenY,
    button: event.button,
    buttons: event.buttons,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
  };
}
function swallowTrustedMouse(event) {
  if (!bridgingPointer || !event.isTrusted) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}
window.addEventListener('mousedown', swallowTrustedMouse, true);
window.addEventListener('mousemove', swallowTrustedMouse, true);
window.addEventListener('mouseup', swallowTrustedMouse, true);
document.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  const target = event.target;
  const element = target instanceof Element ? target : target.parentElement;
  if (!element) return;
  if (element.closest(flowChrome)) return;
  if (!element.closest(flowSurface)) return;
  event.preventDefault();
  bridgingPointer = true;
  if (typeof element.setPointerCapture === 'function') {
    try {
      element.setPointerCapture(event.pointerId);
    } catch (captureError) {
      void captureError;
    }
  }
  const originX = event.clientX;
  const originY = event.clientY;
  element.dispatchEvent(new MouseEvent('mousedown', mouseInit(event)));
  const move = (pointerEvent) => {
    pointerEvent.preventDefault();
    element.dispatchEvent(new MouseEvent('mousemove', mouseInit(pointerEvent)));
  };
  const finish = (pointerEvent) => {
    document.removeEventListener('pointermove', move, true);
    document.removeEventListener('pointerup', finish, true);
    document.removeEventListener('pointercancel', finish, true);
    bridgingPointer = false;
    pointerEvent.preventDefault();
    element.dispatchEvent(new MouseEvent('mouseup', mouseInit(pointerEvent)));
    if (pointerEvent.type === 'pointercancel') return;
    const dx = pointerEvent.clientX - originX;
    const dy = pointerEvent.clientY - originY;
    if (dx * dx + dy * dy > 16) return;
    const at = {
      bubbles: true,
      cancelable: true,
      clientX: pointerEvent.clientX,
      clientY: pointerEvent.clientY,
      view: window,
    };
    element.dispatchEvent(new MouseEvent('click', at));
    const now = Date.now();
    if (lastClickElement === element && now - lastClickAt < 400) {
      element.dispatchEvent(new MouseEvent('dblclick', at));
    }
    lastClickAt = now;
    lastClickElement = element;
  };
  document.addEventListener('pointermove', move, true);
  document.addEventListener('pointerup', finish, true);
  document.addEventListener('pointercancel', finish, true);
}, true);`;
