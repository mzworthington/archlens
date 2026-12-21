import { describe, expect, it, vi } from 'vitest';

const registeredViews: string[] = [];
const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
const treeSelections = new Map<string, unknown[]>();
const openedPanels: string[] = [];
const readPaths: string[] = [];
const shownTextPaths: string[] = [];
const blueprintPath = '/repo/.archlens/blueprints/orders/context.yaml';
const blueprintYaml = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;

vi.mock('vscode', () => {
  const disposable = { dispose: () => undefined };
  const event = () => disposable;
  class TreeItem {
    constructor(
      public label: string,
      public collapsibleState?: number
    ) {}
  }
  class EventEmitter {
    readonly event = event;
    fire(): void {}
    dispose(): void {}
  }
  class Diagnostic {
    constructor(
      public range: unknown,
      public message: string,
      public severity?: number
    ) {}
  }
  class Range {
    constructor(
      public startLine: number,
      public startCharacter: number,
      public endLine: number,
      public endCharacter: number
    ) {}
  }
  return {
    TreeItem,
    EventEmitter,
    Diagnostic,
    Range,
    DiagnosticSeverity: { Warning: 1 },
    TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
    FileType: { File: 1, Directory: 2 },
    ViewColumn: { Active: 1, Beside: 2, One: 3 },
    ThemeIcon: class ThemeIcon {
      constructor(public id: string) {}
    },
    ProgressLocation: { Notification: 15 },
    ExtensionMode: { Production: 1, Development: 2, Test: 3 },
    Uri: class Uri {
      constructor(
        public fsPath: string,
        public scheme = 'file'
      ) {}
      static file(fsPath: string) {
        return new Uri(fsPath);
      }
      static parse(value: string) {
        return new Uri(value);
      }
      toString() {
        return this.fsPath;
      }
    },
    RelativePattern: class RelativePattern {
      constructor(
        public base: unknown,
        public pattern: string
      ) {}
    },
    env: {
      appName: 'Visual Studio Code',
      isTelemetryEnabled: false,
      onDidChangeTelemetryEnabled: event,
    },
    commands: {
      registerCommand: (command: string, handler: (...args: unknown[]) => unknown) => {
        registeredCommands.set(command, handler);
        return disposable;
      },
      executeCommand: async () => undefined,
    },
    languages: {
      createDiagnosticCollection: () => ({
        set: () => undefined,
        delete: () => undefined,
        clear: () => undefined,
        dispose: () => undefined,
      }),
    },
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ name: 'repo', uri: { fsPath: '/repo', scheme: 'file' } }],
      getConfiguration: () => ({
        get: (_key: string, fallback: unknown) => fallback,
      }),
      findFiles: async () => [
        { fsPath: blueprintPath, scheme: 'file', toString: () => blueprintPath },
      ],
      asRelativePath: (uri: { fsPath: string }) => uri.fsPath,
      fs: {
        stat: async (uri: { fsPath: string }) => ({
          type: uri.fsPath.endsWith('.yaml') ? 1 : 2,
        }),
        readFile: async (uri: { fsPath: string }) => {
          readPaths.push(uri.fsPath);
          return new TextEncoder().encode(blueprintYaml);
        },
        readDirectory: async (uri: { fsPath: string }) => {
          if (uri.fsPath === '/repo/.archlens/blueprints') return [['orders', 2]];
          if (uri.fsPath === '/repo/.archlens/blueprints/orders') return [['context.yaml', 1]];
          throw new Error(`missing ${uri.fsPath}`);
        },
      },
      openTextDocument: async (uri: { fsPath: string }) => ({
        uri,
        getText: () => blueprintYaml,
        isDirty: false,
      }),
      createFileSystemWatcher: () => ({
        onDidCreate: event,
        onDidDelete: event,
        onDidChange: event,
        dispose: () => undefined,
      }),
      onDidChangeConfiguration: event,
      onDidOpenTextDocument: event,
      onDidSaveTextDocument: event,
      onDidChangeActiveTextEditor: event,
    },
    window: {
      createTreeView: (viewId: string) => ({
        get selection() {
          return treeSelections.get(viewId) ?? [];
        },
        onDidChangeVisibility: event,
        onDidChangeSelection: event,
        reveal: async () => undefined,
        dispose: () => undefined,
      }),
      createWebviewPanel: () => {
        openedPanels.push('panel');
        return {
          webview: {
            html: '',
            onDidReceiveMessage: () => disposable,
            postMessage: async () => true,
          },
          reveal: () => undefined,
          onDidDispose: () => undefined,
        };
      },
      showInformationMessage: async () => undefined,
      showTextDocument: async (document: { uri: { fsPath: string } }) => {
        shownTextPaths.push(document.uri.fsPath);
        return document;
      },
      registerWebviewViewProvider: (viewId: string) => {
        registeredViews.push(viewId);
        return disposable;
      },
      onDidChangeActiveTextEditor: event,
      onDidChangeActiveColorTheme: event,
      showErrorMessage: async () => undefined,
      showWarningMessage: async () => undefined,
    },
  };
});

