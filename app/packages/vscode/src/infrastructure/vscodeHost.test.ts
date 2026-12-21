import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_MAP_COPY,
  NO_CHANGES_COPY,
  NO_GIT_HOTSPOTS_COPY,
  NO_LOWER_COPY,
  REVIEW_NOTE,
  TRUST_COPY,
  UNSAVED_BLUEPRINT_COPY,
} from '../features/editorPreview/domain';
import {
  copyDiagram,
  compareWithScan,
  generateFromWorkspace,
  openArchitectureMap,
  openBlueprintFile,
  followActiveFile,
  newDiagram,
  createChild,
  revealNodeInMap,
  showHotspots,
  deleteBlueprint,
} from '../features/editorPreview/handler';
import { resetDiagramSession } from './diagramSession';
import { forgetBlueprintCatalog, onBlueprintDiskChange } from './webviewPanelAdapter';
import { resetMapScope, subscribeMapScope } from './mapScope';
import { bindTraceLensView, bindWorkspaceDisplayView } from './traceLensView';
import { createEditorHost, type VsCodeLike } from './vscodeHost';

const checkout = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Checkout
  entityRef: checkout
nodes:
  - entityRef: checkout/api
    type: software-system
    name: Checkout API
  - entityRef: checkout/billing
    type: software-system
    name: Billing
dependencies:
  - from: checkout/api
    to: checkout/billing
    type: direct-call
`;

const container = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: Checkout API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
dependencies: []
`;

