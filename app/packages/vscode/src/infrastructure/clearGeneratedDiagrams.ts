import fs from 'node:fs';
import path from 'node:path';
import { safeBlueprintsFolder } from '../features/editorPreview/copyConstants';

export type ClearGeneratedDiagramsResult = 'cleared' | 'cancelled';

export async function clearGeneratedDiagrams(input: {
  storageRoot: string | undefined;
  blueprintsFolder: string;
  confirm: () => Promise<boolean>;
  forgetCatalog: () => void;
  clearProblems: () => void;
  reloadMap: () => void | Promise<void>;
}): Promise<ClearGeneratedDiagramsResult> {
  if (!(await input.confirm())) return 'cancelled';
  if (input.storageRoot) {
    removeStoredBlueprintFolder(input.storageRoot, input.blueprintsFolder);
  }
  input.forgetCatalog();
  input.clearProblems();
  await input.reloadMap();
  return 'cleared';
}

function removeStoredBlueprintFolder(storageRoot: string, blueprintsFolder: string): void {
  const root = path.resolve(storageRoot);
  const target = path.resolve(root, safeBlueprintsFolder(blueprintsFolder));
  if (!staysInside(root, target) || !fs.existsSync(target)) return;
  const realRoot = fs.realpathSync(root);
  const realTarget = fs.realpathSync(target);
  if (!staysInside(realRoot, realTarget)) return;
  fs.rmSync(realTarget, { recursive: true, force: true });
}

function staysInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}
