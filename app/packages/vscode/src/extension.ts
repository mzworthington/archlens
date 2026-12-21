import { randomBytes } from 'node:crypto';
import path from 'node:path';
import * as vscode from 'vscode';
import {
  copyDiagram,
  createChild,
  deleteBlueprint,
  followActiveFile,
  generateFromWorkspace,
  newDiagram,
  openArchitectureMap,
  openBlueprintFile,
  revealNodeInMap,
} from './features/editorPreview';
import { watchBlueprintProblems } from './infrastructure/blueprintDiagnostics';
import { findBlueprintUris, SystemsTreeProvider } from './infrastructure/blueprintsTree';
import { FilesTreeProvider } from './infrastructure/filesTree';
import { listSelectionResource } from './infrastructure/listSelection';
import { snapEditorTrees } from './infrastructure/snapEditorTrees';
import { clearGeneratedDiagrams } from './infrastructure/clearGeneratedDiagrams';
import { currentMapScope, subscribeMapScope } from './infrastructure/mapScope';
import { openArchLensSettings } from './infrastructure/openArchLensSettings';
import { createEditorHost, type VsCodeLike } from './infrastructure/vscodeHost';
import {
  createHostTelemetry,
  editorHostName,
  listingChannelFromPath,
  type HostTelemetry,
} from './infrastructure/hostTelemetry';
import {
  createPostHogEditorClient,
  resolveEditorPostHogToken,
} from './infrastructure/posthogEditorClient';
import {
  bindTraceLensView,
  bindWorkspaceDisplayView,
  publishEditorTheme,
  setTraceLensOpenListener,
  TRACE_LENS_VIEW_ID,
  WORKSPACE_DISPLAY_VIEW_ID,
} from './infrastructure/traceLensView';
import {
  CLEAR_GENERATED_CONFIRM,
  CLEAR_GENERATED_DETAIL,
  CLEAR_GENERATED_TITLE,
  DEFAULT_BLUEPRINTS_FOLDER,
  safeBlueprintsFolder,
} from './features/editorPreview/copyConstants';
import type { MapColorTheme } from './features/editorPreview/renderMap';
import {
  forgetBlueprintCatalog,
  onBlueprintDiskChange,
  reloadOpenArchitectureMap,
} from './infrastructure/architectureMap';
import { readVisibleDiagram } from './infrastructure/diagramSession';

function vscodeApi(
  extensionUri: vscode.Uri,
  storageUri?: vscode.Uri
): VsCodeLike<vscode.Uri, vscode.TextDocument> {
  return {
    FileType: vscode.FileType,
    ViewColumn: {
      Active: vscode.ViewColumn.Active,
      Beside: vscode.ViewColumn.Beside,
      One: vscode.ViewColumn.One,
    },
    Uri: {
      file: filePath => vscode.Uri.file(filePath),
      parse: value => vscode.Uri.parse(value),
    },
    workspace: {
      get isTrusted() {
        return vscode.workspace.isTrusted;
      },
      get workspaceFolders() {
        return vscode.workspace.workspaceFolders;
      },
      getConfiguration: section => vscode.workspace.getConfiguration(section),
      findFiles: pattern =>
        vscode.workspace.findFiles(new vscode.RelativePattern(pattern.base, pattern.pattern)),
      fs: vscode.workspace.fs,
      openTextDocument: uri => vscode.workspace.openTextDocument(uri),
      onDidSaveTextDocument: listener => vscode.workspace.onDidSaveTextDocument(listener),
      applyTextDocument: async (uri, content) => {
        const document = await vscode.workspace.openTextDocument(uri);
        const edit = new vscode.WorkspaceEdit();
        edit.replace(
          uri,
          new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)),
          content
        );
        await vscode.workspace.applyEdit(edit);
      },
      saveTextDocument: async uri => {
        const document = await vscode.workspace.openTextDocument(uri);
        return document.save();
      },
      get textDocuments() {
        return vscode.workspace.textDocuments;
      },
    },
    window: {
      showInformationMessage: (message, options, ...items) =>
        vscode.window.showInformationMessage(message, options, ...items),
      showQuickPick: (items, options) => vscode.window.showQuickPick(items, options),
      showInputBox: options => vscode.window.showInputBox(options),
      withProgress: (options, task) =>
        vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: options.title,
            cancellable: options.cancellable,
          },
          (_progress, token) => task(token)
        ),
      get activeTextEditor() {
        return vscode.window.activeTextEditor;
      },
      showTextDocument: (document, column) => vscode.window.showTextDocument(document, column),
      createWebviewPanel: (viewType, title, column, options) =>
        vscode.window.createWebviewPanel(viewType, title, column, options),
    },
    env: {
      openExternal: uri => vscode.env.openExternal(uri),
      clipboard: {
        writeText: value => vscode.env.clipboard.writeText(value),
      },
    },
    extensionUri,
    storageUri,
  };
}