function editor(input: {
  trusted: boolean;
  choice?: string;
  files?: { path: string; content: string }[];
  leaked?: { path: string; content: string }[];
  enabled?: boolean;
  directory?: string;
  activePath?: string;
  git?: boolean;
  scope?: 'workspace';
  cancelScan?: boolean;
  writeBlueprint?: boolean;
  deleteBlueprint?: boolean;
  failWrite?: boolean;
  dirtyBlueprint?: boolean;
  dirtyText?: string;
  diagramName?: string;
  findFilesDelayMs?: number;
}) {
  const calls: string[] = [];
  const html: string[] = [];
  const posted: unknown[] = [];
  const opened: string[] = [];
  const copied: string[] = [];
  const patterns: { base: string; pattern: string }[] = [];
  const panels: {
    onMessage?: (message: unknown) => void;
    onDispose?: () => void;
    disposed?: boolean;
    title: string;
    iconPath?: { fsPath: string } | { id: string };
  }[] = [];
  let onSave: ((document: { uri: { fsPath: string }; getText(): string }) => void) | undefined;
  resetDiagramSession();
  forgetBlueprintCatalog();
  resetMapScope();
  const files = input.files ?? [];
  const api: VsCodeLike = {
    FileType: { File: 1, Directory: 2 },
    ViewColumn: { Active: 1, Beside: 2, One: 3 },
    Uri: {
      file: path => ({ fsPath: path, toString: () => path }),
      parse: value => ({ fsPath: value, toString: () => value }),
    },
    workspace: {
      isTrusted: input.trusted,
      workspaceFolders: [{ name: 'repo', uri: { fsPath: '/repo', toString: () => '/repo' } }],
      getConfiguration: () => ({
        get: <T>(_key: string, defaultValue: T) => {
          if (_key === 'generateFromWorkspace.enabled') return (input.enabled ?? false) as T;
          return defaultValue;
        },
      }),
      findFiles: async pattern => {
        calls.push('findFiles');
        patterns.push(pattern);
        if (input.findFilesDelayMs) {
          await new Promise(resolve => setTimeout(resolve, input.findFilesDelayMs));
        }
        const matched = files.filter(file => matchesBlueprintSearch(file.path, pattern));
        return [...matched, ...(input.leaked ?? [])].map(file => ({
          fsPath: file.path,
          toString: () => file.path,
        }));
      },
      fs: {
        stat: async uri => {
          calls.push('stat');
          if (input.git && uri.fsPath === '/repo/.git') return { type: 2 };
          if (input.directory === uri.fsPath) return { type: 2 };
          if (files.some(file => file.path === uri.fsPath)) return { type: 1 };
          throw new Error(`missing ${uri.fsPath}`);
        },
        readFile: async uri => {
          calls.push(`read:${uri.fsPath}`);
          const file = files.find(candidate => candidate.path === uri.fsPath);
          if (!file) throw new Error(`missing ${uri.fsPath}`);
          return new TextEncoder().encode(file.content);
        },
        readDirectory: async uri => {
          calls.push(`readdir:${uri.fsPath}`);
          return directoryEntries(uri.fsPath, files);
        },
        writeFile: async (uri, content) => {
          calls.push(`blueprint:${uri.fsPath}`);
          if (input.failWrite) throw new Error('disk');
          const text = new TextDecoder().decode(content);
          const found = files.find(file => file.path === uri.fsPath);
          if (found) found.content = text;
          else files.push({ path: uri.fsPath, content: text });
        },
        delete: async uri => {
          calls.push(`delete:${uri.fsPath}`);
          const index = files.findIndex(file => file.path === uri.fsPath);
          if (index >= 0) files.splice(index, 1);
        },
        createDirectory: async uri => {
          calls.push(`mkdir:${uri.fsPath}`);
        },
      },
      openTextDocument: async uri => ({
        uri,
        isDirty: false,
        getText: () => files.find(file => file.path === uri.fsPath)?.content ?? '',
      }),
      onDidSaveTextDocument: listener => {
        onSave = listener;
        return { dispose: () => undefined };
      },
      applyTextDocument: async (uri, content) => {
        calls.push(`edit:${uri.fsPath}`);
        const found = files.find(file => file.path === uri.fsPath);
        if (found) found.content = content;
        else files.push({ path: uri.fsPath, content });
      },
      saveTextDocument: async uri => {
        calls.push(`save:${uri.fsPath}`);
        const content = files.find(file => file.path === uri.fsPath)?.content ?? '';
        onSave?.({ uri, getText: () => content });
        return true;
      },
      textDocuments: input.dirtyBlueprint
        ? [
            {
              uri: {
                fsPath: '/repo/.archlens/blueprints/context.yaml',
                toString: () => '/repo/.archlens/blueprints/context.yaml',
              },
              isDirty: true,
              getText: () => input.dirtyText ?? checkout,
            },
          ]
        : [],
    },
    window: {
      activeTextEditor: input.activePath
        ? {
            document: {
              uri: { fsPath: input.activePath, toString: () => input.activePath ?? '' },
              getText: () => '',
            },
          }
        : undefined,
      showInformationMessage: async (message, options, ...items) => {
        calls.push(`message:${message}`);
        if (options.detail) calls.push(`detail:${options.detail}`);
        if (message === 'Review blueprint changes') {
          return input.writeBlueprint ? items[1] : items[0];
        }
        if (message === 'Delete diagram?') {
          return input.deleteBlueprint ? items[0] : undefined;
        }
        if (input.choice === 'escape') return undefined;
        return input.choice ?? items[1];
      },
      showQuickPick: async items => {
        if (input.scope === 'workspace') return items.find(item => item.path === 'workspace');
        return undefined;
      },
      showInputBox: async () => input.diagramName,
      withProgress: async (_options, task) =>
        task({ isCancellationRequested: input.cancelScan ?? false }),
      showTextDocument: async (document, column) => {
        calls.push(`text:${column}`);
        calls.push(`show:${document.uri.fsPath}`);
      },
      createWebviewPanel: (_viewType, title, column, options) => {
        calls.push(`panel:${column}`);
        calls.push(`scripts:${options.enableScripts}`);
        const panel: {
          onMessage?: (message: unknown) => void;
          onDispose?: () => void;
          disposed?: boolean;
          title: string;
          iconPath?: { fsPath: string } | { id: string };
        } = { title };
        panels.push(panel);
        const assertLive = () => {
          if (panel.disposed) throw new Error('Webview is disposed');
        };
        const webview = {
          set html(value: string) {
            assertLive();
            html.push(value);
          },
          get html() {
            return html[html.length - 1] ?? '';
          },
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            panel.onMessage = message => listener(message);
            return { dispose: () => undefined };
          },
          postMessage: (message: unknown) => {
            assertLive();
            posted.push(message);
          },
        };
        return {
          get webview() {
            assertLive();
            return webview;
          },
          get title() {
            return panel.title;
          },
          set title(value: string) {
            panel.title = value;
          },
          get iconPath() {
            return panel.iconPath;
          },
          set iconPath(value: { fsPath: string } | { id: string } | undefined) {
            panel.iconPath = value;
          },
          onDidDispose: (listener: () => void) => {
            panel.onDispose = listener;
          },
          dispose: () => {
            if (panel.disposed) return;
            panel.disposed = true;
            calls.push('dispose-panel');
            panel.onDispose?.();
          },
          reveal: (viewColumn?: number) => {
            assertLive();
            calls.push(`reveal:${viewColumn ?? 'stay'}`);
          },
        };
      },
    },
    env: {
      openExternal: async uri => {
        opened.push(uri.toString());
        return true;
      },
      clipboard: {
        writeText: async value => {
          copied.push(value);
        },
      },
    },
  };

  return {
    api,
    calls,
    html,
    posted,
    files,
    opened,
    copied,
    patterns,
    send: (message: unknown) => panels.at(-1)?.onMessage?.(message),
    disposeOpenPanel: () => {
      for (const panel of panels) {
        panel.disposed = true;
        panel.onDispose?.();
      }
    },
    lastShow: () =>
      [...posted]
        .reverse()
        .find(
          (message): message is { type: 'show'; yaml: string; hotspots: boolean } =>
            (message as { type?: string }).type === 'show'
        ),
    panelTitle: () => panels.at(-1)?.title,
    panelIcon: () => {
      const icon = panels.at(-1)?.iconPath;
      if (!icon) return undefined;
      return 'id' in icon ? icon.id : icon.fsPath;
    },
    save: (path: string, content: string) => {
      onSave?.({ uri: { fsPath: path }, getText: () => content });
    },
  };
}

