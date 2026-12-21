import path from 'node:path';
import {
  isInsideEditorPath,
  trimTrailingSlashes,
} from '../../features/editorPreview/copyConstants';
import type { BlueprintFile } from '../../features/editorPreview/ports';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';
import { configuredBlueprintsFolder } from './settings';

const blueprintCatalogs = new Map<string, readonly BlueprintFile[]>();

export function forgetBlueprintCatalog(): void {
  blueprintCatalogs.clear();
}

export function onBlueprintDiskChange(refresh: () => void): void {
  forgetBlueprintCatalog();
  refresh();
}

export async function readFile<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  uri: Uri
): Promise<BlueprintFile> {
  const bytes = await api.workspace.fs.readFile(uri);
  return { path: uri.fsPath, content: new TextDecoder().decode(bytes) };
}

export async function listBlueprintFiles<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  folderPath: string
): Promise<readonly BlueprintFile[]> {
  const catalogKey = trimTrailingSlashes(folderPath.replaceAll('\\', '/'));
  const cached = blueprintCatalogs.get(catalogKey);
  if (cached) {
    return cached;
  }
  const blueprintsFolder = configuredBlueprintsFolder(api);
  const walkRoot = blueprintWalkRoot(folderPath, blueprintsFolder);
  const yamlPaths = await collectYamlPaths(api, walkRoot);
  const insidePaths = yamlPaths.filter(filePath => isInsideEditorPath(filePath, folderPath));
  const workspaceFiles = await Promise.all(
    insidePaths.map(filePath => readFile(api, api.Uri.file(filePath)))
  );
  blueprintCatalogs.set(catalogKey, workspaceFiles);
  return workspaceFiles;
}

function blueprintWalkRoot(folderPath: string, blueprintsFolder: string): string {
  const normalized = folderPath.replaceAll('\\', '/').replace(/\/+$/, '');
  const folder = blueprintsFolder.replaceAll('\\', '/').replace(/\/+$/, '');
  if (normalized === folder || normalized.endsWith(`/${folder}`)) return folderPath;
  return path.join(folderPath, blueprintsFolder);
}

async function collectYamlPaths<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  directory: string
): Promise<string[]> {
  let entries: readonly (readonly [string, number])[];
  try {
    entries = await api.workspace.fs.readDirectory(api.Uri.file(directory));
  } catch {
    return [];
  }
  const yamlPaths: string[] = [];
  for (const [name, type] of entries) {
    const childPath = path.join(directory, name);
    if ((type & api.FileType.Directory) !== 0) {
      yamlPaths.push(...(await collectYamlPaths(api, childPath)));
      continue;
    }
    if ((type & api.FileType.File) !== 0 && isYamlBlueprint(childPath)) {
      yamlPaths.push(childPath);
    }
  }
  return yamlPaths;
}

function isYamlBlueprint(filePath: string): boolean {
  return filePath.endsWith('.yaml') || filePath.endsWith('.yml');
}
