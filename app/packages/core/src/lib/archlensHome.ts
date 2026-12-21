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

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

export function isInsideBlueprintsDir(filePath: string, blueprintsDir: string): boolean {
  const file = posixPath(filePath);
  const folder = trimTrailingSlashes(posixPath(blueprintsDir));
  if (folder === '') return false;
  return (
    file === folder ||
    file.endsWith(`/${folder}`) ||
    file.includes(`/${folder}/`) ||
    file.startsWith(`${folder}/`)
  );
}
