import {
  DELETE_DIAGRAM_CONFIRM,
  DELETE_DIAGRAM_DETAIL,
  DELETE_DIAGRAM_TITLE,
  isYamlPath,
} from '../features/editorPreview/copyConstants';
import type {
  BlueprintDocument,
  BlueprintFile,
  EditorHost,
  WorkspaceFolder,
} from '../features/editorPreview/ports';
import { hasUnsavedBlueprint } from '../features/editorPreview/workspaceScan';
import { readVisibleDiagram, setSessionHotspots } from './diagramSession';
import type { FileUri, OpenDocument, VsCodeHostLike } from './vscodeTypes';
import {
  configuredBlueprintsFolder,
  configuredForensicsSettings,
  listBlueprintFiles,
  panelPainters,
  forgetBlueprintCatalog,
  postMapBusy,
  readFile,
  showDiagram,
  showEmptyMap,
} from './webviewPanelAdapter';
import {
  askDiagramName,
  askGenerateInterest,
  askScanGlob,
  askScanScope,
  hasGitHistory,
  listSourceFiles,
  readGitignore,
  scanFolder,
  showReview,
} from './workspacePrompts';

export interface VsCodeLike<
  Uri extends FileUri = FileUri,
  Document extends OpenDocument<Uri> = OpenDocument<Uri>,
> extends VsCodeHostLike<Uri, Document> {
  workspace: VsCodeHostLike<Uri, Document>['workspace'] & {
    fs: VsCodeHostLike<Uri, Document>['workspace']['fs'] & {
      writeFile(uri: Uri, content: Uint8Array): Thenable<void>;
    };
  };
}

export async function createEditorHost<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  resource?: Uri,
  options?: {
    onBlueprintsChanged?: () => void;
    recordTelemetry?: (name: string, properties?: Record<string, unknown>) => void;
  }
): Promise<EditorHost> {
  const selection = api.workspace.isTrusted ? await describeResource(api, resource) : {};

  return {
    isTrusted: () => api.workspace.isTrusted,
    generateEnabled: () => true,
    recordTelemetry: options?.recordTelemetry,
    forensicsSettings: () => configuredForensicsSettings(api),
    selectedPath: () => selection.filePath,
    listPath: () => (resource ? selection.filePath : undefined),
    selectedFolder: () => selection.folderPath,
    hintPath: () => selection.hintPath,
    workspaceFolders: () => workspaceFolders(api),
    pickFolder: folders => pickFolder(api, folders),
    readSelectedFile: () => readSelected(api, selection.filePath),
    listBlueprintFiles: folderPath => listBlueprintFiles(api, folderPath),
    blueprintsFolder: () => configuredBlueprintsFolder(api),
    blueprintsRoot: workspaceRoot => workspaceRoot,
    showMessage: message => {
      void api.window.showInformationMessage(message, {});
    },
    showDiagram: (diagram, diagramOptions) => showDiagram(api, diagram, diagramOptions),
    showBlueprintFile: async filePath => {
      const document = await api.workspace.openTextDocument(api.Uri.file(filePath));
      await api.window.showTextDocument(document, api.ViewColumn.One);
    },
    showEmptyMap: () => showEmptyMap(api),
    askDiagramName: () => askDiagramName(api),
    askGenerateInterest: () => askGenerateInterest(api),
    openDiscussion: async url => {
      await api.env.openExternal(api.Uri.parse(url));
    },
    visibleSchema: () => readVisibleDiagram()?.schema,
    writeClipboard: async text => {
      await api.env.clipboard.writeText(text);
    },
    visibleMap: () => {
      const visible = readVisibleDiagram();
      if (!visible) return undefined;
      return {
        hotspotsOn: visible.hotspotsOn,
        ...(visible.workspaceRoot ? { workspaceRoot: visible.workspaceRoot } : {}),
      };
    },
    hasGitHistory: root => hasGitHistory(api, root),
    setHotspots: on => {
      const visible = readVisibleDiagram();
      if (!visible) return;
      setSessionHotspots(visible.id, on);
      panelPainters.get(visible.id)?.();
    },
    listSourceFiles: (root, glob) => listSourceFiles(api, root, glob),
    readSource: async filePath => {
      try {
        return (await readFile(api, api.Uri.file(filePath))).content;
      } catch {
        return null;
      }
    },
    readGitignore: root => readGitignore(api, root),
    askScanScope: found => askScanScope(api, found),
    askScanGlob: () => askScanGlob(api),
    scanFolder: root => scanFolder(api, root),
    unsavedBlueprint: () =>
      hasUnsavedBlueprint(
        (api.workspace.textDocuments ?? []).map(document => ({
          path: document.uri.fsPath,
          dirty: document.isDirty,
          content: document.getText(),
        })),
        {
          roots: workspaceFolders(api).map(folder => folder.path),
          blueprintsFolder: configuredBlueprintsFolder(api),
        }
      ),
    showReview: rows => showReview(api, rows),
    withProgress: async (title, task) => {
      postMapBusy(api, true);
      try {
        return await Promise.resolve(
          api.window.withProgress({ title, cancellable: false }, () => task())
        );
      } finally {
        postMapBusy(api, false);
      }
    },
    applyBlueprintWrite: async documents => {
      const result = await applyBlueprintWrite(api, documents);
      if (result === 'written') {
        options?.onBlueprintsChanged?.();
      }
      return result;
    },
    askDeleteBlueprint: async () => {
      const choice = await api.window.showInformationMessage(
        DELETE_DIAGRAM_TITLE,
        { modal: true, detail: DELETE_DIAGRAM_DETAIL },
        DELETE_DIAGRAM_CONFIRM
      );
      return choice === DELETE_DIAGRAM_CONFIRM;
    },
  };
}

