import {
  getSchemaEntityRef,
  parseSchemaFromYaml,
  serializeSchemaToYaml,
  slugify,
  systemSchemaPublicUrl,
  type C4Level,
} from '@archlens/core';
import {
  NO_WORKSPACE_COPY,
  TRUST_COPY,
  WRITE_FAILED_COPY,
  diagramFrom,
  isInsideBlueprintsDir,
  isInsideEditorPath,
  readBlueprint,
  sameEditorPath,
  trimTrailingSeparators,
} from '../copyConstants';
import { workspaceRootForSelection } from '../workspaceScan';
import { buildSystemsTree, type SystemTreeNode } from '../systemsTree';
import type { BlueprintFile, DiagramParentOption, EditorHost } from '../ports';
import { childBlueprintPath, childDiagramLevel, parentHasNode } from './childBlueprintPath';

const LEVEL_FILE_NAME: Record<C4Level, string> = {
  context: 'context.yaml',
  container: 'containers.yaml',
  component: 'components.yaml',
  code: 'code.yaml',
};

function flattenSystemsTree(nodes: readonly SystemTreeNode[], depth = 0): DiagramParentOption[] {
  const result: DiagramParentOption[] = [];
  for (const node of nodes) {
    result.push({
      path: node.path,
      name: node.name,
      level: node.level,
      depth,
    });
    if (node.children.length > 0) {
      result.push(...flattenSystemsTree(node.children, depth + 1));
    }
  }
  return result;
}

function parentOptionsFromFiles(files: readonly BlueprintFile[]): DiagramParentOption[] {
  const treeOptions = flattenSystemsTree(buildSystemsTree(files));
  if (treeOptions.length > 0) return treeOptions;

  const options: DiagramParentOption[] = [];
  for (const file of files) {
    const parsed = readBlueprint(file);
    if (!parsed) continue;
    options.push({
      path: file.path,
      name: parsed.schema.name,
      level: parsed.schema.level,
      depth: 0,
    });
  }
  return options;
}

function uniqueTopLevelPath(
  root: string,
  blueprintsFolder: string,
  slug: string,
  level: C4Level,
  existingPaths: readonly string[]
): string {
  const fileName = LEVEL_FILE_NAME[level];
  const taken = new Set(existingPaths);
  let folder = slug;
  let suffix = 2;
  let candidate = `${trimTrailingSeparators(root)}/${blueprintsFolder}/${folder}/${fileName}`;
  while (taken.has(candidate)) {
    folder = `${slug}-${suffix}`;
    candidate = `${trimTrailingSeparators(root)}/${blueprintsFolder}/${folder}/${fileName}`;
    suffix += 1;
  }
  return candidate;
}

function isValidParentForLevel(parentLevel: C4Level, childLevel: C4Level): boolean {
  switch (childLevel) {
    case 'context':
      return parentLevel === 'context';
    case 'container':
      return parentLevel === 'context';
    case 'component':
      return (
        parentLevel === 'context' || parentLevel === 'container' || parentLevel === 'component'
      );
    case 'code':
      return parentLevel === 'component' || parentLevel === 'code';
    default: {
      const exhaustive: never = childLevel;
      return exhaustive;
    }
  }
}

function orderParentsForLevel(
  parents: readonly DiagramParentOption[],
  childLevel: C4Level
): DiagramParentOption[] {
  const filtered = parents.filter(parent => isValidParentForLevel(parent.level, childLevel));
  if (childLevel !== 'component') return filtered;
  return [...filtered].sort((left, right) => {
    const leftIsTop = left.level === 'context' ? 0 : 1;
    const rightIsTop = right.level === 'context' ? 0 : 1;
    return leftIsTop - rightIsTop;
  });
}

function nearestEligibleParentPath(
  parents: readonly DiagramParentOption[],
  selectedPath: string | undefined,
  childLevel: C4Level
): string | undefined {
  if (!selectedPath) return undefined;
  const selectedIndex = parents.findIndex(parent => sameEditorPath(parent.path, selectedPath));
  if (selectedIndex < 0) return undefined;

  let maxDepth = parents[selectedIndex]?.depth ?? 0;
  for (let index = selectedIndex; index >= 0; index -= 1) {
    const candidate = parents[index];
    if (!candidate) continue;
    const depth = candidate.depth ?? 0;
    if (index !== selectedIndex && depth >= maxDepth) continue;
    if (isValidParentForLevel(candidate.level, childLevel)) return candidate.path;
    maxDepth = depth;
  }
  return undefined;
}

