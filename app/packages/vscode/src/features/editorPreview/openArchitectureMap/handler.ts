import { NO_WORKSPACE_COPY, TRUST_COPY, sameEditorPath } from '../copyConstants';
import { chooseWorkspaceFolder, decideOpenMap } from '../navigation';
import type { BlueprintFile, EditorHost } from '../ports';

export async function openArchitectureMap(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  if (!selectedPath && !host.selectedFolder() && host.workspaceFolders().length === 0) {
    host.showMessage(NO_WORKSPACE_COPY);
    return;
  }
  const files = selectedPath ? await host.readSelectedFile() : await filesForChosenFolder(host);
  if (!files) return;

  const decision = decideOpenMap({
    files,
    selectedPath,
    blueprintsFolder: host.blueprintsFolder(),
  });

  switch (decision.kind) {
    case 'diagram':
      await host.showDiagram(decision.diagram);
      host.recordTelemetry?.('editor_map_open', { map_source: mapSource(host, files) });
      return;
    case 'empty':
      host.showEmptyMap();
      host.recordTelemetry?.('editor_map_open', { map_source: 'empty' });
      return;
    case 'not-blueprint':
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function openBlueprintFile(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  if (!selectedPath) return;
  await host.showBlueprintFile(selectedPath);
  await openArchitectureMap(host);
}

async function filesForChosenFolder(
  host: EditorHost
): Promise<readonly BlueprintFile[] | undefined> {
  const selectedFolder = host.selectedFolder();
  if (selectedFolder) return host.listBlueprintFiles(selectedFolder);

  const folders = host.workspaceFolders();
  const choice = chooseWorkspaceFolder({
    folders: folders.map(folder => folder.path),
    hintPath: host.hintPath(),
  });
  switch (choice.kind) {
    case 'none':
      return [];
    case 'folder': {
      const original =
        folders.find(folder => sameEditorPath(folder.path, choice.path))?.path ?? choice.path;
      return host.listBlueprintFiles(original);
    }
    case 'pick': {
      const picked = await host.pickFolder(folders);
      if (!picked) return undefined;
      return host.listBlueprintFiles(picked);
    }
    default: {
      const unexpected: never = choice;
      return unexpected;
    }
  }
}

function mapSource(
  host: EditorHost,
  files: readonly BlueprintFile[]
): 'empty' | 'workspace' | 'generated' {
  if (files.length === 0) return 'empty';
  const storageRoot = host.blueprintsRoot?.('') ?? '';
  if (
    storageRoot !== '' &&
    files.some(file =>
      file.path.replaceAll('\\', '/').startsWith(storageRoot.replaceAll('\\', '/'))
    )
  ) {
    return 'generated';
  }
  return 'workspace';
}