function directoryEntries(
  directory: string,
  files: readonly { path: string }[]
): [string, number][] {
  const root = directory.replace(/\\/g, '/').replace(/\/+$/, '');
  const prefix = `${root}/`;
  const entries = new Map<string, number>();
  for (const file of files) {
    const filePath = file.path.replace(/\\/g, '/');
    if (!filePath.startsWith(prefix)) continue;
    const rest = filePath.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash === -1) entries.set(rest, 1);
    else entries.set(rest.slice(0, slash), 2);
  }
  if (entries.size === 0) throw new Error(`missing ${directory}`);
  return [...entries.entries()];
}

function matchesBlueprintSearch(
  filePath: string,
  search: { base: string; pattern: string }
): boolean {
  const base = search.base.replace(/\\/g, '/').replace(/\/+$/, '');
  const file = filePath.replace(/\\/g, '/');
  const prefix = `${base}/`;
  if (!file.startsWith(prefix)) return false;
  const relative = file.slice(prefix.length);
  const suffix = '**/*.{yaml,yml}';
  if (relative.split('/').includes('node_modules')) return false;
  if (search.pattern === '**/*.tf.json') return relative.endsWith('.tf.json');
  if (search.pattern === '**/Pulumi*.{yaml,yml}') {
    const name = relative.split('/').pop() ?? '';
    return name === 'Pulumi.yaml' || name === 'Pulumi.yml' || /^Pulumi\..+\.ya?ml$/.test(name);
  }
  const extensions = /^\*\*\/\*\.\{([^}]+)\}$/.exec(search.pattern)?.[1];
  if (extensions) {
    return extensions.split(',').some(extension => relative.endsWith(`.${extension}`));
  }
  if (!search.pattern.endsWith(suffix)) return true;
  const folder = search.pattern.slice(0, -suffix.length).replace(/\/$/, '');
  if (folder.length > 0 && !relative.startsWith(`${folder}/`)) return false;
  return relative.endsWith('.yaml') || relative.endsWith('.yml');
}