export async function newDiagram(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const folders = host.workspaceFolders();
  const selectedFolder = host.selectedFolder();
  if (folders.length === 0 && !selectedFolder) {
    host.showMessage(NO_WORKSPACE_COPY);
    return;
  }

  const picked = folders.length > 1 && !selectedFolder ? await host.pickFolder(folders) : undefined;
  if (folders.length > 1 && !selectedFolder && !picked) return;

  const workspaceRoot = workspaceRootForSelection({
    folders,
    ...(selectedFolder ? { selectedFolder } : {}),
    ...(picked ? { picked } : {}),
  });
  if (!workspaceRoot) {
    host.showMessage(NO_WORKSPACE_COPY);
    return;
  }

  const listed = await host.listBlueprintFiles(workspaceRoot);
  const parents = parentOptionsFromFiles(listed);
  const selectedPath = host.listPath();
  const selectedParent =
    selectedPath && isInsideBlueprintsDir(selectedPath, host.blueprintsFolder())
      ? parents.find(parent => sameEditorPath(parent.path, selectedPath))
      : undefined;
  const defaultLevel: C4Level = selectedParent
    ? childDiagramLevel(selectedParent.level)
    : 'context';

  const level = host.pickDiagramLevel ? await host.pickDiagramLevel(defaultLevel) : defaultLevel;
  if (!level) return;

  const eligibleParents = orderParentsForLevel(parents, level);
  const defaultParentPath = nearestEligibleParentPath(parents, selectedPath, level);
  let parentPath: string | undefined;

  if (eligibleParents.length > 0) {
    if (host.pickDiagramParent) {
      const chosenParent = await host.pickDiagramParent({
        parents: eligibleParents,
        selectedPath: defaultParentPath,
      });
      if (chosenParent === undefined) return;
      if (chosenParent !== 'none') parentPath = chosenParent;
    } else if (defaultParentPath) {
      parentPath = defaultParentPath;
    }
  }

  if (parentPath) {
    await createChildForParent(host, parentPath, workspaceRoot, listed, level);
    return;
  }

  const name = (await host.askDiagramName())?.trim();
  if (!name) return;

  const entityRef = slugify(name) || 'diagram';
  const path = uniqueTopLevelPath(
    workspaceRoot,
    host.blueprintsFolder(),
    entityRef,
    level,
    listed.map(file => file.path)
  );
  const yaml = serializeSchemaToYaml({
    name,
    version: systemSchemaPublicUrl(),
    level,
    entityRef,
    nodes: [],
    dependencies: [],
  });
  if ((await host.applyBlueprintWrite([{ path, content: yaml }])) === 'failed') {
    host.showMessage(WRITE_FAILED_COPY);
    return;
  }
  await host.showDiagram(diagramFrom(path, parseSchemaFromYaml(yaml)));
}

export async function createChild(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  if (!selectedPath) return;
  if (!isInsideBlueprintsDir(selectedPath, host.blueprintsFolder())) return;

  const folders = host.workspaceFolders();
  const workspaceRoot =
    folders.find(folder => isInsideEditorPath(selectedPath, folder.path))?.path ?? folders[0]?.path;
  if (!workspaceRoot) {
    host.showMessage(NO_WORKSPACE_COPY);
    return;
  }

  const listed = await host.listBlueprintFiles(workspaceRoot);
  await createChildForParent(host, selectedPath, workspaceRoot, listed);
}

async function createChildForParent(
  host: EditorHost,
  parentPath: string,
  _workspaceRoot: string,
  listed: readonly BlueprintFile[],
  chosenLevel?: C4Level
): Promise<void> {
  const listedMatch = listed.find(file => sameEditorPath(file.path, parentPath));
  const selectedFile = listedMatch ?? (await host.readSelectedFile())[0];
  const parent = selectedFile ? readBlueprint(selectedFile) : undefined;
  if (!parent) return;

  const childLevel = chosenLevel ?? childDiagramLevel(parent.schema.level);

  const name = (await host.askDiagramName())?.trim();
  if (!name) return;

  const entityRef = getSchemaEntityRef(parent.schema);
  const nestedChild =
    parent.schema.level === 'context' ||
    parent.schema.level === 'component' ||
    parent.schema.level === 'code';
  const childSlug = slugify(name) || 'diagram';
  const childEntityRef = nestedChild ? `${entityRef}/${childSlug}` : entityRef;
  const listedPaths = listed.map(file => file.path);
  const childPath = childBlueprintPath(
    parentPath,
    parent.schema.level,
    entityRef,
    childSlug,
    listedPaths
  );
  const childSchema = {
    entityRef: childEntityRef,
    name,
    version: parent.schema.version,
    level: childLevel,
    nodes: [],
    dependencies: [],
  };

  const parentYaml = parentHasNode(parent.schema, childEntityRef)
    ? undefined
    : serializeSchemaToYaml({
        ...parent.schema,
        nodes: [
          ...parent.schema.nodes,
          {
            entityRef: childEntityRef,
            type:
              parent.schema.level === 'context'
                ? 'software-system'
                : parent.schema.level === 'container'
                  ? 'container'
                  : 'component',
            name,
          },
        ],
      });

  const writes = [
    ...(parentYaml ? [{ path: parentPath, content: parentYaml }] : []),
    { path: childPath, content: serializeSchemaToYaml(childSchema) },
  ];
  if ((await host.applyBlueprintWrite(writes)) === 'failed') {
    host.showMessage(WRITE_FAILED_COPY);
    return;
  }
  const childYaml = serializeSchemaToYaml(childSchema);
  await host.showDiagram(diagramFrom(childPath, parseSchemaFromYaml(childYaml)));
}
