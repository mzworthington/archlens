import {
  OUTSIDE_WORKSPACE_COPY,
  TRUST_COPY,
  WRITE_FAILED_COPY,
  isInsideBlueprintsDir,
  isInsideEditorPath,
} from '../copyConstants';
import type { EditorHost } from '../ports';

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
