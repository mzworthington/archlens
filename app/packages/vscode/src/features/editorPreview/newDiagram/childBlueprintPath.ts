import type { C4Level } from '@archlens/core';

export function childDiagramLevel(level: C4Level): C4Level {
  switch (level) {
    case 'context':
      return 'container';
    case 'container':
    case 'component':
    case 'code':
      return 'component';
    default: {
      const exhaustive: never = level;
      return exhaustive;
    }
  }
}

export function childBlueprintPath(
  parentPath: string,
  parentLevel: C4Level,
  parentEntityRef: string,
  childSlug: string,
  existingPaths: readonly string[]
): string {
  switch (parentLevel) {
    case 'context':
      return uniqueContainersPath(parentPath, parentEntityRef, childSlug, existingPaths);
    case 'container':
      return uniqueComponentsPath(parentPath, childSlug, existingPaths);
    case 'component':
    case 'code':
      return uniqueComponentsPath(
        nestedComponentParentPath(parentPath, parentEntityRef),
        childSlug,
        existingPaths
      );
    default: {
      const exhaustive: never = parentLevel;
      return exhaustive;
    }
  }
}

export function parentHasNode(
  schema: { readonly nodes: readonly { entityRef?: string }[] },
  entityRef: string
): boolean {
  return schema.nodes.some(node => node.entityRef === entityRef);
}

function nestedComponentParentPath(parentPath: string, parentEntityRef: string): string {
  const normalized = parentPath.replaceAll('\\', '/');
  const slash = normalized.lastIndexOf('/');
  const directory = slash >= 0 ? normalized.slice(0, slash) : '';
  const fileName = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  const parentLeaf = fileName.endsWith('-components.yaml')
    ? fileName.slice(0, -'-components.yaml'.length)
    : parentEntityRef.split('/').filter(Boolean).pop() || 'diagram';
  return directory ? `${directory}/${parentLeaf}/diagram.yaml` : `${parentLeaf}/diagram.yaml`;
}

function uniqueContainersPath(
  parentPath: string,
  parentEntityRef: string,
  childSlug: string,
  existingPaths: readonly string[]
): string {
  const systemDir = systemDirectory(parentPath, parentEntityRef);
  const taken = new Set(existingPaths);
  let folder = childSlug;
  let suffix = 2;
  let candidate = `${systemDir}/${folder}/containers.yaml`;
  while (taken.has(candidate)) {
    folder = `${childSlug}-${suffix}`;
    candidate = `${systemDir}/${folder}/containers.yaml`;
    suffix += 1;
  }
  return candidate;
}

function systemDirectory(parentPath: string, parentEntityRef: string): string {
  const normalized = parentPath.replaceAll('\\', '/');
  if (normalized.endsWith('/context.yaml')) {
    return normalized.slice(0, -'/context.yaml'.length);
  }
  const slash = normalized.lastIndexOf('/');
  const parentDir = slash >= 0 ? normalized.slice(0, slash) : '';
  const systemSlug = parentEntityRef.split('/').filter(Boolean)[0] || 'diagram';
  return parentDir ? `${parentDir}/${systemSlug}` : systemSlug;
}

function uniqueComponentsPath(
  parentPath: string,
  childSlug: string,
  existingPaths: readonly string[]
): string {
  const slash = parentPath.replaceAll('\\', '/').lastIndexOf('/');
  const directory = slash >= 0 ? parentPath.replaceAll('\\', '/').slice(0, slash) : '';
  const taken = new Set(existingPaths.map(path => path.replaceAll('\\', '/')));
  let stem = `${childSlug}-components`;
  let suffix = 2;
  let candidate = directory ? `${directory}/${stem}.yaml` : `${stem}.yaml`;
  while (taken.has(candidate)) {
    stem = `${childSlug}-components-${suffix}`;
    candidate = directory ? `${directory}/${stem}.yaml` : `${stem}.yaml`;
    suffix += 1;
  }
  return candidate;
}
