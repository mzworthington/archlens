import { parseSchemaFromYaml } from '@archlens/core';
import {
  DEFAULT_BLUEPRINTS_FOLDER,
  safeBlueprintsFolder,
} from '../features/editorPreview/copyConstants';

export type ClearGeneratedDiagramsResult = 'cleared' | 'cancelled';

export async function clearGeneratedDiagrams(input: {
  files: readonly string[];
  blueprintsFolder?: string;
  readFile?: (path: string) => Promise<string>;
  confirm: () => Promise<boolean>;
  deleteFile: (path: string) => Promise<void>;
  forgetCatalog: () => void;
  clearProblems: () => void;
  reloadMap: () => void | Promise<void>;
}): Promise<ClearGeneratedDiagramsResult> {
  if (!(await input.confirm())) return 'cancelled';
  const folder = safeBlueprintsFolder(input.blueprintsFolder ?? DEFAULT_BLUEPRINTS_FOLDER);
  for (const filePath of input.files) {
    if (!isInsideSystemSubfolder(filePath, folder)) continue;
    if (input.readFile && !(await isGeneratedBlueprintContent(input.readFile, filePath))) continue;
    await input.deleteFile(filePath);
  }
  input.forgetCatalog();
  input.clearProblems();
  await input.reloadMap();
  return 'cleared';
}

function isInsideSystemSubfolder(filePath: string, blueprintsFolder: string): boolean {
  const normalized = filePath.replaceAll('\\', '/');
  const marker = `/${blueprintsFolder}/`;
  const at = normalized.lastIndexOf(marker);
  if (at < 0) return false;
  return normalized.slice(at + marker.length).includes('/');
}

/**
 * Generated blueprints carry `source.scanRoot` from workspace analysis, whereas
 * hand-authored diagrams created via `newDiagram` do not.
 */
async function isGeneratedBlueprintContent(
  readFile: (path: string) => Promise<string>,
  filePath: string
): Promise<boolean> {
  try {
    const content = await readFile(filePath);
    const schema = parseSchemaFromYaml(content);
    return Boolean(schema.source?.scanRoot?.trim());
  } catch {
    return false;
  }
}
