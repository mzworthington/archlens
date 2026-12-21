import {
  NO_ACTIVE_FILE_COPY,
  OUTSIDE_WORKSPACE_COPY,
  TRUST_COPY,
  WRITE_FAILED_COPY,
  isInsideBlueprintsDir,
  isInsideEditorPath,
  readBlueprint,
  sameEditorPath,
} from './copyConstants';
import {
  chooseWorkspaceFolder,
  decideCopyMermaid,
  decideRevealNode,
  decideShowHotspots,
} from './navigation';
import type { EditorHost } from './ports';

export async function copyDiagram(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const visible = host.visibleSchema();
  const selectedPath = visible ? undefined : host.selectedPath();
  const selectedFile = selectedPath
    ? (await host.readSelectedFile()).find(file => sameEditorPath(file.path, selectedPath))
    : undefined;
  const selectedSchema = selectedFile ? readBlueprint(selectedFile)?.schema : undefined;
  const decision = decideCopyMermaid(visible ?? selectedSchema);
  switch (decision.kind) {
    case 'copy':
      await host.writeClipboard(decision.text);
      host.recordTelemetry?.('editor_export', { export_format: 'mermaid' });
      return;
    case 'empty':
      host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function deleteBlueprint(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  if (!selectedPath) return;

  const folders = host.workspaceFolders();
  const insideWorkspace = folders.some(folder => isInsideEditorPath(selectedPath, folder.path));
  if (!insideWorkspace) {
    host.showMessage(OUTSIDE_WORKSPACE_COPY);
    return;
  }
  if (!isInsideBlueprintsDir(selectedPath, host.blueprintsFolder())) return;
  if (!(await host.askDeleteBlueprint())) return;
  if ((await host.applyBlueprintWrite([{ path: selectedPath }])) === 'failed') {
    host.showMessage(WRITE_FAILED_COPY);
  }
}

export async function showHotspots(host: EditorHost): Promise<void> {
  const visible = host.visibleMap();
  if (!visible) return;
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const hasGitHistory = visible.hotspotsOn
    ? true
    : visible.workspaceRoot
      ? await host.hasGitHistory(visible.workspaceRoot)
      : false;
  const decision = decideShowHotspots({
    trusted: true,
    hasGitHistory,
    showing: visible.hotspotsOn,
  });

  switch (decision.kind) {
    case 'show':
      host.setHotspots(true);
      return;
    case 'hide':
      host.setHotspots(false);
      return;
    case 'no-git':
    case 'untrusted':
      host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function revealNodeInMap(host: EditorHost): Promise<void> {
  await revealFileInMap(host, 'command');
}

/** Move the open map to the node for the active editor without taking focus. */
export async function followActiveFile(host: EditorHost): Promise<void> {
  await revealFileInMap(host, 'follow');
}

async function revealFileInMap(host: EditorHost, mode: 'command' | 'follow'): Promise<void> {
  const quiet = mode === 'follow';
  if (quiet && !host.visibleMap()) return;
  if (!host.isTrusted()) {
    if (!quiet) host.showMessage(TRUST_COPY);
    return;
  }

  const targetPath = host.selectedPath() ?? host.hintPath();
  if (!targetPath) {
    if (!quiet) host.showMessage(NO_ACTIVE_FILE_COPY);
    return;
  }

  const folders = host.workspaceFolders();
  const choice = chooseWorkspaceFolder({
    folders: folders.map(folder => folder.path),
    hintPath: targetPath,
  });
  if (choice.kind !== 'folder') {
    if (!quiet) host.showMessage(OUTSIDE_WORKSPACE_COPY);
    return;
  }

  const workspaceRoot =
    folders.find(folder => sameEditorPath(folder.path, choice.path))?.path ?? choice.path;
  if (!isInsideEditorPath(targetPath, workspaceRoot)) {
    if (!quiet) host.showMessage(OUTSIDE_WORKSPACE_COPY);
    return;
  }
  const files = await host.listBlueprintFiles(workspaceRoot);
  const decision = decideRevealNode({ files, targetPath, workspaceRoot });

  switch (decision.kind) {
    case 'diagram':
      await host.showDiagram(decision.diagram, {
        focusEntityRef: decision.entityRef,
        ...(quiet ? { preserveFocus: true } : {}),
      });
      return;
    case 'not-found':
      if (!quiet) host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}
