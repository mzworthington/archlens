import type { SystemDependency, SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import {
  componentMapKey,
  resolveContainerFromPath,
  type ResolveContainerOptions,
} from './containerGrouping';
import type { ParsedSourceFile } from './types';
import { pushUniqueDependency } from './modelExtractorHelpers';
import { dependencyTypeForTarget } from './nodeTypeHydrator';
import { resolveJavaComponent } from './javaGrouping';

function isJavaCompilationUnit(relativePath: string): boolean {
  return relativePath.replace(/\\/g, '/').toLowerCase().endsWith('.java');
}

type JavaFileEntry = {
  relativePath: string;
  containerId: string;
  componentId: string;
  fileEntityRef?: string;
  declaredTypes: Set<string>;
  declaredInterfaces: Set<string>;
};

function parseSingleTypeImport(specifier: string): { pkg: string; typeName: string } | undefined {
  if (specifier.endsWith('.*')) return undefined;
  const lastDot = specifier.lastIndexOf('.');
  if (lastDot <= 0) return undefined;
  const pkg = specifier.slice(0, lastDot);
  const typeName = specifier.slice(lastDot + 1);
  if (!pkg || !typeName || typeName === '*') return undefined;
  return { pkg, typeName };
}

function hasSetIntersection(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  for (const item of b) {
    if (a.has(item)) return true;
  }
  return false;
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

export function extractJavaDependencies(
  parentRef: string,
  sourceFiles: ParsedSourceFile[],
  componentNodesMap: Map<string, SystemNode>,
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

  const typeIndex = new Map<string, JavaFileEntry>();
  const filesByPackage = new Map<string, JavaFileEntry[]>();

  for (const file of sourceFiles) {
    if (!isJavaCompilationUnit(file.relativePath)) continue;

    const componentIdentity = resolveJavaComponent(
      file.relativePath,
      file.baseName,
      file.namespaces
    );
    if (!componentIdentity) continue;

    const { containerId } = resolveContainerFromPath(file.relativePath, resolveOptions);
    const declaredTypes = new Set<string>(
      file.declaredTypes && file.declaredTypes.length > 0 ? file.declaredTypes : [file.baseName]
    );
    const entry: JavaFileEntry = {
      relativePath: file.relativePath,
      containerId,
      componentId: componentIdentity.componentId,
      fileEntityRef: filepathToFileEntityRef?.get(file.relativePath),
      declaredTypes,
      declaredInterfaces: new Set<string>(file.declaredInterfaces ?? []),
    };

    for (const pkg of file.namespaces || []) {
      const list = filesByPackage.get(pkg) ?? [];
      list.push(entry);
      filesByPackage.set(pkg, list);
      for (const typeName of declaredTypes) {
        typeIndex.set(`${pkg}.${typeName}`, entry);
      }
    }
  }

  const emitTargetEdges = (
    fromContainerId: string,
    fromComponent: SystemNode,
    fromFileRef: string | undefined,
    target: JavaFileEntry,
    sourceBaseTypes: ReadonlySet<string>
  ) => {
    const toComponent = componentNodesMap.get(
      componentMapKey(target.containerId, target.componentId)
    );
    if (!toComponent) return;

    const implementsInterface = hasSetIntersection(sourceBaseTypes, target.declaredInterfaces);
    const edge = implementsInterface
      ? { type: 'implements' as const, description: 'Implements interface' }
      : dependencyTypeForTarget(toComponent);
    const toFileRef = target.fileEntityRef ?? toComponent.entityRef;
    if (fromFileRef && toFileRef && fromFileRef !== toFileRef) {
      pushUniqueDependency(fileLevelDependencies, {
        from: fromFileRef,
        to: toFileRef,
        type: edge.type,
        description: edge.description,
      });
    }

    if (fromComponent.entityRef !== toComponent.entityRef) {
      pushUniqueDependency(componentDependencies, {
        from: fromComponent.entityRef,
        to: toComponent.entityRef,
        type: edge.type,
        description: edge.description,
      });
    }

    pushContainerDependency(containerDependencies, parentRef, fromContainerId, target.containerId);
  };

  for (const file of sourceFiles) {
    if (!isJavaCompilationUnit(file.relativePath)) continue;

    const fromIdentity = resolveJavaComponent(file.relativePath, file.baseName, file.namespaces);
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
    const sourceBaseTypes = new Set<string>(file.baseTypes ?? []);
    const referencedTypes = new Set<string>([...(file.referencedTypes ?? []), ...sourceBaseTypes]);

    for (const imp of file.imports) {
      const parsed = parseSingleTypeImport(imp.moduleSpecifier);
      if (!parsed) continue;
      const target = typeIndex.get(`${parsed.pkg}.${parsed.typeName}`);
      if (!target || target.relativePath === file.relativePath) continue;
      emitTargetEdges(fromContainerId, fromComponent, fromFileRef, target, sourceBaseTypes);
    }

    for (const ownPkg of file.namespaces || []) {
      for (const peer of filesByPackage.get(ownPkg) ?? []) {
        if (peer.relativePath === file.relativePath) continue;
        if (hasSetIntersection(referencedTypes, peer.declaredTypes)) {
          emitTargetEdges(fromContainerId, fromComponent, fromFileRef, peer, sourceBaseTypes);
        }
      }
    }
  }

  return { componentDependencies, containerDependencies, fileLevelDependencies };
}
