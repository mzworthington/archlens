import path from 'node:path';
import { parseSchemaFromYaml, type SystemSchema } from '@archlens/core';
import {
  blueprintRelativeKey,
  isInsideEditorPath,
  normalizeEditorPath,
  readableBlueprint,
  sameEditorPath,
} from '../../features/editorPreview/copyConstants';
import type { BlueprintDocument, ReviewRow } from '../../features/editorPreview/ports';
import { setSessionSchema } from '../diagramSession';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';
import { showReview } from '../workspacePrompts';
import { forgetBlueprintCatalog, listBlueprintFiles } from './catalog';
import { configuredBlueprintsFolder } from './settings';
import { workspaceRootFor } from './workspaceRoot';

export function schemaFrom(content: string): SystemSchema | undefined {
  try {
    return parseSchemaFromYaml(readableBlueprint(content));
  } catch {
    return undefined;
  }
}

export async function openWorkspaceSourceFile<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  workspaceRoot: string | undefined,
  filepath: string
): Promise<boolean> {
  if (!workspaceRoot || !api.workspace.isTrusted) return false;
  const clean = filepath.trim();
  if (!clean) return false;
  const resolved = path.isAbsolute(clean)
    ? path.resolve(clean)
    : path.resolve(workspaceRoot, clean);
  if (!isInsideEditorPath(resolved, workspaceRoot)) return false;
  try {
    const uri = api.Uri.file(resolved);
    const stat = await api.workspace.fs.stat(uri);
    if ((stat.type & api.FileType.File) === 0) return false;
    const document = await api.workspace.openTextDocument(uri);
    await api.window.showTextDocument(document, api.ViewColumn.One);
    return true;
  } catch {
    return false;
  }
}

function resolveBlueprintWritePath(
  filePath: string,
  workspaceRoot: string,
  blueprintsFolder: string
): string {
  const normalized = filePath.replaceAll('\\', '/');
  if (isInsideEditorPath(normalized, workspaceRoot)) return normalized;
  const root = normalizeEditorPath(workspaceRoot);
  if (!normalized.includes('/')) return `${root}/${blueprintsFolder}/${normalized}`;
  return `${root}/${normalized}`;
}

export async function writeWorkspaceBlueprint<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string,
  yaml: string,
  shownPath?: string
): Promise<boolean> {
  if (!api.workspace.isTrusted) return false;
  const writeFile = api.workspace.fs.writeFile;
  if (!writeFile) return false;
  const workspaceRoot =
    (shownPath ? workspaceRootFor(api, shownPath) : workspaceRootFor(api, filePath)) ??
    api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return false;
  const targetPath = resolveBlueprintWritePath(
    filePath,
    workspaceRoot,
    configuredBlueprintsFolder(api)
  );
  if (!isInsideEditorPath(targetPath, workspaceRoot)) return false;
  const parent = targetPath.replace(/[/\\][^/\\]+$/, '');
  try {
    await api.workspace.fs.stat(api.Uri.file(parent));
  } catch {
    await api.workspace.fs.createDirectory(api.Uri.file(parent));
  }
  await writeFile(api.Uri.file(targetPath), new TextEncoder().encode(yaml));
  forgetBlueprintCatalog();
  return true;
}

export async function writeReviewedBlueprints<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  files: readonly { path: string; yaml: string }[],
  shownPath?: string
): Promise<boolean> {
  if (!api.workspace.isTrusted || files.length === 0) return false;
  const writeFile = api.workspace.fs.writeFile;
  if (!writeFile) return false;
  const workspaceRoot =
    (shownPath ? workspaceRootFor(api, shownPath) : workspaceRootFor(api, files[0]?.path ?? '')) ??
    api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return false;
  const blueprintsFolder = configuredBlueprintsFolder(api);
  const documents: BlueprintDocument[] = [];
  const rows: ReviewRow[] = [];
  for (const file of files) {
    const targetPath = resolveBlueprintWritePath(file.path, workspaceRoot, blueprintsFolder);
    if (!isInsideEditorPath(targetPath, workspaceRoot)) continue;
    let prior: string | undefined;
    try {
      prior = new TextDecoder().decode(await api.workspace.fs.readFile(api.Uri.file(targetPath)));
    } catch {
      prior = undefined;
    }
    documents.push({ path: targetPath, content: file.yaml });
    rows.push({
      status: prior === undefined ? 'Added' : 'Changed',
      name: blueprintRelativeKey(targetPath, blueprintsFolder),
    });
  }
  if (documents.length === 0) return false;
  if ((await showReview(api, rows)) !== 'write') return false;
  for (const document of documents) {
    if (document.content === undefined) continue;
    const parent = document.path.replace(/[/\\][^/\\]+$/, '');
    try {
      await api.workspace.fs.stat(api.Uri.file(parent));
    } catch {
      await api.workspace.fs.createDirectory(api.Uri.file(parent));
    }
    await writeFile(api.Uri.file(document.path), new TextEncoder().encode(document.content));
  }
  forgetBlueprintCatalog();
  return true;
}

