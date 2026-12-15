import { describe, expect, it } from 'vitest';
import {
  bindTraceLensView,
  bindWorkspaceDisplayView,
  publishEditorTheme,
  publishTraceLens,
  setEditorThemeRelay,
  setWorkspaceDisplayRelay,
} from './traceLensView';

const component = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: app/domain
  name: Domain Components
nodes:
  - entityRef: app/domain/analyzer
    type: code-module
    name: Analyzer
dependencies: []
`;

const container = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  entityRef: app
  name: App Containers
nodes:
  - entityRef: app/domain
    type: component
    name: Domain Components
    forensics:
      hotspotScore: 0.8
dependencies: []
`;

describe('trace lens view', () => {
  it('posts the in-scope node to the TraceLens section', () => {
    const posted: unknown[] = [];
    const view = {
      html: '',
      cspSource: 'https://webview',
      postMessage(message: unknown) {
        posted.push(message);
      },
      asWebviewUri(uri: { fsPath: string }) {
        return { toString: () => `https://webview/${uri.fsPath.split('/').pop()}` };
      },
    };

    bindTraceLensView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-1',
    });
    publishTraceLens({
      yaml: component,
      hotspots: false,
      blueprints: [
        { name: 'app.yaml', content: container },
        { name: 'domain.yaml', content: component },
      ],
    });

    expect(view.html).toContain('data-surface="tracelens"');
    expect(posted.at(-1)).toMatchObject({
      type: 'show',
      focusEntityRef: 'app/domain',
      yaml: container,
    });
  });

  it('sends the in-scope node again once the section is ready', () => {
    const posted: unknown[] = [];
    let onMessage: ((message: unknown) => void) | undefined;
    const view = {
      html: '',
      cspSource: 'https://webview',
      postMessage(message: unknown) {
        posted.push(message);
      },
      onDidReceiveMessage(listener: (message: unknown) => void) {
        onMessage = listener;
      },
    };

    publishTraceLens({
      yaml: component,
      hotspots: false,
      blueprints: [{ name: 'app.yaml', content: container }],
    });
    bindTraceLensView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-1',
    });
    posted.length = 0;
    onMessage?.({ type: 'ready' });

    expect(posted.at(-1)).toMatchObject({
      type: 'show',
      focusEntityRef: 'app/domain',
    });
  });

  it('hosts workspace display as its own panel', () => {
    const displayPosted: unknown[] = [];
    const tracePosted: unknown[] = [];
    const display = {
      html: '',
      cspSource: 'https://webview',
      postMessage(message: unknown) {
        displayPosted.push(message);
      },
    };
    const trace = {
      html: '',
      cspSource: 'https://webview',
      postMessage(message: unknown) {
        tracePosted.push(message);
      },
    };

    bindTraceLensView({
      webview: trace,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-1',
    });
    bindWorkspaceDisplayView({
      webview: display,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-2',
    });
    publishTraceLens({
      yaml: component,
      hotspots: false,
      blueprints: [{ name: 'app.yaml', content: container }],
    });

    expect(display.html).toContain('data-surface="display"');
    expect(trace.html).toContain('data-surface="tracelens"');
    expect(displayPosted.at(-1)).toMatchObject({ type: 'show', focusEntityRef: 'app/domain' });
    expect(tracePosted.at(-1)).toMatchObject({ type: 'show', focusEntityRef: 'app/domain' });
  });

  it('forwards workspace display toggles to the map and TraceLens', () => {
    const displayPosted: unknown[] = [];
    const tracePosted: unknown[] = [];
    const relayed: unknown[] = [];
    let onDisplay: ((message: unknown) => void) | undefined;
    const previousRelay = setWorkspaceDisplayRelay(message => {
      relayed.push(message);
    });
    bindTraceLensView({
      webview: {
        html: '',
        postMessage(message: unknown) {
          tracePosted.push(message);
        },
      },
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-1',
    });
    bindWorkspaceDisplayView({
      webview: {
        html: '',
        postMessage(message: unknown) {
          displayPosted.push(message);
        },
        onDidReceiveMessage(listener: (message: unknown) => void) {
          onDisplay = listener;
        },
      },
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-2',
    });
    displayPosted.length = 0;
    tracePosted.length = 0;
    const toggles = { type: 'display', showHotspotHeatmap: true, showCoupling: true };
    onDisplay?.(toggles);

    expect(relayed).toEqual([toggles]);
    expect(tracePosted).toEqual([toggles]);
    expect(displayPosted).toEqual([]);
    setWorkspaceDisplayRelay(previousRelay);
  });

  it('pushes a theme change to the map and both sidebar panels', () => {
    const posted: unknown[] = [];
    const relayed: unknown[] = [];
    const previousRelay = setEditorThemeRelay(message => {
      relayed.push(message);
    });
    bindTraceLensView({
      webview: {
        html: '',
        postMessage(message: unknown) {
          posted.push(message);
        },
      },
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'nonce-1',
    });
    posted.length = 0;
    publishEditorTheme('dark');

    expect(relayed).toEqual([{ type: 'theme', theme: 'dark' }]);
    expect(posted).toEqual([{ type: 'theme', theme: 'dark' }]);
    setEditorThemeRelay(previousRelay);
  });
});
