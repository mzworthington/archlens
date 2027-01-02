import { parseSchemaFromYaml, type SystemSchema } from '@archlens/core';
import {
  blueprintRelativeKey,
  isInsideEditorPath,
  normalizeEditorPath,
  readableBlueprint,
  sameEditorPath,
} from '../../features/editorPreview/copyConstants';
import { confinePathToRoot } from '../../lib/pathConfine';
import type { BlueprintDocument, ReviewRow } from '../../features/editorPreview/ports';
import { setSessionSchema } from '../diagramSession';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';
import { ensureParentDirectory, readOptionalText, showReview } from '../workspacePrompts';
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
  const confined = confinePathToRoot(workspaceRoot, clean);
  if (!confined) return false;
  const resolved = confined;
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
): string | undefined {
  const blueprintsRoot = `${normalizeEditorPath(workspaceRoot)}/${blueprintsFolder}`;
  const normalized = filePath.replaceAll('\\', '/');
  const candidate = isInsideEditorPath(normalized, workspaceRoot)
    ? normalized
    : !normalized.includes('/')
      ? `${normalizeEditorPath(workspaceRoot)}/${blueprintsFolder}/${normalized}`
      : `${normalizeEditorPath(workspaceRoot)}/${normalized}`;
  return confinePathToRoot(blueprintsRoot, candidate);
}

async function writeUtf8<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string,
  content: string
): Promise<boolean> {
  const writeFile = api.workspace.fs.writeFile;
  if (!writeFile) return false;
  await ensureParentDirectory(api, filePath);
  await writeFile(api.Uri.file(filePath), new TextEncoder().encode(content));
  return true;
}

export async function writeWorkspaceBlueprint<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string,
  yaml: string,
  shownPath?: string
): Promise<boolean> {
  if (!api.workspace.isTrusted || !api.workspace.fs.writeFile) return false;
  const workspaceRoot =
    (shownPath ? workspaceRootFor(api, shownPath) : workspaceRootFor(api, filePath)) ??
    api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return false;
  const targetPath = resolveBlueprintWritePath(
    filePath,
    workspaceRoot,
    configuredBlueprintsFolder(api)
  );
  if (!targetPath) return false;
  if (!(await writeUtf8(api, targetPath, yaml))) return false;
  forgetBlueprintCatalog();
  return true;
}

export async function writeReviewedBlueprints<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  files: readonly { path: string; yaml: string }[],
  shownPath?: string
): Promise<boolean> {
  if (!api.workspace.isTrusted || files.length === 0 || !api.workspace.fs.writeFile) return false;
  const workspaceRoot =
    (shownPath ? workspaceRootFor(api, shownPath) : workspaceRootFor(api, files[0]?.path ?? '')) ??
    api.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!workspaceRoot) return false;
  const blueprintsFolder = configuredBlueprintsFolder(api);
  const documents: BlueprintDocument[] = [];
  const rows: ReviewRow[] = [];
  for (const file of files) {
    const targetPath = resolveBlueprintWritePath(file.path, workspaceRoot, blueprintsFolder);
    if (!targetPath) continue;
    const prior = await readOptionalText(api, targetPath);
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
    await writeUtf8(api, document.path, document.content);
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
  const yaml =
    (await readOptionalText(api, shown.path)) ??
    listed.find(file => sameEditorPath(file.path, shown.path))?.content ??
    '';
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
  if (!targetPath) return;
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
    if (!(await writeUtf8(api, targetPath, yaml))) return;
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