async function describeResource<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  resource: Uri | undefined
): Promise<{ filePath?: string; folderPath?: string; hintPath?: string }> {
  const target = resource ?? activeEditorUri(api);
  if (!target || typeof target.fsPath !== 'string' || target.fsPath.length === 0) return {};
  if (!resource && isYamlPath(target.fsPath)) return { filePath: target.fsPath };
  if (!resource) return { hintPath: target.fsPath };
  const uri = target.fsPath ? api.Uri.file(target.fsPath) : target;
  const stat = await api.workspace.fs.stat(uri);
  if ((stat.type & api.FileType.Directory) !== 0) {
    return { folderPath: target.fsPath };
  }
  return { filePath: target.fsPath };
}

function activeEditorUri<Uri extends FileUri>(api: VsCodeLike<Uri>): Uri | undefined {
  return api.window.activeTextEditor?.document.uri;
}

function workspaceFolders<Uri extends FileUri>(api: VsCodeLike<Uri>): WorkspaceFolder[] {
  return (api.workspace.workspaceFolders ?? []).map(folder => ({
    name: folder.name,
    path: folder.uri.fsPath,
  }));
}

async function pickFolder<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  folders: readonly WorkspaceFolder[]
): Promise<string | undefined> {
  const picked = await api.window.showQuickPick(
    folders.map(folder => ({
      label: folder.name,
      description: folder.path,
      path: folder.path,
    })),
    { title: 'Choose a folder' }
  );
  return picked?.path;
}

async function readSelected<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string | undefined
): Promise<readonly BlueprintFile[]> {
  if (!filePath) return [];
  return [await readFile(api, api.Uri.file(filePath))];
}

async function applyBlueprintWrite<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  documents: readonly BlueprintDocument[]
): Promise<'written' | 'failed'> {
  const originals: { path: string; bytes?: Uint8Array }[] = [];
  try {
    for (const document of documents) {
      originals.push({ path: document.path, bytes: await readBytes(api, document.path) });
    }
    for (const document of documents) {
      await writeBlueprintDocument(api, document);
    }
    forgetBlueprintCatalog();
    return 'written';
  } catch {
    for (const original of originals) {
      await restoreBlueprintDocument(api, original.path, original.bytes);
    }
    return 'failed';
  }
}

async function readBytes<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string
): Promise<Uint8Array | undefined> {
  try {
    return await api.workspace.fs.readFile(api.Uri.file(filePath));
  } catch {
    return undefined;
  }
}

async function writeBlueprintDocument<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  document: BlueprintDocument
): Promise<void> {
  const uri = api.Uri.file(document.path);
  if (document.content === undefined) {
    await api.workspace.fs.delete(uri);
    return;
  }
  await ensureParentDirectory(api, document.path);
  await api.workspace.fs.writeFile(uri, new TextEncoder().encode(document.content));
}

async function restoreBlueprintDocument<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string,
  bytes: Uint8Array | undefined
): Promise<void> {
  try {
    if (bytes === undefined) {
      await api.workspace.fs.delete(api.Uri.file(filePath));
      return;
    }
    await api.workspace.fs.writeFile(api.Uri.file(filePath), bytes);
  } catch {
    return;
  }
}

async function ensureParentDirectory<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string
): Promise<void> {
  const parent = filePath.replace(/[/\\][^/\\]+$/, '');
  if (!parent || parent === filePath) return;
  try {
    const stat = await api.workspace.fs.stat(api.Uri.file(parent));
    if ((stat.type & api.FileType.Directory) !== 0) return;
  } catch {
    await api.workspace.fs.createDirectory(api.Uri.file(parent));
  }
}
