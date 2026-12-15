import { EMPTY_MAP_COPY } from './domain';

export function renderEmptyMap(): string {
  return page(`<p>${escapeHtml(EMPTY_MAP_COPY)}</p>`);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export type MapColorTheme = 'light' | 'dark' | 'system';

export function renderCanvasShell(input: {
  yaml: string;
  hotspots: boolean;
  nonce: string;
  scriptSrc: string;
  styleSrc: string;
  cspSource: string;
  theme?: MapColorTheme;
  blueprints?: readonly { name: string; content: string }[];
  surface?: 'map' | 'tracelens' | 'display';
}): string {
  const csp = input.cspSource ? ` ${input.cspSource}` : '';
  const hotspots = input.hotspots ? 'on' : 'off';
  const surface =
    input.surface === 'tracelens' || input.surface === 'display' ? input.surface : 'map';
  const loading =
    surface === 'tracelens'
      ? 'Loading TraceLens…'
      : surface === 'display'
        ? 'Loading Workspace display…'
        : 'Loading architecture map…';
  const title =
    surface === 'tracelens'
      ? 'TraceLens'
      : surface === 'display'
        ? 'Workspace display'
        : 'Architecture map';
  const yaml = JSON.stringify(input.yaml).replaceAll('<', '\\u003c');
  const blueprints = JSON.stringify(input.blueprints ?? []).replaceAll('<', '\\u003c');
  const theme = input.theme === 'system' || input.theme === 'dark' ? input.theme : 'light';
  const colorTheme = theme === 'dark' ? 'blueprint' : 'light';
  const systemTheme =
    theme === 'system'
      ? `<script nonce="${escapeHtml(input.nonce)}">
window.archlensThemeMode = 'system';
const scheme = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  if (window.archlensThemeMode !== 'system') return;
  document.documentElement.dataset.theme = scheme.matches ? 'blueprint' : 'light';
};
applyTheme();
scheme.addEventListener('change', applyTheme);
</script>`
      : '';
  const keepNodeDrag = `<script nonce="${escapeHtml(input.nonce)}">
let lastClickAt = 0;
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
    try { element.setPointerCapture(event.pointerId); } catch (captureError) { void captureError; }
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
    const at = { bubbles: true, cancelable: true, clientX: pointerEvent.clientX, clientY: pointerEvent.clientY, view: window };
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
}, true);
</script>`;
  return `<!DOCTYPE html>
<html lang="en" data-theme="${colorTheme}" class="archlens-busy">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src${csp} data: blob:; style-src${csp} 'unsafe-inline' https://fonts.googleapis.com; font-src${csp} https://fonts.gstatic.com; script-src 'nonce-${escapeHtml(input.nonce)}'${csp};" />
<style id="archlens-busy-cursor">html.archlens-busy, html.archlens-busy * { cursor: wait !important; }</style>
<link rel="stylesheet" href="${escapeHtml(input.styleSrc)}" />
<title>${title}</title>
<style>.archlens-boot{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font:13px/1.4 var(--vscode-font-family,system-ui,sans-serif);color:var(--vscode-descriptionForeground,#64748b);background:var(--vscode-editor-background,transparent);} .archlens-boot-spinner{width:28px;height:28px;border-radius:50%;border:3px solid var(--vscode-editorWidget-border,rgba(100,116,139,.3));border-top-color:var(--vscode-progressBar-background,#3b82f6);animation:archlens-spin .8s linear infinite;} @keyframes archlens-spin{to{transform:rotate(360deg);}} @media (prefers-reduced-motion:reduce){.archlens-boot-spinner{animation:none;}}</style>
<style>html,body,#root{height:100%;margin:0;} .react-flow__node,.react-flow__node *,.react-flow__pane,.react-flow__edge{user-select:none;-webkit-user-drag:none;touch-action:none;}</style>
</head>
<body data-hotspots="${hotspots}" data-surface="${surface}">
<div id="root"><div class="archlens-boot" role="status" aria-live="polite"><div class="archlens-boot-spinner" aria-hidden="true"></div><span>${loading}</span></div></div>
<script nonce="${escapeHtml(input.nonce)}" type="application/json" id="blueprint">${yaml}</script>
<script nonce="${escapeHtml(input.nonce)}" type="application/json" id="blueprints">${blueprints}</script>
${systemTheme}
${keepNodeDrag}
<script nonce="${escapeHtml(input.nonce)}" src="${escapeHtml(input.scriptSrc)}"></script>
</body>
</html>`;
}

function page(body: string, scriptSrc = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; ${scriptSrc}" />
<title>Architecture map</title>
<style>
  html, body { height: 100%; }
  body { font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; color: #f1f5f9; background: #020617; margin: 0; }
  nav { position: sticky; top: 0; z-index: 2; padding: 8px 12px; background: #020617; }
  button { color: #93c5fd; background: none; border: 0; padding: 0; cursor: pointer; }
  .canvas { position: relative; min-height: 100%; background-color: #020617; background-image: radial-gradient(#334155 1px, transparent 1px); background-size: 24px 24px; }
  .edges { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
  line { stroke: #64748b; stroke-width: 1.5; }
  .node { position: absolute; width:256px; box-sizing: border-box; border-radius: 12px; border: 1px solid #1e293b; background: #020617; padding: 16px; cursor: grab; }
  .node:active { cursor: grabbing; }
  .node:focus { outline: 1px solid #38bdf8; }
  .kind { margin: 0 0 8px; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; }
  h2 { margin: 0; font-size: 16px; font-weight: 600; color: #f1f5f9; }
  dl { margin: 4px 0 0; }
  dd { margin: 0; font-family: ui-monospace, monospace; font-size: 12px; color: #e2e8f0; }
  dt { font-weight: 600; margin-top: 8px; }
  [data-external="true"] { border-style:dashed; }
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>`;
}
