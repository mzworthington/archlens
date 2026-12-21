export const ARCHLENS_DIR = '.archlens';
export const DEFAULT_BLUEPRINTS_DIR = '.archlens/blueprints';

function hasParentEscape(path: string): boolean {
  return path.split(/[/\\]/).includes('..');
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || path.startsWith('\\') || /^[A-Za-z]:[/\\]/.test(path);
}

export function safeBlueprintsFolder(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '' || hasParentEscape(trimmed) || isAbsolutePath(trimmed)) {
    return DEFAULT_BLUEPRINTS_DIR;
  }
  return trimmed;
}

function posixPath(value: string): string {
  return value.replaceAll('\\', '/');
}

export function isInsideBlueprintsDir(filePath: string, blueprintsDir: string): boolean {
  const file = posixPath(filePath);
  const folder = posixPath(blueprintsDir).replace(/\/+$/, '');
  if (folder === '') return false;
  return (
    file === folder ||
    file.endsWith(`/${folder}`) ||
    file.includes(`/${folder}/`) ||
    file.startsWith(`${folder}/`)
  );
}
