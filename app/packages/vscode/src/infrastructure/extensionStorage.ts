import fs from 'node:fs';
import path from 'node:path';
import type { BlueprintFile } from '../features/editorPreview/ports';

function storedBlueprintsDir(storageRoot: string, blueprintsFolder: string): string {
  return path.join(storageRoot, blueprintsFolder);
}

export function listStoredBlueprintPaths(storageRoot: string, blueprintsFolder: string): string[] {
  const baseDir = storedBlueprintsDir(storageRoot, blueprintsFolder);
  if (!fs.existsSync(baseDir)) return [];

  const found: string[] = [];
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && /\.(yaml|yml)$/i.test(entry.name)) {
        found.push(fullPath);
      }
    }
  };
  walk(baseDir);
  return found.sort((left, right) => left.localeCompare(right));
}

export function listStoredBlueprintFiles(
  storageRoot: string,
  blueprintsFolder: string
): BlueprintFile[] {
  const files: BlueprintFile[] = [];
  for (const filePath of listStoredBlueprintPaths(storageRoot, blueprintsFolder)) {
    try {
      files.push({ path: filePath, content: fs.readFileSync(filePath, 'utf8') });
    } catch {
      continue;
    }
  }
  return files;
}