function configuredEditorTheme(): MapColorTheme {
  const configured = vscode.workspace.getConfiguration('archlens').get<string>('theme', 'light');
  if (configured === 'dark' || configured === 'light' || configured === 'system') return configured;
  return 'light';
}

function editorAppearance(): MapColorTheme {
  const configured = configuredEditorTheme();
  if (configured !== 'system') return configured;
  const kind = vscode.window.activeColorTheme.kind;
  return kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast
    ? 'dark'
    : 'light';
}

let activeTelemetry: HostTelemetry | undefined;

function telemetrySettingEnabled(): boolean {
  return vscode.workspace.getConfiguration('archlens').get<boolean>('telemetry.enabled', false);
}

function anonymousTelemetryId(context: vscode.ExtensionContext): string {
  const existing = context.globalState.get<string>('archlens.telemetry.anonymousId');
  if (existing) return existing;
  const created = randomBytes(16).toString('hex');
  void context.globalState.update('archlens.telemetry.anonymousId', created);
  return created;
}

export function activate(context: vscode.ExtensionContext): void {
  const storageUri = context.storageUri ?? context.globalStorageUri;
  const telemetry = createHostTelemetry({
    settingEnabled: telemetrySettingEnabled,
    hostTelemetryEnabled: () => vscode.env.isTelemetryEnabled,
    token: () => process.env.POSTHOG_TOKEN,
    workspaceTrusted: () => vscode.workspace.isTrusted,
    loadClient: async () => {
      const token = resolveEditorPostHogToken(process.env.POSTHOG_TOKEN);
      if (!token) return undefined;
      return createPostHogEditorClient({
        token,
        host: process.env.POSTHOG_HOST?.trim() || undefined,
      });
    },
    host: editorHostName(vscode.env.appName),
    extensionVersion: String(context.extension.packageJSON.version ?? ''),
    listingChannel: listingChannelFromPath({
      extensionPath: context.extensionUri.fsPath,
      extensionMode: context.extensionMode,
    }),
    distinctId: () => anonymousTelemetryId(context),
  });
  activeTelemetry = telemetry;
  const record = (name: string, properties?: Record<string, unknown>) => {
    void telemetry.record(name, properties);
  };
  setTraceLensOpenListener(() => {
    record('editor_tracelens_open');
  });
  record('editor_activate');
  const problems = vscode.languages.createDiagnosticCollection('archlens');
  const systemsTree = new SystemsTreeProvider(storageUri);
  const systemsView = vscode.window.createTreeView('archlens.systems', {
    treeDataProvider: systemsTree,
  });
  const filesTree = new FilesTreeProvider(storageUri);
  const filesView = vscode.window.createTreeView('archlens.files', {
    treeDataProvider: filesTree,
  });
  const snapTrees = () => {
    const scope = currentMapScope();
    if (!scope) return;
    void snapEditorTrees({
      systemsView,
      systemsTree,
      filesView,
      filesTree,
      filesVisible: filesView.visible,
      scope,
    });
  };
  const refreshTrees = () => {
    systemsTree.refresh();
    filesTree.refresh();
    snapTrees();
  };
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleTreeRefresh = () => {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      refreshTrees();
    }, 150);
  };
  const yamlWatcher = vscode.workspace.createFileSystemWatcher('**/*.{yaml,yml}');
  const onYamlChange = () => onBlueprintDiskChange(scheduleTreeRefresh);
  yamlWatcher.onDidCreate(onYamlChange);
  yamlWatcher.onDidDelete(onYamlChange);
  yamlWatcher.onDidChange(onYamlChange);
  const refreshDisposable = {
    dispose: () => {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = undefined;
      }
    },
  };
  const pushTheme = () => publishEditorTheme(editorAppearance());
  const configWatcher = vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('archlens.theme')) pushTheme();
    if (event.affectsConfiguration('archlens.blueprintsFolder')) {
      refreshTrees();
    }
    if (event.affectsConfiguration('archlens.telemetry.enabled')) {
      if (telemetrySettingEnabled()) {
        record('editor_consent', { consent: 'granted' });
      } else {
        void telemetry.stop();
      }
    }
  });
  const hostTelemetryWatcher = vscode.env.onDidChangeTelemetryEnabled(enabled => {
    if (!enabled) void telemetry.stop();
  });
  const themeWatcher = vscode.window.onDidChangeActiveColorTheme(() => {
    if (configuredEditorTheme() === 'system') pushTheme();
  });
  context.subscriptions.push(
    problems,
    systemsTree,
    filesTree,
    yamlWatcher,
    refreshDisposable,
    configWatcher,
    hostTelemetryWatcher,
    themeWatcher,
    {
      dispose: () => {
        setTraceLensOpenListener(undefined);
        void telemetry.stop();
      },
    },
    systemsView,
    filesView,
    systemsView.onDidChangeVisibility(event => {
      if (event.visible) snapTrees();
    }),
    filesView.onDidChangeVisibility(event => {
      if (event.visible) snapTrees();
    }),
    { dispose: subscribeMapScope(() => snapTrees()) },
    watchBlueprintProblems<vscode.Uri>({
      isTrusted: () => vscode.workspace.isTrusted,
      onDidOpenTextDocument: listener =>
        vscode.workspace.onDidOpenTextDocument(document => {
          listener(document);
        }),
      onDidSaveTextDocument: listener =>
        vscode.workspace.onDidSaveTextDocument(document => {
          listener(document);
        }),
      collection: {
        set: (uri, items) => {
          problems.set(
            uri,
            items.map(
              item =>
                new vscode.Diagnostic(
                  new vscode.Range(item.line, 0, item.line, 0),
                  item.message,
                  vscode.DiagnosticSeverity.Warning
                )
            )
          );
        },
        delete: uri => {
          problems.delete(uri);
        },
        clear: () => {
          problems.clear();
        },
        dispose: () => {
          problems.dispose();
        },
      },
    }),
    vscode.commands.registerCommand('archlens.openArchitectureMap', (resource?: unknown) => {
      record('editor_command', { command: 'openArchitectureMap' });
      void run(
        context.extensionUri,
        storageUri,
        () => openArchitectureMap,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.openFilesMap', () => {
      record('editor_command', { command: 'openArchitectureMap' });
      void run(
        context.extensionUri,
        storageUri,
        () => openArchitectureMap,
        toResourceUri(filesView.selection[0]),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.openSystemsMap', () => {
      record('editor_command', { command: 'openArchitectureMap' });
      void run(
        context.extensionUri,
        storageUri,
        () => openArchitectureMap,
        toResourceUri(systemsView.selection[0]),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.openBlueprintFile', (resource?: unknown) => {
      record('editor_command', { command: 'openBlueprintFile' });
      void run(
        context.extensionUri,
        storageUri,
        () => openBlueprintFile,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.editSchema', (resource?: unknown) => {
      record('editor_command', { command: 'editSchema' });
      void run(
        context.extensionUri,
        storageUri,
        () => openBlueprintFile,
        toResourceUri(resource ?? systemsView.selection[0]),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand(
      'archlens.newDiagram',
      (resource?: unknown, selected?: unknown) => {
        record('editor_command', { command: 'newDiagram' });
        void run(
          context.extensionUri,
          storageUri,
          () => newDiagram,
          toResourceUri(
            listSelectionResource(resource, selected, [
              systemsView.selection[0],
              filesView.selection[0],
            ])
          ),
          refreshTrees,
          record
        );
      }
    ),
    vscode.commands.registerCommand('archlens.generateFromWorkspace', (resource?: unknown) => {
      record('editor_command', { command: 'generateFromWorkspace' });
      void run(
        context.extensionUri,
        storageUri,
        () => generateFromWorkspace,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.copyDiagram', (resource?: unknown) => {
      record('editor_command', { command: 'copyDiagram' });
      void run(
        context.extensionUri,
        storageUri,
        () => copyDiagram,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.revealNodeInMap', (resource?: unknown) => {
      record('editor_command', { command: 'revealNodeInMap' });
      void run(
        context.extensionUri,
        storageUri,
        () => revealNodeInMap,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.createChild', (resource?: unknown) => {
      record('editor_command', { command: 'createChild' });
      void run(
        context.extensionUri,
        storageUri,
        () => createChild,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.deleteBlueprint', (resource?: unknown) => {
      record('editor_command', { command: 'deleteBlueprint' });
      void run(
        context.extensionUri,
        storageUri,
        () => deleteBlueprint,
        toResourceUri(resource),
        refreshTrees,
        record
      );
    }),
    vscode.commands.registerCommand('archlens.openSettings', () => {
      record('editor_command', { command: 'openSettings' });
      void openArchLensSettings((command, query) => vscode.commands.executeCommand(command, query));
    }),
    vscode.commands.registerCommand('archlens.refresh', () => {
      record('editor_command', { command: 'refresh' });
      forgetBlueprintCatalog();
      refreshTrees();
      void reloadOpenArchitectureMap(vscodeApi(context.extensionUri, storageUri));
    }),
    vscode.commands.registerCommand('archlens.clearGeneratedDiagrams', async () => {
      record('editor_command', { command: 'clearGeneratedDiagrams' });
      const storage = context.storageUri ?? context.globalStorageUri;
      const files = (await findBlueprintUris()).map(uri => uri.fsPath);
      const blueprintsFolder = safeBlueprintsFolder(
        vscode.workspace
          .getConfiguration('archlens')
          .get('blueprintsFolder', DEFAULT_BLUEPRINTS_FOLDER)
      );
      return clearGeneratedDiagrams({
        files,
        blueprintsFolder,
        readFile: async filePath =>
          new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.file(filePath))),
        confirm: async () => {
          const choice = await vscode.window.showWarningMessage(
            CLEAR_GENERATED_TITLE,
            { modal: true, detail: CLEAR_GENERATED_DETAIL },
            CLEAR_GENERATED_CONFIRM
          );
          return choice === CLEAR_GENERATED_CONFIRM;
        },
        deleteFile: async filePath => {
          await vscode.workspace.fs.delete(vscode.Uri.file(filePath));
        },
        forgetCatalog: () => {
          forgetBlueprintCatalog();
          refreshTrees();
        },
        clearProblems: () => problems.clear(),
        reloadMap: () => reloadOpenArchitectureMap(vscodeApi(context.extensionUri, storage)),
      });
    }),
    vscode.window.onDidChangeActiveTextEditor(editor => {
      if (!readVisibleDiagram()) return;
      const uri = editor?.document.uri;
      if (!uri || uri.scheme !== 'file') return;
      void run(context.extensionUri, storageUri, () => followActiveFile, uri, refreshTrees, record);
    }),
    registerSidebarView(context, TRACE_LENS_VIEW_ID, bindTraceLensView),
    registerSidebarView(context, WORKSPACE_DISPLAY_VIEW_ID, bindWorkspaceDisplayView)
  );
}

function registerSidebarView(
  context: vscode.ExtensionContext,
  viewId: string,
  bind: (input: {
    webview: {
      html: string;
      cspSource?: string;
      postMessage(message: unknown): void;
      asWebviewUri(uri: { fsPath: string }): { toString(): string };
      onDidReceiveMessage(listener: (message: unknown) => void): void;
      onDidDispose(listener: () => void): void;
    };
    extensionFsPath: string;
    theme: 'light' | 'dark' | 'system';
    nonce: string;
  }) => void
): vscode.Disposable {
  return vscode.window.registerWebviewViewProvider(
    viewId,
    {
      resolveWebviewView(webviewView) {
        const disposables: vscode.Disposable[] = [];
        const disposeAll = () => {
          while (disposables.length > 0) {
            disposables.pop()?.dispose();
          }
        };
        const media = vscode.Uri.file(path.join(context.extensionUri.fsPath, 'media'));
        webviewView.webview.options = {
          enableScripts: true,
          localResourceRoots: [media],
        };
        const configured = vscode.workspace
          .getConfiguration('archlens')
          .get<string>('theme', 'light');
        const theme = configured === 'system' || configured === 'dark' ? configured : 'light';
        bind({
          webview: {
            get html() {
              return webviewView.webview.html;
            },
            set html(value: string) {
              webviewView.webview.html = value;
            },
            get cspSource() {
              return webviewView.webview.cspSource;
            },
            postMessage(message: unknown) {
              void webviewView.webview.postMessage(message);
            },
            asWebviewUri(uri: { fsPath: string }) {
              return webviewView.webview.asWebviewUri(vscode.Uri.file(uri.fsPath));
            },
            onDidReceiveMessage(listener: (message: unknown) => void) {
              disposables.push(webviewView.webview.onDidReceiveMessage(listener));
            },
            onDidDispose(listener: () => void) {
              disposables.push(
                webviewView.onDidDispose(() => {
                  listener();
                  disposeAll();
                })
              );
            },
          },
          extensionFsPath: context.extensionUri.fsPath,
          theme,
          nonce: randomBytes(16).toString('hex'),
        });
      },
    },
    { webviewOptions: { retainContextWhenHidden: true } }
  );
}

function toResourceUri(resource: unknown): vscode.Uri | undefined {
  if (!resource) return undefined;
  if (resource instanceof vscode.Uri) return resource;
  if (typeof resource === 'string') return vscode.Uri.file(resource);
  if (typeof resource === 'object') {
    const candidate = resource as { fsPath?: unknown; path?: unknown; scheme?: unknown };
    if (typeof candidate.fsPath === 'string' && candidate.fsPath.length > 0) {
      return vscode.Uri.file(candidate.fsPath);
    }
    if (typeof candidate.path === 'string' && candidate.path.length > 0) {
      return vscode.Uri.file(candidate.path);
    }
  }
  return undefined;
}

async function run(
  extensionUri: vscode.Uri,
  storageUri: vscode.Uri | undefined,
  command: () => (host: Awaited<ReturnType<typeof createEditorHost>>) => Promise<void>,
  resource: vscode.Uri | undefined,
  onBlueprintsChanged: () => void,
  recordTelemetry?: (name: string, properties?: Record<string, unknown>) => void
): Promise<void> {
  try {
    const host = await createEditorHost(vscodeApi(extensionUri, storageUri), resource, {
      onBlueprintsChanged,
      recordTelemetry,
    });
    await command()(host);
  } catch (error) {
    recordTelemetry?.('editor_error', { failure_class: 'command' });
    const message = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(message);
  }
}

export function deactivate(): void {
  void activeTelemetry?.stop();
  activeTelemetry = undefined;
}
