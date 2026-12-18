import type { SystemDependency, SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import { parseCsprojProjectReferences, resolveCsprojReferencePath } from '@archlens/core/cli';
import {
  componentMapKey,
  resolveContainerFromPath,
  type ResolveContainerOptions,
} from './containerGrouping';
import type { ParsedSourceFile } from './types';
import { pushUniqueDependency } from './modelExtractorHelpers';
import { dependencyTypeForTarget } from './nodeTypeHydrator';
import { isCSharpSourcePath, resolveCSharpComponent } from './csharpGrouping';

const FRAMEWORK_NAMESPACE_PREFIXES = [
  'System',
  'Microsoft',
  'Newtonsoft',
  'AutoMapper',
  'Serilog',
  'FluentValidation',
  'Swashbuckle',
  'Grpc',
  'Google.Protobuf',
  'Aspire',
  'OpenTelemetry',
];

export type CsprojFile = {
  relativePath: string;
  content: string;
};

export type CSharpNamespaceTarget = {
  containerId: string;
  componentId: string;
};

export function isFrameworkNamespace(namespace: string): boolean {
  return FRAMEWORK_NAMESPACE_PREFIXES.some(
    prefix => namespace === prefix || namespace.startsWith(`${prefix}.`)
  );
}

function registerNamespacePrefixes(
  index: Map<string, CSharpNamespaceTarget>,
  namespace: string,
  target: CSharpNamespaceTarget
) {
  const parts = namespace.split('.').filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const prefix = parts.slice(0, i).join('.');
    if (!index.has(prefix)) {
      index.set(prefix, target);
    }
  }
}

export function buildCSharpNamespaceIndex(
  sourceFiles: ParsedSourceFile[],
  resolveOptions: ResolveContainerOptions
): Map<string, CSharpNamespaceTarget> {
  const index = new Map<string, CSharpNamespaceTarget>();

  for (const file of sourceFiles) {
    if (!isCSharpSourcePath(file.relativePath)) continue;

    const componentIdentity = resolveCSharpComponent(file.relativePath, file.baseName);
    if (!componentIdentity) continue;

    const { containerId } = resolveContainerFromPath(file.relativePath, resolveOptions);
    const target: CSharpNamespaceTarget = {
      containerId,
      componentId: componentIdentity.componentId,
    };

    for (const namespace of file.namespaces || []) {
      registerNamespacePrefixes(index, namespace, target);
    }
  }

  return index;
}

function resolveNamespaceTarget(
  namespace: string,
  index: Map<string, CSharpNamespaceTarget>
): CSharpNamespaceTarget | undefined {
  const parts = namespace.split('.').filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const prefix = parts.slice(0, i).join('.');
    const found = index.get(prefix);
    if (found) return found;
  }
  return undefined;
}

export function extractCsprojContainerDependencies(
  parentRef: string,
  csprojFiles: CsprojFile[],
  containerNodesMap: Map<string, SystemNode>,
  resolveOptions: ResolveContainerOptions
): SystemDependency[] {
  const deps: SystemDependency[] = [];
  const seen = new Set<string>();

  for (const csproj of csprojFiles) {
    const fromPath = csproj.relativePath.replace(/\\/g, '/');
    const { containerId: fromContainerId } = resolveContainerFromPath(fromPath, resolveOptions);
    if (!containerNodesMap.has(fromContainerId)) continue;

    const refs = parseCsprojProjectReferences(csproj.content);
    for (const refPath of refs) {
      const resolved = resolveCsprojReferencePath(fromPath, refPath);
      const { containerId: toContainerId } = resolveContainerFromPath(resolved, resolveOptions);
      if (!fromContainerId || !toContainerId || fromContainerId === toContainerId) continue;
      if (!containerNodesMap.has(toContainerId)) continue;

      const fromRef = EntityRef.child(parentRef, fromContainerId);
      const toRef = EntityRef.child(parentRef, toContainerId);
      const key = `${fromRef}->${toRef}`;
      if (seen.has(key)) continue;
      seen.add(key);

      deps.push({
        from: fromRef,
        to: toRef,
        type: 'inter-container',
        description: 'Project reference',
      });
    }
  }

  return deps;
}

function pushContainerDependency(
  containerDependencies: SystemDependency[],
  parentRef: string,
  fromContainerId: string,
  toContainerId: string
) {
  if (!fromContainerId || !toContainerId || fromContainerId === toContainerId) return;

  const fromRef = EntityRef.child(parentRef, fromContainerId);
  const toRef = EntityRef.child(parentRef, toContainerId);
  const exists = containerDependencies.some(d => d.from === fromRef && d.to === toRef);
  if (exists) return;

  containerDependencies.push({
    from: fromRef,
    to: toRef,
    type: 'inter-container',
  });
}

