export interface BlueprintFileNode {
  readonly kind: 'file';
  readonly path: string;
  readonly name: string;
}

export interface BlueprintFolderNode {
  readonly kind: 'folder';
  readonly path: string;
  readonly name: string;
  readonly children: readonly BlueprintTreeNode[];
}

export type BlueprintTreeNode = BlueprintFileNode | BlueprintFolderNode;

export function buildBlueprintFileTree(
  files: readonly { readonly path: string }[],
  blueprintsFolder?: string
): BlueprintTreeNode[] {
  const root: MutableFolder = { kind: 'folder', path: '', name: '', children: [] };
  const blueprintsRoot =
    folderRoot(files, blueprintsFolder) ?? commonDirectory(files.map(file => file.path));

  for (const file of files) {
    insertFile(root, blueprintsRoot, file.path);
  }

  return sortTree(root.children);
}

interface MutableFolder {
  kind: 'folder';
  path: string;
  name: string;
  children: Array<BlueprintFileNode | MutableFolder>;
}

function insertFile(root: MutableFolder, blueprintsRoot: string, filePath: string): void {
  const relative = relativeTo(blueprintsRoot, filePath);
  const parts = relative.split('/').filter(part => part.length > 0);
  if (parts.length === 0) return;

  let folder = root;
  let folderPath = blueprintsRoot;
  for (const part of parts.slice(0, -1)) {
    folderPath = joinPath(folderPath, part);
    folder = childFolder(folder, folderPath, part);
  }

  const name = parts[parts.length - 1] ?? fileName(filePath);
  folder.children.push({ kind: 'file', path: filePath, name });
}

function childFolder(parent: MutableFolder, folderPath: string, name: string): MutableFolder {
  const existing = parent.children.find(
    (child): child is MutableFolder => child.kind === 'folder' && child.name === name
  );
  if (existing) return existing;
  const created: MutableFolder = { kind: 'folder', path: folderPath, name, children: [] };
  parent.children.push(created);
  return created;
}

function sortTree(nodes: Array<BlueprintFileNode | MutableFolder>): BlueprintTreeNode[] {
  const folders = nodes
    .filter((node): node is MutableFolder => node.kind === 'folder')
    .sort(
      (left, right) => left.name.localeCompare(right.name) || left.path.localeCompare(right.path)
    )
    .map(folder => ({
      kind: 'folder' as const,
      path: folder.path,
      name: folder.name,
      children: sortTree(folder.children),
    }));
  const files = nodes
    .filter((node): node is BlueprintFileNode => node.kind === 'file')
    .sort(
      (left, right) => left.name.localeCompare(right.name) || left.path.localeCompare(right.path)
    );
  return [...folders, ...files];
}

function trimBoundarySlashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) === 47) start += 1;
  while (end > start && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(start, end);
}

function folderRoot(
  files: readonly { readonly path: string }[],
  blueprintsFolder?: string
): string | undefined {
  if (!blueprintsFolder) return undefined;
  const folder = trimBoundarySlashes(normalizePath(blueprintsFolder));
  if (!folder) return undefined;
  const needle = `/${folder}/`;
  for (const file of files) {
    const normalized = normalizePath(file.path);
    const index = normalized.indexOf(needle);
    if (index >= 0) return normalized.slice(0, index + needle.length - 1);
  }
  return undefined;
}

function commonDirectory(filePaths: readonly string[]): string {
  if (filePaths.length === 0) return '';
  let prefix = parentDir(filePaths[0] ?? '');
  for (const filePath of filePaths.slice(1)) {
    const dir = parentDir(filePath);
    while (prefix && dir !== prefix && !startsWithPath(dir, prefix)) {
      prefix = parentDir(prefix);
    }
  }
  return prefix;
}

function relativeTo(root: string, filePath: string): string {
  const normalized = normalizePath(filePath);
  const normalizedRoot = normalizePath(root);
  if (!normalizedRoot) return normalized;
  if (normalized === normalizedRoot) return fileName(normalized);
  if (startsWithPath(normalized, normalizedRoot)) {
    return normalized.slice(normalizedRoot.length + 1);
  }
  return fileName(normalized);
}

function startsWithPath(value: string, prefix: string): boolean {
  return value === prefix || value.startsWith(`${prefix}/`);
}

function joinPath(root: string, name: string): string {
  return root ? `${root}/${name}` : name;
}

function parentDir(filePath: string): string {
  const normalized = normalizePath(filePath);
  const slash = normalized.lastIndexOf('/');
  return slash >= 0 ? normalized.slice(0, slash) : '';
}

function fileName(filePath: string): string {
  const normalized = normalizePath(filePath);
  const slash = normalized.lastIndexOf('/');
  return slash >= 0 ? normalized.slice(slash + 1) : normalized;
}

function normalizePath(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}