export async function refreshAuthoringMap<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  shown: { session: number; path: string; synced?: string },
  paint: (
    blueprints?: readonly { name: string; content: string }[],
    focusEntityRef?: string
  ) => void
): Promise<void> {
  const workspaceRoot =
    workspaceRootFor(api, shown.path) ?? api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return;
  const listed = await listBlueprintFiles(api, workspaceRoot).catch(() => []);
  let yaml = '';
  try {
    yaml = new TextDecoder().decode(await api.workspace.fs.readFile(api.Uri.file(shown.path)));
  } catch {
    yaml = listed.find(file => sameEditorPath(file.path, shown.path))?.content ?? '';
  }
  if (!yaml) return;
  const schema = schemaFrom(yaml);
  if (schema) setSessionSchema(shown.session, schema);
  paint(
    listed.map(file => ({
      name: file.path,
      content: readableBlueprint(file.content),
    }))
  );
}

export async function writeSyncedBlueprint<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  shown: { session: number; path: string; synced?: string },
  yaml: string,
  filePath?: string
): Promise<void> {
  const apply = api.workspace.applyTextDocument;
  const save = api.workspace.saveTextDocument;
  if (!apply || !save || yaml.trim().length === 0) return;
  const schema = schemaFrom(yaml);
  if (!schema) return;
  const workspaceRoot =
    workspaceRootFor(api, shown.path) ?? api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const targetPath =
    filePath && workspaceRoot
      ? resolveBlueprintWritePath(filePath, workspaceRoot, configuredBlueprintsFolder(api))
      : shown.path;
  if (filePath && workspaceRoot && !isInsideEditorPath(targetPath, workspaceRoot)) return;
  const uri = api.Uri.file(targetPath);
  let current = '';
  try {
    const document = await api.workspace.openTextDocument(uri);
    current = document.getText();
    if (document.isDirty === true && current !== shown.synced) return;
  } catch {
    if (!filePath && shown.synced) {
      const shownSchema = schemaFrom(shown.synced);
      if (
        shownSchema &&
        (shownSchema.entityRef !== schema.entityRef || shownSchema.level !== schema.level)
      ) {
        return;
      }
    }
    await ensureSyncedParent(api, targetPath);
    const writeFile = api.workspace.fs.writeFile;
    if (!writeFile) return;
    await writeFile(uri, new TextEncoder().encode(yaml));
    shown.path = targetPath;
    shown.synced = yaml;
    setSessionSchema(shown.session, schema);
    forgetBlueprintCatalog();
    return;
  }
  if (!filePath) {
    const currentSchema =
      schemaFrom(current) ?? (shown.synced ? schemaFrom(shown.synced) : undefined);
    if (
      currentSchema &&
      (currentSchema.entityRef !== schema.entityRef || currentSchema.level !== schema.level)
    ) {
      return;
    }
  }
  if (current === yaml) {
    shown.path = targetPath;
    shown.synced = yaml;
    setSessionSchema(shown.session, schema);
    return;
  }
  await apply(uri, yaml);
  const previousSynced = shown.synced;
  shown.synced = yaml;
  try {
    await save(uri);
  } catch (error) {
    shown.synced = previousSynced;
    throw error;
  }
  shown.path = targetPath;
  setSessionSchema(shown.session, schema);
  forgetBlueprintCatalog();
}

async function ensureSyncedParent<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string
): Promise<void> {
  const parent = filePath.replace(/[/\\][^/\\]+$/, '');
  if (!parent || parent === filePath) return;
  try {
    await api.workspace.fs.stat(api.Uri.file(parent));
  } catch {
    await api.workspace.fs.createDirectory(api.Uri.file(parent));
  }
}
