import type { SystemDependency, SystemNode, NodeType } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import { componentMapKey } from './containerGrouping';
import { nodeTypePriority } from './csharpGrouping';
import { dependencyTypeForTarget } from './nodeTypeHydrator';

export type SourceHydration = {
  type: NodeType;
  technology: string;
  reason: string;
};

export function componentEntityRef(
  parentRef: string,
  containerId: string,
  componentId: string
): string {
  let ref = EntityRef.child(parentRef, containerId);
  for (const segment of componentId.split('/').filter(Boolean)) {
    ref = EntityRef.child(ref, segment);
  }
  return ref;
}

export function fileDisplayName(baseName: string): string {
  const label = baseName.replace(/\.(test|spec)$/i, '').replace(/[-_]/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function appendMemberFilepath(node: SystemNode, filepath: string): void {
  const existing = node.properties?.memberFilepaths;
  const memberFilepaths = Array.isArray(existing) ? [...existing] : [];
  if (!memberFilepaths.includes(filepath)) {
    memberFilepaths.push(filepath);
  }
  node.properties = {
    ...node.properties,
    memberFilepaths,
    filepath: typeof node.properties?.filepath === 'string' ? node.properties.filepath : filepath,
  };
}

export function applyHydrationUpgrade(
  existing: SystemNode,
  hydration: SourceHydration,
  isTestFile: boolean
): void {
  if (nodeTypePriority(hydration.type) > nodeTypePriority(existing.type)) {
    existing.type = hydration.type;
    existing.properties = {
      ...existing.properties,
      technology: hydration.technology,
      classification: hydration.reason,
    };
  }
  if (!isTestFile) {
    existing.isTest = false;
  }
}

export function findComponentInMap(
  componentNodesMap: Map<string, SystemNode>,
  containerHint: string | undefined,
  componentId: string
): SystemNode | undefined {
  if (containerHint) {
    const keyed = componentNodesMap.get(componentMapKey(containerHint, componentId));
    if (keyed) return keyed;
  }
  for (const [key, node] of componentNodesMap) {
    if (key.endsWith(`/${componentId}`) || key === componentId) {
      return node;
    }
  }
  return undefined;
}

export function pushUniqueDependency(
  dependencies: SystemDependency[],
  dependency: SystemDependency
): void {
  const exists = dependencies.some(
    dep =>
      dep.from === dependency.from &&
      dep.to === dependency.to &&
      dep.type === dependency.type &&
      dep.description === dependency.description
  );
  if (!exists) {
    dependencies.push(dependency);
  }
}

export function hasSetIntersection(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  for (const item of b) {
    if (a.has(item)) return true;
  }
  return false;
}

export function pushContainerDependency(
  containerDependencies: SystemDependency[],
  parentRef: string,
  fromContainerId: string,
  toContainerId: string
): void {
  if (!fromContainerId || !toContainerId || fromContainerId === toContainerId) return;

  const fromRef = EntityRef.child(parentRef, fromContainerId);
  const toRef = EntityRef.child(parentRef, toContainerId);
  if (containerDependencies.some(d => d.from === fromRef && d.to === toRef)) return;

  containerDependencies.push({
    from: fromRef,
    to: toRef,
    type: 'inter-container',
  });
}

export interface TargetDependencyEmitContext {
  parentRef: string;
  componentNodesMap: ReadonlyMap<string, SystemNode>;
  componentDependencies: SystemDependency[];
  containerDependencies: SystemDependency[];
  fileLevelDependencies: SystemDependency[];
}

export function emitTargetDependencyEdges(
  ctx: TargetDependencyEmitContext,
  fromContainerId: string,
  fromComponent: SystemNode,
  fromFileRef: string | undefined,
  target: {
    containerId: string;
    componentId: string;
    fileEntityRef?: string;
    declaredInterfaces?: ReadonlySet<string>;
  },
  sourceBaseTypes: ReadonlySet<string>,
  referencedTypes?: ReadonlySet<string>
): void {
  const toComponent = ctx.componentNodesMap.get(
    componentMapKey(target.containerId, target.componentId)
  );
  if (!toComponent) return;

  const implementsInterface =
    target.declaredInterfaces !== undefined &&
    hasSetIntersection(sourceBaseTypes, target.declaredInterfaces);
  const usesDeclaredInterface =
    !implementsInterface &&
    referencedTypes !== undefined &&
    target.declaredInterfaces !== undefined &&
    hasSetIntersection(referencedTypes, target.declaredInterfaces);

  const folderEdge = implementsInterface
    ? { type: 'implements' as const, description: 'Implements interface' }
    : dependencyTypeForTarget(toComponent);
  const fileEdge = usesDeclaredInterface
    ? { type: 'direct-call' as const, description: 'Calls module / service' }
    : folderEdge;

  const toFileRef = target.fileEntityRef ?? toComponent.entityRef;
  if (fromFileRef && toFileRef && fromFileRef !== toFileRef) {
    pushUniqueDependency(ctx.fileLevelDependencies, {
      from: fromFileRef,
      to: toFileRef,
      type: fileEdge.type,
      description: fileEdge.description,
    });
  }

  if (fromComponent.entityRef !== toComponent.entityRef) {
    pushUniqueDependency(ctx.componentDependencies, {
      from: fromComponent.entityRef,
      to: toComponent.entityRef,
      type: folderEdge.type,
      description: folderEdge.description,
    });
  }

  pushContainerDependency(
    ctx.containerDependencies,
    ctx.parentRef,
    fromContainerId,
    target.containerId
  );
}
