import * as vscode from 'vscode';
import {
  copyDiagram,
  followActiveFile,
  generateFromWorkspace,
  openArchitectureMap,
  revealNodeInMap,
} from './features/editorPreview';
import { watchBlueprintProblems } from './infrastructure/blueprintDiagnostics';
import { SystemsTreeProvider } from './infrastructure/blueprintsTree';
import { createEditorHost, type VsCodeLike } from './infrastructure/vscodeHost';
import { onBlueprintDiskChange } from './infrastructure/webviewPanelAdapter';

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

export function activate(context: vscode.ExtensionContext): void {
  const storageUri = context.storageUri ?? context.globalStorageUri;
  const problems = vscode.languages.createDiagnosticCollection('archlens');
  const systemsTree = new SystemsTreeProvider(storageUri);
  const refreshTrees = () => {
    systemsTree.refresh();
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
  const configWatcher = vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('archlens.blueprintsFolder')) {
      refreshTrees();
    }
  });
  context.subscriptions.push(
    problems,
    systemsTree,
    yamlWatcher,
    refreshDisposable,
    configWatcher,
    vscode.window.registerTreeDataProvider('archlens.systems', systemsTree),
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
      void run(
        context.extensionUri,
        storageUri,
        () => openArchitectureMap,
        toResourceUri(resource),
        refreshTrees
      );
    }),
    vscode.commands.registerCommand('archlens.generateFromWorkspace', (resource?: unknown) => {
      void run(
        context.extensionUri,
        storageUri,
        () => generateFromWorkspace,
        toResourceUri(resource),
        refreshTrees
      );
    }),
    vscode.commands.registerCommand('archlens.copyDiagram', () => {
      void run(context.extensionUri, storageUri, () => copyDiagram, undefined, refreshTrees);
    }),
    vscode.commands.registerCommand('archlens.revealNodeInMap', (resource?: unknown) => {
      void run(
        context.extensionUri,
        storageUri,
        () => revealNodeInMap,
        toResourceUri(resource),
        refreshTrees
      );
    }),
    vscode.window.onDidChangeActiveTextEditor(editor => {
      const uri = editor?.document.uri;
      if (!uri || uri.scheme !== 'file') return;
      void run(context.extensionUri, storageUri, () => followActiveFile, uri, refreshTrees);
    })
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
  onBlueprintsChanged: () => void
): Promise<void> {
  try {
    const host = await createEditorHost(vscodeApi(extensionUri, storageUri), resource, {
      onBlueprintsChanged,
    });
    await command()(host);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(message);
  }
}

export function deactivate(): void {}
