import { describe, expect, it } from 'vitest';
import { EMPTY_MAP_COPY } from './domain';
import { renderCanvasShell, renderEmptyMap } from './renderMap';

describe('architecture map panel', () => {
  it('hosts the workspace canvas and gives it the blueprint', () => {
    const html = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: true,
      nonce: 'nonce-1',
      scriptSrc: 'https://webview/canvas-preview.js',
      styleSrc: 'https://webview/canvas-preview.css',
      cspSource: 'https://webview',
    });

    expect(html).toContain('https://webview/canvas-preview.js');
    expect(html).toContain('https://webview/canvas-preview.css');
    expect(html).toContain('id="blueprint"');
    expect(html).toContain('name: Checkout API');
    expect(html).toContain('data-hotspots="on"');
    expect(html).toContain(`script-src 'nonce-nonce-1'`);
    expect(html).not.toContain('<article');
    expect(html).toContain('data-surface="map"');
  });

  it('hosts the TraceLens section instead of the architecture map', () => {
    const html = renderCanvasShell({
      yaml: 'name: Analyzer\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'https://webview/canvas-preview.js',
      styleSrc: 'https://webview/canvas-preview.css',
      cspSource: 'https://webview',
      surface: 'tracelens',
    });

    expect(html).toContain('data-surface="tracelens"');
    expect(html).toContain('Loading TraceLens…');
    expect(html).not.toContain('Loading architecture map…');
  });

  it('hosts the workspace display panel instead of the architecture map', () => {
    const html = renderCanvasShell({
      yaml: 'name: Analyzer\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'https://webview/canvas-preview.js',
      styleSrc: 'https://webview/canvas-preview.css',
      cspSource: 'https://webview',
      surface: 'display',
    });

    expect(html).toContain('data-surface="display"');
    expect(html).toContain('Loading Workspace display…');
    expect(html).not.toContain('Loading architecture map…');
  });

  it('shows a wait cursor while the canvas script boots', () => {
    const html = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'https://webview/canvas-preview.js',
      styleSrc: 'https://webview/canvas-preview.css',
      cspSource: 'https://webview',
    });

    expect(html).toMatch(/<html[^>]*class="archlens-busy"/);
    expect(html).toContain('html.archlens-busy, html.archlens-busy * { cursor: wait !important; }');
  });

  it('shows a loading status inside the canvas root until the canvas renders', () => {
    const html = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'https://webview/canvas-preview.js',
      styleSrc: 'https://webview/canvas-preview.css',
      cspSource: 'https://webview',
    });

    const root = /<div id="root">([\s\S]*?)<\/div>\s*<script/.exec(html)?.[1] ?? '';
    expect(root).toMatch(/role="status"/);
    expect(root).toMatch(/aria-live="polite"/);
  });

  it('opens in light mode and can follow the system appearance', () => {
    const light = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'light',
    });
    const system = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'system',
    });

    expect(light).toContain('data-theme="light"');
    expect(light).not.toContain('background:#020617');
    expect(light).not.toContain('prefers-color-scheme');
    expect(system).toContain('prefers-color-scheme: dark');
    expect(system).toContain("scheme.matches ? 'blueprint' : 'light'");
  });

  it('paints sidebar panels with the IDE colour theme', () => {
    const display = renderCanvasShell({
      yaml: 'name: Analyzer\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'light',
      surface: 'display',
    });
    const trace = renderCanvasShell({
      yaml: 'name: Analyzer\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'dark',
      surface: 'tracelens',
    });
    const map = renderCanvasShell({
      yaml: 'name: Analyzer\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'light',
    });

    expect(display).toContain('data-theme="ide"');
    expect(display).not.toContain('prefers-color-scheme');
    expect(trace).toContain('data-theme="ide"');
    expect(trace).not.toContain('data-theme="blueprint"');
    expect(map).toContain('data-theme="light"');
    expect(map).not.toContain('data-theme="ide"');
  });

  it('opens in the blueprint theme when dark is selected', () => {
    const html = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'dark',
    });

    expect(html).toContain('data-theme="blueprint"');
    expect(html).not.toContain('prefers-color-scheme');
  });

  it('lets a canvas node move instead of starting a browser drag', () => {
    const html = renderCanvasShell({
      yaml: 'name: Checkout API\n',
      hotspots: false,
      nonce: 'nonce-1',
      scriptSrc: 'canvas-preview.js',
      styleSrc: 'canvas-preview.css',
      cspSource: '',
      theme: 'light',
    });

    expect(html).toContain("addEventListener('pointerdown'");
    expect(html).toContain("'.react-flow__node, .react-flow__pane, .react-flow__edge'");
    expect(html).toContain("'.react-flow__panel, .react-flow__controls, .react-flow__minimap'");
    expect(html).toContain('preventDefault()');
    expect(html).toContain(', true)');
    expect(html).toContain("new MouseEvent('mousedown'");
    expect(html).toContain("new MouseEvent('mousemove'");
    expect(html).toContain("new MouseEvent('mouseup'");
    expect(html).toContain('event.isTrusted');
    expect(html).toContain("new MouseEvent('click'");
    expect(html).toContain("new MouseEvent('dblclick'");
    expect(html).toContain('-webkit-user-drag:none');
    expect(html).toContain('user-select:none');
  });

  it('shows the empty sentence and no systems', () => {
    const html = renderEmptyMap();

    expect(html).toContain(EMPTY_MAP_COPY);
    expect(html).not.toContain('<article');
  });

  it('offers New diagram beside generate on an empty map', () => {
    const html = renderEmptyMap();

    expect(html).toContain('New diagram');
    expect(html).toContain('Generate from workspace');
    expect(html).toContain('command:archlens.newDiagram');
    expect(html).toContain('command:archlens.generateFromWorkspace');
  });
});