describe('editor host', () => {
  it('does not read the folder when Open architecture map runs untrusted', async () => {
    const fake = editor({
      trusted: false,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toEqual([`message:${TRUST_COPY}`]);
    expect(fake.html).toEqual([]);
  });

  it('opens the selected YAML for editing', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/context.yaml',
      toString: () => '/repo/.archlens/blueprints/context.yaml',
    });

    await openBlueprintFile(host);

    expect(fake.calls).toContain('show:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('opens an empty map panel when the trusted folder has no blueprint', async () => {
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('panel:2');
    expect(fake.calls).toContain('scripts:false');
    expect(fake.html.at(-1)).toContain(EMPTY_MAP_COPY);
    expect(fake.html.at(-1)).not.toContain('<article');
    expect(fake.calls.some(call => call.startsWith('show:'))).toBe(false);

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
  });

  it('replaces the empty map with the diagram in the same panel slot', async () => {
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    fake.files.push({
      path: '/repo/.archlens/blueprints/checkout/context.yaml',
      content: checkout,
    });
    onBlueprintDiskChange(() => undefined);
    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call === 'dispose-panel')).toHaveLength(1);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('focuses a node on the open diagram without reading the blueprints again', async () => {
    const component = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
    properties:
      filepath: src/handler.ts
dependencies: []
`;
    const fake = editor({
      trusted: true,
      activePath: '/repo/.archlens/blueprints/api.yaml',
      files: [
        { path: '/repo/.archlens/blueprints/api.yaml', content: component },
        { path: '/repo/src/handler.ts', content: 'export {}' },
      ],
    });
    const opener = await createEditorHost(fake.api);
    await openArchitectureMap(opener);
    fake.send({ type: 'ready' });
    const readsBefore = fake.calls.filter(
      call => call === 'findFiles' || call.startsWith('read:')
    ).length;

    const follower = await createEditorHost(fake.api, {
      fsPath: '/repo/src/handler.ts',
      toString: () => '/repo/src/handler.ts',
    });
    await followActiveFile(follower);

    const readsAfter = fake.calls.filter(
      call => call === 'findFiles' || call.startsWith('read:')
    ).length;
    expect(readsAfter).toBe(readsBefore);
    expect(fake.posted.at(-1)).toEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });
  });

  it('reads blueprints again after a yaml file changes on disk', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const readsBefore = fake.calls.filter(
      call => call === 'read:/repo/.archlens/blueprints/context.yaml'
    ).length;

    onBlueprintDiskChange(() => undefined);
    await openArchitectureMap(host);

    const readsAfter = fake.calls.filter(
      call => call === 'read:/repo/.archlens/blueprints/context.yaml'
    ).length;
    expect(readsAfter).toBeGreaterThan(readsBefore);
  });

  it('opens the architecture map while workspace search is still running', async () => {
    const fake = editor({
      trusted: true,
      findFilesDelayMs: 1500,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    const started = Date.now();
    await openArchitectureMap(host);

    expect(Date.now() - started).toBeLessThan(400);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('shows a newly created child diagram while workspace search is still running', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      findFilesDelayMs: 1500,
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    const started = Date.now();
    await createChild(host);

    expect(Date.now() - started).toBeLessThan(400);
    expect(fake.lastShow()?.yaml).toContain('name: Billing');
    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('name: Billing');
  });

  it('opens the diagram beside the blueprint in a trusted folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.calls.some(call => call.startsWith('text:'))).toBe(false);
    expect(fake.calls).toContain('panel:2');
    expect(fake.html[0]).toContain('Checkout API');
    expect(fake.html[0]).toContain('canvas-preview.js');

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
    expect(fake.calls).toContain('reveal:stay');
    expect(fake.calls.some(call => call.startsWith('reveal:1'))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('text:'))).toBe(false);
    expect(fake.html).toHaveLength(1);
  });

  it('opens a new map after the architecture panel is disposed', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.disposeOpenPanel();

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2', 'panel:2']);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('closes the architecture map without reading a disposed webview', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    expect(() => fake.disposeOpenPanel()).not.toThrow();
  });

  it('opens the map after the sidebar webviews are disposed', async () => {
    const sidebar = { disposed: false };
    const view = {
      html: '',
      postMessage() {
        if (sidebar.disposed) throw new Error('Webview is disposed');
      },
    };
    bindTraceLensView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'trace',
    });
    bindWorkspaceDisplayView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'display',
    });
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    sidebar.disposed = true;

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain('Checkout API');
    } finally {
      const idle = { html: '', postMessage() {} };
      bindTraceLensView({
        webview: idle,
        extensionFsPath: '/ext',
        theme: 'light',
        nonce: 'idle-trace',
      });
      bindWorkspaceDisplayView({
        webview: idle,
        extensionFsPath: '/ext',
        theme: 'light',
        nonce: 'idle-display',
      });
    }
  });

  it('reads blueprints in the folder that was right-clicked', async () => {
    const folder = '/repo/.archlens/blueprints';
    const fake = editor({
      trusted: true,
      directory: folder,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api, { fsPath: folder, toString: () => folder });

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('opens the YAML file that is already focused', async () => {
    const fake = editor({
      trusted: true,
      activePath: '/repo/.archlens/blueprints/context.yaml',
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('ignores a blueprint path outside the chosen folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
      leaked: [{ path: '/other/secret.yaml', content: checkout.replace('Checkout API', 'Secret') }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).not.toContain('read:/other/secret.yaml');
    expect(fake.html[0]).not.toContain('Secret');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('tells the open map to use a progress cursor while host work is in progress', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    let busyDuringTask = false;
    const result = await host.withProgress?.('Generating architecture blueprints…', async () => {
      busyDuringTask = fake.posted.some(
        message =>
          typeof message === 'object' &&
          message !== null &&
          (message as { type?: string; busy?: boolean }).type === 'busy' &&
          (message as { busy?: boolean }).busy === true
      );
      return 'done';
    });

    expect(busyDuringTask).toBe(true);
    expect(fake.posted.at(-1)).toEqual({ type: 'busy', busy: false });
    expect(result).toBe('done');
  });

  it('keeps the booting map page and sends the latest diagram once it is ready', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await openArchitectureMap(host);

    expect(fake.html).toHaveLength(1);
    expect(fake.posted.some(message => (message as { type?: string }).type === 'show')).toBe(false);

    fake.send({ type: 'ready' });

    const shown = fake.posted.find(message => (message as { type?: string }).type === 'show');
    expect(shown).toMatchObject({ type: 'show', yaml: expect.stringContaining('Checkout API') });
  });

  it('does not resend unchanged blueprints when the open map shows another diagram', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    fake.posted.length = 0;

    await openArchitectureMap(host);

    expect(fake.lastShow()).toBeDefined();
    expect(fake.lastShow()).not.toHaveProperty('blueprints');
  });

  it('marks the open map busy before it reads the next diagram', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    fake.posted.length = 0;
    fake.calls.length = 0;

    await openArchitectureMap(host);

    const types = fake.posted.map(message => (message as { type?: string }).type);
    expect(fake.posted[0]).toEqual({ type: 'busy', busy: true });
    expect(types).toContain('show');
  });

  it('refreshes the diagram when the save path uses backslashes', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save(
      '\\repo\\.archlens\\blueprints\\context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.lastShow()?.yaml).toContain('Payments');
  });

  it('keeps the diagram when a save is no longer a blueprint', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const before = fake.html.length;

    fake.save('/repo/.archlens/blueprints/context.yaml', 'title: notes\n');

    expect(fake.html).toHaveLength(before);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('writes a diagram edit into the open blueprint without reloading the map', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const panels = fake.html.length;
    const next = checkout.replace('name: Billing', 'name: Payments');

    await fake.send({ type: 'sync', yaml: next });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')?.content
    ).toBe(next);
    expect(fake.html).toHaveLength(panels);
    expect(fake.calls).toContain('edit:/repo/.archlens/blueprints/context.yaml');
    expect(fake.calls).toContain('save:/repo/.archlens/blueprints/context.yaml');
  });

  it('redraws the synced diagram when the map page loads again', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const next = checkout.replace('name: Billing', 'name: Payments');
    await fake.send({ type: 'sync', yaml: next });
    fake.posted.length = 0;

    await fake.send({ type: 'ready' });

    expect(fake.lastShow()?.yaml).toContain('Payments');
    expect(fake.lastShow()?.yaml).not.toContain('name: Billing');
  });

  it('refreshes the diagram when the blueprint is saved', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save(
      '/repo/.archlens/blueprints/context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.lastShow()?.yaml).toContain('Payments');
    expect(fake.lastShow()?.yaml).not.toContain('name: Billing');
  });

  it('keeps the canvas page and posts the next diagram once the map is ready', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const pages = fake.html.length;

    fake.save(
      '/repo/.archlens/blueprints/context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.html).toHaveLength(pages);
    expect(fake.posted.at(-1)).toMatchObject({ type: 'show', hotspots: false });
    expect(JSON.stringify(fake.posted.at(-1))).toContain('name: Payments');
  });

  it('drills into a child diagram and returns with Alt+Left', async () => {
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });

    expect(fake.html).toHaveLength(1);
    expect(fake.lastShow()?.yaml).toContain('name: Checkout API');
    expect(fake.lastShow()?.yaml).toContain('Handler');
    expect(fake.lastShow()?.yaml).not.toContain('Billing');

    await fake.send({ type: 'back' });

    expect(fake.lastShow()?.yaml).toContain('Checkout API');
    expect(fake.lastShow()?.yaml).toContain('Billing');
  });

  it('publishes the open canvas and the selected node for the systems tree', async () => {
    const scopes: { path?: string; entityRef?: string }[] = [];
    const stop = subscribeMapScope(scope => {
      scopes.push(scope);
    });
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/context.yaml' });

    await fake.send({ type: 'selection', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({
      path: '/repo/.archlens/blueprints/context.yaml',
      entityRef: 'checkout/api',
    });

    await fake.send({ type: 'selection' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/context.yaml' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/api.yaml' });
    stop();
  });

  it('stays on the diagram when Enter has no child', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await fake.send({ type: 'drill', entityRef: 'checkout/billing' });

    expect(fake.calls).toContain(`message:${NO_LOWER_COPY}`);
    expect(fake.html.at(-1)).toContain('Billing');
    expect(fake.html.at(-1)).not.toContain('Handler');
  });

  it('opens a workspace source file on openSource and reports opened=false when missing or outside workspace', async () => {
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/infra/envResolve.ts', content: 'export const x = 1;' },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await fake.send({ type: 'openSource', requestId: 'req-1', filepath: 'infra/envResolve.ts' });
    expect(fake.calls).toContain('show:/repo/infra/envResolve.ts');
    expect(fake.calls).toContain('text:3');
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-1',
      opened: true,
    });

    await fake.send({ type: 'openSource', requestId: 'req-2', filepath: 'infra/missing.ts' });
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-2',
      opened: false,
    });

    await fake.send({ type: 'openSource', requestId: 'req-3', filepath: '../outside.ts' });
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-3',
      opened: false,
    });
  });

  it('copies the open diagram as Mermaid without writing the YAML', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await copyDiagram(host);

    expect(fake.copied).toHaveLength(1);
    expect(fake.copied[0]).toContain('graph TD');
    expect(fake.copied[0]).toContain('Checkout API');
    expect(fake.copied[0]).toContain('Billing');
    expect(fake.calls.some(call => call.startsWith('write'))).toBe(false);
  });

  it('marks a recorded hotspot when the folder has git history', async () => {
    const withHotspot = checkout.replace(
      '    name: Checkout API',
      `    name: Checkout API
    forensics:
      classifications:
        - hotspot
      churn: 12
      churnByWeek:
        - 2
        - 6`
    );
    const fake = editor({
      trusted: true,
      git: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: withHotspot }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await showHotspots(host);

    expect(fake.lastShow()).toMatchObject({ hotspots: true });
    expect(fake.lastShow()?.yaml).toContain('hotspot');
    expect(fake.html[0]).not.toContain('data-hotspots="on"');
  });

  it('marks hotspots again after a broken blueprint save is fixed', async () => {
    const withHotspot = checkout.replace(
      '    name: Checkout API',
      `    name: Checkout API
    forensics:
      classifications:
        - hotspot
      churn: 12
      churnByWeek:
        - 2
        - 6`
    );
    const fake = editor({
      trusted: true,
      git: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: withHotspot }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save('/repo/.archlens/blueprints/context.yaml', 'notes: not a blueprint');
    expect(fake.html.at(-1)).toContain('Checkout API');
    expect(fake.html.at(-1)).not.toContain(EMPTY_MAP_COPY);

    fake.save('/repo/.archlens/blueprints/context.yaml', withHotspot);
    expect(fake.lastShow()?.yaml).toContain('Checkout API');

    await showHotspots(host);

    expect(fake.lastShow()).toMatchObject({ hotspots: true });
    expect(fake.lastShow()?.yaml).toContain('hotspot');
  });

  it('leaves the diagram unchanged when the folder has no git history', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const before = fake.html.at(-1);

    await showHotspots(host);

    expect(fake.calls).toContain(`message:${NO_GIT_HOTSPOTS_COPY}`);
    expect(fake.html.at(-1)).toBe(before);
    expect(fake.html.at(-1)).not.toContain('Hotspot');
  });

  it('generates without a review dialog when the old generate setting would say off', async () => {
    const fake = editor({
      trusted: true,
      enabled: false,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
    expect(fake.opened).toEqual([]);
  });

  it('writes source files when generation is on without a review dialog', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    expect(fake.calls.some(call => call.includes(REVIEW_NOTE))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
  });

  it('writes the blueprint when the review is accepted and shows the new systems', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toContain('blueprint:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html.at(-1)).toContain('name: core');
    expect(fake.html.at(-1)).not.toContain('Billing');
  });

  it('sends the regenerated blueprints to a map that was already open', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await generateFromWorkspace(host);

    const sent = (fake.lastShow() as { blueprints?: { content: string }[] } | undefined)
      ?.blueprints;
    expect(sent?.some(file => file.content.includes('name: core'))).toBe(true);
  });

  it('restores the previous blueprint when the write fails', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      failWrite: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('message:Could not write'))).toBe(true);
    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')?.content
    ).toBe(checkout);
    expect(fake.html).toEqual([]);
  });

  it('compares with a fresh scan when a generate setting would say off', async () => {
    const fake = editor({ trusted: true, enabled: false, choice: 'escape', scope: 'workspace' });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain('findFiles');
    expect(fake.calls).not.toContain('message:Generate diagram from workspace');
  });

  it('does not scan a compare while the open blueprint is unsaved', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      dirtyBlueprint: true,
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${UNSAVED_BLUEPRINT_COPY}`);
    expect(fake.calls).not.toContain('findFiles');
  });

  it('does not scan a compare while a blueprints file is half edited', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      dirtyBlueprint: true,
      dirtyText: 'name: Checkout\n',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${UNSAVED_BLUEPRINT_COPY}`);
    expect(fake.calls).not.toContain('findFiles');
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
  });

  it('says there are no changes when the compare matches the blueprint', async () => {
    const matching = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Checkout
  entityRef: checkout
nodes:
  - entityRef: repo/checkout
    type: software-system
    name: checkout
dependencies: []
`;
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: matching },
        { path: '/repo/checkout/api.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${NO_CHANGES_COPY}`);
    expect(fake.calls.some(call => call.startsWith('message:Review'))).toBe(false);
  });

  it('includes Terraform JSON in a default workspace scan', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [{ path: '/repo/infra/stack.tf.json', content: '{}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.patterns).toContainEqual({ base: '/repo', pattern: '**/*.tf.json' });
    expect(fake.calls).toContain('read:/repo/infra/stack.tf.json');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });

  it('does not scan when the scope picker is dismissed', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      files: [{ path: '/repo/src/api.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('message:Scanning'))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('message:Review'))).toBe(false);
  });

  it('does not open the interest discussion when generating', async () => {
    const fake = editor({ trusted: true, choice: 'Tell us you want this', scope: 'workspace' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.opened).toEqual([]);
    expect(fake.calls).toContain('findFiles');
  });

  it('does not open the interest discussion when the scope picker is dismissed', async () => {
    const fake = editor({ trusted: true, choice: 'escape' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.opened).toEqual([]);
    expect(fake.calls).not.toContain('findFiles');
  });

  it('does not read the folder when Generate runs untrusted', async () => {
    const fake = editor({ trusted: false, choice: 'Tell us you want this' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toEqual([`message:${TRUST_COPY}`]);
    expect(fake.opened).toEqual([]);
  });

  it('writes generated blueprints into the workspace blueprints folder', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      files: [{ path: '/repo/src/orders/handler.ts', content: 'export const ok = true;' }],
      scope: 'workspace',
      writeBlueprint: true,
    });
    let refreshedCount = 0;
    const apiWithStorage = {
      ...fake.api,
      storageUri: { fsPath: '/ext-storage' },
    };
    const host = await createEditorHost(apiWithStorage, undefined, {
      onBlueprintsChanged: () => {
        refreshedCount += 1;
      },
    });

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    const writtenCalls = fake.calls.filter(call => call.startsWith('blueprint:'));
    expect(
      writtenCalls.some(call => call.startsWith('blueprint:/repo/.archlens/blueprints/'))
    ).toBe(true);
    expect(writtenCalls.some(call => call.startsWith('blueprint:/ext-storage/'))).toBe(false);
    expect(refreshedCount).toBe(1);
  });

  it('reveals a matching node in an open or newly opened architecture map panel', async () => {
    const componentBlueprint = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
    properties:
      filepath: src/handler.ts
dependencies: []
`;
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/api.yaml', content: componentBlueprint },
        { path: '/repo/src/handler.ts', content: 'export const ok = true;' },
      ],
    });
    const host = await createEditorHost(fake.api, { fsPath: '/repo/src/handler.ts' });

    await revealNodeInMap(host);

    await fake.send({ type: 'ready' });
    expect(fake.posted).toContainEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });

    const pages = fake.html.length;
    await revealNodeInMap(host);
    expect(fake.html).toHaveLength(pages);
    expect(fake.posted.at(-1)).toEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });
  });

  it('deletes the selected blueprint file from the workspace when confirmed', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
      deleteBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/context.yaml',
    });

    await deleteBlueprint(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')
    ).toBeUndefined();
    expect(fake.calls).toContain('delete:/repo/.archlens/blueprints/context.yaml');
  });

  it('writes a container child under the selected system diagram', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await createChild(host);

    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('name: Billing');
    expect(fake.html.at(-1)).toContain('/repo/.archlens/blueprints/orders/billing/containers.yaml');
  });

  it('reuses the open architecture map when a child diagram is created', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await openArchitectureMap(host);
    await createChild(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
  });

  it('creates a child from the plus button when a list diagram is selected', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await newDiagram(host);

    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('level: container');
  });

  it('starts a new system from the plus button when the list has no selection', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      activePath: '/repo/.archlens/blueprints/orders.yaml',
      files: [{ path: '/repo/.archlens/blueprints/orders.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);

    await newDiagram(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/billing/context.yaml')
        ?.content
    ).toContain('level: context');
  });

  it('writes a new diagram into the workspace blueprints folder', async () => {
    const fake = editor({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: '/ext-storage', toString: () => '/ext-storage' },
    });

    await newDiagram(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/orders/context.yaml')
        ?.content
    ).toContain('name: Orders');
    expect(fake.calls).toContain('blueprint:/repo/.archlens/blueprints/orders/context.yaml');
    expect(fake.calls.some(call => call.startsWith('blueprint:/ext-storage/'))).toBe(false);
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });

  it('writes a Create zoom child into the workspace blueprints folder', async () => {
    const fake = editor({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);
    await newDiagram(host);

    await fake.send({
      type: 'writeBlueprint',
      path: '/repo/.archlens/blueprints/orders-containers.yaml',
      yaml: 'level: component\nmetadata:\n  name: Orders Containers\nnodes: []\ndependencies: []\n',
    });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/orders-containers.yaml')
        ?.content
    ).toContain('name: Orders Containers');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });

  it('opens a new diagram from the workspace file', async () => {
    const fake = editor({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);

    await newDiagram(host);

    expect(fake.html.at(-1)).toContain('/repo/.archlens/blueprints/orders/context.yaml');
    expect(fake.html.at(-1)).toContain('data-authoring="on"');
  });

  it('opens an existing architecture map for editing', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.html.at(-1)).toContain('Checkout API');
    expect(fake.html.at(-1)).toContain('data-authoring="on"');
  });

  it('titles the map with the in-scope system name and system logo', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.panelTitle()).toBe('Checkout');
    expect(fake.panelIcon()).toBe('layers');
  });

  it('retitles the map with the container name and container logo after drill', async () => {
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });

    expect(fake.panelTitle()).toBe('Checkout API');
    expect(fake.panelIcon()).toBe('server');
  });

  it('retitles the map when a diagram edit changes the in-scope name', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await fake.send({
      type: 'sync',
      yaml: checkout.replace('name: Checkout', 'name: Payments'),
    });

    expect(fake.panelTitle()).toBe('Payments');
    expect(fake.panelIcon()).toBe('layers');
  });

  it('opens the blueprint YAML in the editor when Edit schema is requested', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await fake.send({ type: 'editSchema' });

    expect(fake.calls).toContain('show:/repo/.archlens/blueprints/context.yaml');
  });

  it('writes nothing when a save is requested in an untrusted workspace', async () => {
    const fake = editor({
      trusted: false,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);

    await newDiagram(host);
    await fake.send({
      type: 'saveBlueprint',
      files: [
        {
          path: '/repo/.archlens/blueprints/orders.yaml',
          yaml: 'level: container\nmetadata:\n  name: Orders\nnodes: []\ndependencies: []\n',
        },
      ],
    });

    expect(fake.files).toEqual([]);
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
  });

  it('does not open a stored copy that is missing from the workspace', async () => {
    const storage = mkdtempSync(path.join(tmpdir(), 'archlens-storage-'));
    mkdirSync(path.join(storage, 'blueprints'), { recursive: true });
    writeFileSync(path.join(storage, 'blueprints', 'context.yaml'), checkout);
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: storage, toString: () => storage },
    });

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain(EMPTY_MAP_COPY);
      expect(fake.html.at(-1)).not.toContain('Checkout API');
    } finally {
      rmSync(storage, { recursive: true, force: true });
    }
  });

  it('opens the workspace blueprint when the same path exists in extension storage', async () => {
    const storage = mkdtempSync(path.join(tmpdir(), 'archlens-storage-'));
    mkdirSync(path.join(storage, 'blueprints'), { recursive: true });
    writeFileSync(
      path.join(storage, 'blueprints', 'context.yaml'),
      checkout.replace('name: Checkout', 'name: Stored Checkout')
    );
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: storage, toString: () => storage },
    });

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain('name: Checkout');
      expect(fake.html.at(-1)).not.toContain('Stored Checkout');
    } finally {
      rmSync(storage, { recursive: true, force: true });
    }
  });
});
