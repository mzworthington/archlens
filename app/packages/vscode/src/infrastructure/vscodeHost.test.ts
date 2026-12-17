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
  followActiveFile,
  revealNodeInMap,
  showHotspots,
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
  failWrite?: boolean;
  dirtyBlueprint?: boolean;
  dirtyText?: string;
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
                fsPath: '/repo/blueprints/context.yaml',
                toString: () => '/repo/blueprints/context.yaml',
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
        if (input.choice === 'escape') return undefined;
        return input.choice ?? items[1];
      },
      showQuickPick: async items => {
        if (input.scope === 'workspace') return items.find(item => item.path === 'workspace');
        return undefined;
      },
      showInputBox: async () => undefined,
      withProgress: async (_options, task) =>
        task({ isCancellationRequested: input.cancelScan ?? false }),
      showTextDocument: async (document, column) => {
        calls.push(`text:${column}`);
        calls.push(`show:${document.uri.fsPath}`);
      },
      createWebviewPanel: (_viewType, _title, column, options) => {
        calls.push(`panel:${column}`);
        calls.push(`scripts:${options.enableScripts}`);
        const panel: {
          onMessage?: (message: unknown) => void;
          onDispose?: () => void;
          disposed?: boolean;
        } = {};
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
          onDidDispose: (listener: () => void) => {
            panel.onDispose = listener;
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
    save: (path: string, content: string) => {
      onSave?.({ uri: { fsPath: path }, getText: () => content });
    },
  };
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toEqual([`message:${TRUST_COPY}`]);
    expect(fake.html).toEqual([]);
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
      activePath: '/repo/blueprints/api.yaml',
      files: [
        { path: '/repo/blueprints/api.yaml', content: component },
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const findsBefore = fake.calls.filter(call => call === 'findFiles').length;

    onBlueprintDiskChange(() => undefined);
    await openArchitectureMap(host);

    const findsAfter = fake.calls.filter(call => call === 'findFiles').length;
    expect(findsAfter).toBe(findsBefore + 1);
  });

  it('opens the diagram beside the blueprint in a trusted folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('findFiles');
    expect(fake.patterns).toEqual([{ base: '/repo', pattern: 'blueprints/**/*.{yaml,yml}' }]);
    expect(fake.calls).toContain('read:/repo/blueprints/context.yaml');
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
    const folder = '/repo/blueprints';
    const fake = editor({
      trusted: true,
      directory: folder,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api, { fsPath: folder, toString: () => folder });

    await openArchitectureMap(host);

    expect(fake.patterns).toEqual([
      { base: folder, pattern: '**/*.{yaml,yml}' },
      { base: '/repo', pattern: 'blueprints/**/*.{yaml,yml}' },
    ]);
    expect(fake.calls).toContain('read:/repo/blueprints/context.yaml');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('opens the YAML file that is already focused', async () => {
    const fake = editor({
      trusted: true,
      activePath: '/repo/blueprints/context.yaml',
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/blueprints/context.yaml');
    expect(fake.patterns).toEqual([{ base: '/repo', pattern: 'blueprints/**/*.{yaml,yml}' }]);
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('ignores a blueprint path outside the chosen folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save(
      '\\repo\\blueprints\\context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.lastShow()?.yaml).toContain('Payments');
  });

  it('keeps the diagram when a save is no longer a blueprint', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const before = fake.html.length;

    fake.save('/repo/blueprints/context.yaml', 'title: notes\n');

    expect(fake.html).toHaveLength(before);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('writes a diagram edit into the open blueprint without reloading the map', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const panels = fake.html.length;
    const next = checkout.replace('name: Billing', 'name: Payments');

    await fake.send({ type: 'sync', yaml: next });

    expect(fake.files.find(file => file.path === '/repo/blueprints/context.yaml')?.content).toBe(
      next
    );
    expect(fake.html).toHaveLength(panels);
    expect(fake.calls).toContain('edit:/repo/blueprints/context.yaml');
    expect(fake.calls).toContain('save:/repo/blueprints/context.yaml');
  });

  it('refreshes the diagram when the blueprint is saved', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save('/repo/blueprints/context.yaml', checkout.replace('name: Billing', 'name: Payments'));

    expect(fake.lastShow()?.yaml).toContain('Payments');
    expect(fake.lastShow()?.yaml).not.toContain('name: Billing');
  });

  it('keeps the canvas page and posts the next diagram once the map is ready', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const pages = fake.html.length;

    fake.save('/repo/blueprints/context.yaml', checkout.replace('name: Billing', 'name: Payments'));

    expect(fake.html).toHaveLength(pages);
    expect(fake.posted.at(-1)).toMatchObject({ type: 'show', hotspots: false });
    expect(JSON.stringify(fake.posted.at(-1))).toContain('name: Payments');
  });

  it('drills into a child diagram and returns with Alt+Left', async () => {
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/blueprints/context.yaml', content: checkout },
        { path: '/repo/blueprints/api.yaml', content: container },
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
        { path: '/repo/blueprints/api.yaml', content: container },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    expect(scopes.at(-1)).toEqual({ path: '/repo/blueprints/context.yaml' });

    await fake.send({ type: 'selection', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({
      path: '/repo/blueprints/context.yaml',
      entityRef: 'checkout/api',
    });

    await fake.send({ type: 'selection' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/blueprints/context.yaml' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/blueprints/api.yaml' });
    stop();
  });

  it('stays on the diagram when Enter has no child', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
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
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: withHotspot }],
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
      files: [{ path: '/repo/blueprints/context.yaml', content: withHotspot }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save('/repo/blueprints/context.yaml', 'notes: not a blueprint');
    expect(fake.html.at(-1)).toContain('Checkout API');
    expect(fake.html.at(-1)).not.toContain(EMPTY_MAP_COPY);

    fake.save('/repo/blueprints/context.yaml', withHotspot);
    expect(fake.lastShow()?.yaml).toContain('Checkout API');

    await showHotspots(host);

    expect(fake.lastShow()).toMatchObject({ hotspots: true });
    expect(fake.lastShow()?.yaml).toContain('hotspot');
  });

  it('leaves the diagram unchanged when the folder has no git history', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toContain('blueprint:/repo/blueprints/context.yaml');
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('message:Could not write'))).toBe(true);
    expect(fake.files.find(file => file.path === '/repo/blueprints/context.yaml')?.content).toBe(
      checkout
    );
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
        { path: '/repo/blueprints/context.yaml', content: checkout },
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
        { path: '/repo/blueprints/context.yaml', content: matching },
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

  it('writes generated blueprints into extension storage instead of the workspace when storageUri is set', async () => {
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
    expect(writtenCalls.some(call => call.startsWith('blueprint:/ext-storage/blueprints/'))).toBe(
      true
    );
    expect(writtenCalls.some(call => call.startsWith('blueprint:/repo/blueprints/'))).toBe(false);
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
        { path: '/repo/blueprints/api.yaml', content: componentBlueprint },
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
});