export function extractCSharpDependencies(
  parentRef: string,
  sourceFiles: ParsedSourceFile[],
  componentNodesMap: Map<string, SystemNode>,
  _containerNodesMap: Map<string, SystemNode>,
  resolveOptions: ResolveContainerOptions,
  filepathToFileEntityRef?: ReadonlyMap<string, string>
): {
  componentDependencies: SystemDependency[];
  containerDependencies: SystemDependency[];
  fileLevelDependencies: SystemDependency[];
} {
  const componentDependencies: SystemDependency[] = [];
  const containerDependencies: SystemDependency[] = [];
  const fileLevelDependencies: SystemDependency[] = [];
  const namespaceIndex = buildCSharpNamespaceIndex(sourceFiles, resolveOptions);

  type CSharpFileEntry = {
    relativePath: string;
    containerId: string;
    componentId: string;
    fileEntityRef?: string;
    declaredTypes: Set<string>;
    declaredInterfaces: Set<string>;
    declaredExtensionMethods: Set<string>;
  };

  const filesByNamespace = new Map<string, CSharpFileEntry[]>();
  const globalUsingsByContainer = new Map<string, Set<string>>();

  for (const file of sourceFiles) {
    if (!isCSharpSourcePath(file.relativePath)) continue;

    const { containerId } = resolveContainerFromPath(file.relativePath, resolveOptions);
    if (file.baseName === 'GlobalUsings') {
      const globals = globalUsingsByContainer.get(containerId) ?? new Set<string>();
      for (const imp of file.imports) {
        globals.add(imp.moduleSpecifier);
      }
      globalUsingsByContainer.set(containerId, globals);
      continue;
    }

    const componentIdentity = resolveCSharpComponent(file.relativePath, file.baseName);
    if (!componentIdentity) continue;

    const declaredTypes = new Set<string>(
      file.declaredTypes && file.declaredTypes.length > 0 ? file.declaredTypes : [file.baseName]
    );
    const entry: CSharpFileEntry = {
      relativePath: file.relativePath,
      containerId,
      componentId: componentIdentity.componentId,
      fileEntityRef: filepathToFileEntityRef?.get(file.relativePath),
      declaredTypes,
      declaredInterfaces: new Set<string>(file.declaredInterfaces ?? []),
      declaredExtensionMethods: new Set<string>(file.declaredExtensionMethods ?? []),
    };

    for (const namespace of file.namespaces || []) {
      const list = filesByNamespace.get(namespace) ?? [];
      list.push(entry);
      filesByNamespace.set(namespace, list);
    }
  }

  const buildReferencedSymbolSets = (
    file: ParsedSourceFile
  ): { referencedTypes: Set<string>; calledMethods: Set<string> } => {
    const referencedTypes = new Set<string>(file.referencedTypes ?? []);
    const calledMethods = new Set<string>();
    for (const expr of file.newExpressions) {
      const base = expr.className.split('<')[0]?.trim();
      if (base) referencedTypes.add(base);
    }
    for (const call of file.callExpressions) {
      const head = call.split('.')[0]?.trim();
      if (head) referencedTypes.add(head);
      const tail = call.split('.').pop()?.split('<')[0]?.trim();
      if (tail) calledMethods.add(tail);
    }
    return { referencedTypes, calledMethods };
  };

  const hasSetIntersection = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => {
    for (const item of b) {
      if (a.has(item)) return true;
    }
    return false;
  };

  const matchesTargetFile = (
    referencedTypes: Set<string>,
    calledMethods: Set<string>,
    target: CSharpFileEntry
  ): boolean =>
    hasSetIntersection(referencedTypes, target.declaredTypes) ||
    hasSetIntersection(calledMethods, target.declaredExtensionMethods);

  const emitTargetEdges = (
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
    referencedTypes: ReadonlySet<string>
  ) => {
    const toComponent = componentNodesMap.get(
      componentMapKey(target.containerId, target.componentId)
    );
    if (!toComponent) return;

    const implementsInterface =
      target.declaredInterfaces !== undefined &&
      hasSetIntersection(sourceBaseTypes, target.declaredInterfaces);
    const usesDeclaredInterface =
      !implementsInterface &&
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
      pushUniqueDependency(fileLevelDependencies, {
        from: fromFileRef,
        to: toFileRef,
        type: fileEdge.type,
        description: fileEdge.description,
      });
    }

    if (fromComponent.entityRef !== toComponent.entityRef) {
      pushUniqueDependency(componentDependencies, {
        from: fromComponent.entityRef,
        to: toComponent.entityRef,
        type: folderEdge.type,
        description: folderEdge.description,
      });
    }

    pushContainerDependency(containerDependencies, parentRef, fromContainerId, target.containerId);
  };

  for (const file of sourceFiles) {
    if (!isCSharpSourcePath(file.relativePath)) continue;

    const fromIdentity = resolveCSharpComponent(file.relativePath, file.baseName);
    if (!fromIdentity) continue;

    const { containerId: fromContainerId } = resolveContainerFromPath(
      file.relativePath,
      resolveOptions
    );
    const fromComponent = componentNodesMap.get(
      componentMapKey(fromContainerId, fromIdentity.componentId)
    );
    if (!fromComponent) continue;

    const fromFileRef = filepathToFileEntityRef?.get(file.relativePath);
    const { referencedTypes, calledMethods } = buildReferencedSymbolSets(file);
    const sourceBaseTypes = new Set<string>(file.baseTypes ?? []);

    const resolveNamespaceImport = (namespace: string, allowUnmatchedComponentEdge: boolean) => {
      const exactTargets = filesByNamespace.get(namespace);
      if (isFrameworkNamespace(namespace)) {
        if (exactTargets && exactTargets.length > 0) {
          const matched = exactTargets.filter(
            target =>
              target.relativePath !== file.relativePath &&
              matchesTargetFile(referencedTypes, calledMethods, target)
          );
          for (const target of matched) {
            emitTargetEdges(
              fromContainerId,
              fromComponent,
              fromFileRef,
              target,
              sourceBaseTypes,
              referencedTypes
            );
          }
        }
        return;
      }

      if (exactTargets && exactTargets.length > 0) {
        const matched = exactTargets.filter(
          target =>
            target.relativePath !== file.relativePath &&
            matchesTargetFile(referencedTypes, calledMethods, target)
        );
        if (matched.length > 0) {
          for (const target of matched) {
            emitTargetEdges(
              fromContainerId,
              fromComponent,
              fromFileRef,
              target,
              sourceBaseTypes,
              referencedTypes
            );
          }
          return;
        }
        if (allowUnmatchedComponentEdge) {
          if (exactTargets.length === 1 && exactTargets[0]!.relativePath !== file.relativePath) {
            emitTargetEdges(
              fromContainerId,
              fromComponent,
              fromFileRef,
              exactTargets[0]!,
              sourceBaseTypes,
              referencedTypes
            );
          } else {
            const firstTarget = exactTargets.find(t => t.relativePath !== file.relativePath);
            if (firstTarget) {
              emitTargetEdges(
                fromContainerId,
                fromComponent,
                undefined,
                firstTarget,
                sourceBaseTypes,
                referencedTypes
              );
            }
          }
        }
        return;
      }

      // Handle `using static Namespace.StaticClass;`
      const lastDot = namespace.lastIndexOf('.');
      if (lastDot > 0) {
        const parentNs = namespace.slice(0, lastDot);
        const staticType = namespace.slice(lastDot + 1);
        const staticTargets = (filesByNamespace.get(parentNs) ?? []).filter(
          t => t.relativePath !== file.relativePath && t.declaredTypes.has(staticType)
        );
        if (staticTargets.length > 0) {
          for (const target of staticTargets) {
            emitTargetEdges(
              fromContainerId,
              fromComponent,
              fromFileRef,
              target,
              sourceBaseTypes,
              referencedTypes
            );
          }
          return;
        }
      }

      if (allowUnmatchedComponentEdge) {
        const fallback = resolveNamespaceTarget(namespace, namespaceIndex);
        if (fallback) {
          emitTargetEdges(
            fromContainerId,
            fromComponent,
            undefined,
            fallback,
            sourceBaseTypes,
            referencedTypes
          );
        }
      }
    };

    for (const imp of file.imports) {
      resolveNamespaceImport(imp.moduleSpecifier, true);
    }

    for (const globalNs of globalUsingsByContainer.get(fromContainerId) ?? []) {
      resolveNamespaceImport(globalNs, false);
    }

    for (const ownNs of file.namespaces || []) {
      for (const peer of filesByNamespace.get(ownNs) ?? []) {
        if (peer.relativePath === file.relativePath) continue;
        if (matchesTargetFile(referencedTypes, calledMethods, peer)) {
          emitTargetEdges(
            fromContainerId,
            fromComponent,
            fromFileRef,
            peer,
            sourceBaseTypes,
            referencedTypes
          );
        }
      }
    }
  }

  return { componentDependencies, containerDependencies, fileLevelDependencies };
}

export function mergeContainerDependencies(
  existing: SystemDependency[],
  incoming: SystemDependency[]
): void {
  for (const dep of incoming) {
    const exists = existing.some(d => d.from === dep.from && d.to === dep.to);
    if (!exists) existing.push(dep);
  }
}
