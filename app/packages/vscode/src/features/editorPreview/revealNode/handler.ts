import {
  NO_ACTIVE_FILE_COPY,
  OUTSIDE_WORKSPACE_COPY,
  TRUST_COPY,
  isInsideEditorPath,
  sameEditorPath,
} from '../copyConstants';
import { chooseWorkspaceFolder, decideRevealNode } from '../navigation';
import type { EditorHost } from '../ports';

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