describe('extension activate', () => {
  it('registers TraceLens and Workspace display without a Schema group', async () => {
    const { activate } = await import('./extension');
    activate({
      subscriptions: [],
      extensionUri: { fsPath: '/ext', toString: () => '/ext' },
      extensionMode: 3,
      extension: { packageJSON: { version: '0.0.0' } },
      globalStorageUri: { fsPath: '/storage', toString: () => '/storage' },
    } as never);

    expect(registeredViews).toContain('archlens.traceLens');
    expect(registeredViews).toContain('archlens.workspaceDisplay');
    expect(registeredViews).not.toContain('archlens.schema');
  });

  it('opens the selected Files row when Open architecture map has no resource', async () => {
    const { activate } = await import('./extension');
    activate({
      subscriptions: [],
      extensionUri: { fsPath: '/ext', toString: () => '/ext' },
      extensionMode: 3,
      extension: { packageJSON: { version: '0.0.0' } },
      globalStorageUri: { fsPath: '/storage', toString: () => '/storage' },
    } as never);

    treeSelections.set('archlens.files', [
      { kind: 'file', path: blueprintPath, name: 'context.yaml' },
    ]);
    openedPanels.length = 0;

    await registeredCommands.get('archlens.openFilesMap')?.();
    await vi.waitFor(() => {
      expect(openedPanels).toEqual(['panel']);
    });
  });

  it('opens the selected Systems row when Files also has a selection', async () => {
    const { activate } = await import('./extension');
    activate({
      subscriptions: [],
      extensionUri: { fsPath: '/ext', toString: () => '/ext' },
      extensionMode: 3,
      extension: { packageJSON: { version: '0.0.0' } },
      globalStorageUri: { fsPath: '/storage', toString: () => '/storage' },
    } as never);

    treeSelections.set('archlens.files', [
      { kind: 'file', path: '/repo/.archlens/blueprints/other/context.yaml', name: 'context.yaml' },
    ]);
    treeSelections.set('archlens.systems', [{ id: 'orders', path: blueprintPath, name: 'Orders' }]);
    openedPanels.length = 0;
    readPaths.length = 0;

    await registeredCommands.get('archlens.openSystemsMap')?.();
    await vi.waitFor(() => {
      expect(readPaths).toContain(blueprintPath);
    });
    expect(readPaths).not.toContain('/repo/.archlens/blueprints/other/context.yaml');
  });

  it('registers archlens.refresh and reloads the open map on refresh', async () => {
    const { activate } = await import('./extension');
    activate({
      subscriptions: [],
      extensionUri: { fsPath: '/ext', toString: () => '/ext' },
      extensionMode: 3,
      extension: { packageJSON: { version: '0.0.0' } },
      globalStorageUri: { fsPath: '/storage', toString: () => '/storage' },
    } as never);

    expect(registeredCommands.has('archlens.refresh')).toBe(true);
    await registeredCommands.get('archlens.openSystemsMap')?.();
    readPaths.length = 0;

    await registeredCommands.get('archlens.refresh')?.();
    await vi.waitFor(() => {
      expect(readPaths).toContain(blueprintPath);
    });
  });

  it('opens the YAML file in the editor when Edit schema is invoked on a Systems row', async () => {
    const { activate } = await import('./extension');
    activate({
      subscriptions: [],
      extensionUri: { fsPath: '/ext', toString: () => '/ext' },
      extensionMode: 3,
      extension: { packageJSON: { version: '0.0.0' } },
      globalStorageUri: { fsPath: '/storage', toString: () => '/storage' },
    } as never);

    shownTextPaths.length = 0;
    await registeredCommands.get('archlens.editSchema')?.({
      id: 'orders',
      path: blueprintPath,
      name: 'Orders',
    });
    await vi.waitFor(() => {
      expect(shownTextPaths).toContain(blueprintPath);
    });
  });
});
