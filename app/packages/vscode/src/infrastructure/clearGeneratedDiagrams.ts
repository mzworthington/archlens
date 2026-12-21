export type ClearGeneratedDiagramsResult = 'cleared' | 'cancelled';

export async function clearGeneratedDiagrams(input: {
  files: readonly string[];
  confirm: () => Promise<boolean>;
  deleteFile: (path: string) => Promise<void>;
  forgetCatalog: () => void;
  clearProblems: () => void;
  reloadMap: () => void | Promise<void>;
}): Promise<ClearGeneratedDiagramsResult> {
  if (!(await input.confirm())) return 'cancelled';
  for (const filePath of input.files) {
    if (!isGeneratedSystemBlueprint(filePath)) continue;
    await input.deleteFile(filePath);
  }
  input.forgetCatalog();
  input.clearProblems();
  await input.reloadMap();
  return 'cleared';
}

function isGeneratedSystemBlueprint(filePath: string): boolean {
  const normalized = filePath.replaceAll('\\', '/');
  const marker = '/blueprints/';
  const at = normalized.lastIndexOf(marker);
  if (at < 0) return false;
  return normalized.slice(at + marker.length).includes('/');
}
