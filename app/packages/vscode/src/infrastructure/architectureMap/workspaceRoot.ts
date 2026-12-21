import { normalizeEditorPath } from '../../features/editorPreview/copyConstants';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';

export function workspaceRootFor<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  blueprintPath: string
): string | undefined {
  const file = normalizeEditorPath(blueprintPath);
  const folders = api.workspace.workspaceFolders ?? [];
  const matches = folders
    .map(folder => folder.uri.fsPath)
    .filter(folder => {
      const root = normalizeEditorPath(folder);
      return file === root || file.startsWith(`${root}/`);
    })
    .sort((left, right) => right.length - left.length);
  if (matches[0]) return matches[0];
  if (api.storageUri?.fsPath) {
    const storageRoot = normalizeEditorPath(api.storageUri.fsPath);
    if (file === storageRoot || file.startsWith(`${storageRoot}/`)) {
      return folders[0]?.uri.fsPath;
    }
  }
  return undefined;
}
