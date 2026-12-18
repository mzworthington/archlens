import type { SystemDependency, SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import { parseCsprojProjectReferences, resolveCsprojReferencePath } from '@archlens/core/cli';
import { resolveContainerFromPath, type ResolveContainerOptions } from './containerGrouping';
import type { ParsedSourceFile } from './types';
import { classifyCSharpContainer } from './csharpGrouping';
import {
  extractCSharpDependencies,
  extractCsprojContainerDependencies,
  mergeContainerDependencies,
  type CsprojFile,
} from './csharpDependencies';
import { extractPythonDependencies } from './pythonDependencies';
import { extractJavaDependencies } from './javaDependencies';
import { extractRustStructuralDependencies } from './rustStructural';
import { extractTypeScriptStructuralDependencies } from './typescriptStructural';
import { collectSourceGraphNodes } from './collectSourceGraphNodes';
import { collectImportDependencies } from './collectImportDependencies';
import { appendOutboundHttpDependencies } from './httpDependencies';

export class ModelExtractor {
  public parentRef: string;
  private resolveOptions: ResolveContainerOptions;

  constructor(parentRef: string, resolveOptions: ResolveContainerOptions = {}) {
    this.parentRef = parentRef;
    this.resolveOptions = resolveOptions;
  }

  public extractGraph(sourceFiles: ParsedSourceFile[], csprojFiles: CsprojFile[] = []) {
    const { componentNodesMap, containerNodesMap, fileLevelNodesMap, filepathToFileEntityRef } =
      collectSourceGraphNodes(this.parentRef, sourceFiles, this.resolveOptions);

    this.ensureCsprojContainers(csprojFiles, containerNodesMap);

    const componentDependencies: SystemDependency[] = [];
    const containerDependencies: SystemDependency[] = [];
    const fileLevelDependencies: SystemDependency[] = [];

    collectImportDependencies(this.parentRef, sourceFiles, this.resolveOptions, {
      componentNodesMap,
      componentDependencies,
      containerDependencies,
      fileLevelDependencies,
      filepathToFileEntityRef,
    });
    fileLevelDependencies.push(
      ...extractTypeScriptStructuralDependencies(sourceFiles, filepathToFileEntityRef) // iface-ts
    );

    const csharpDeps = extractCSharpDependencies(
      this.parentRef,
      sourceFiles,
      componentNodesMap,
      containerNodesMap,
      this.resolveOptions,
      filepathToFileEntityRef
    );
    componentDependencies.push(...csharpDeps.componentDependencies);
    mergeContainerDependencies(containerDependencies, csharpDeps.containerDependencies);
    fileLevelDependencies.push(...csharpDeps.fileLevelDependencies);

    // iface-java
    const javaDeps = extractJavaDependencies(
      this.parentRef,
      sourceFiles,
      componentNodesMap,
      this.resolveOptions,
      filepathToFileEntityRef
    );
    componentDependencies.push(...javaDeps.componentDependencies);
    mergeContainerDependencies(containerDependencies, javaDeps.containerDependencies);
    fileLevelDependencies.push(...javaDeps.fileLevelDependencies);

    const pythonDeps = extractPythonDependencies(
      this.parentRef,
      sourceFiles,
      componentNodesMap,
      this.resolveOptions,
      filepathToFileEntityRef,
      this.resolveOptions.pythonPackageRoots
    );
    componentDependencies.push(...pythonDeps.componentDependencies);
    mergeContainerDependencies(containerDependencies, pythonDeps.containerDependencies);
    fileLevelDependencies.push(...pythonDeps.fileLevelDependencies);

    // iface-rust
    fileLevelDependencies.push(
      ...extractRustStructuralDependencies(sourceFiles, filepathToFileEntityRef)
    );

    const csprojDeps = extractCsprojContainerDependencies(
      this.parentRef,
      csprojFiles,
      containerNodesMap,
      this.resolveOptions
    );
    mergeContainerDependencies(containerDependencies, csprojDeps);

    appendOutboundHttpDependencies(
      this.parentRef,
      sourceFiles,
      componentNodesMap,
      containerNodesMap,
      componentDependencies,
      containerDependencies,
      this.resolveOptions,
      fileLevelDependencies,
      filepathToFileEntityRef
    );

    return {
      componentNodesMap,
      componentDependencies,
      containerNodesMap,
      containerDependencies,
      fileLevelNodesMap,
      fileLevelDependencies,
    };
  }

  private ensureCsprojContainers(
    csprojFiles: CsprojFile[],
    containerNodesMap: Map<string, SystemNode>
  ) {
    const register = (relativePath: string) => {
      const { containerId, displayName } = resolveContainerFromPath(
        relativePath,
        this.resolveOptions
      );
      if (containerNodesMap.has(containerId)) return;

      containerNodesMap.set(containerId, {
        entityRef: EntityRef.child(this.parentRef, containerId),
        type: classifyCSharpContainer(displayName, containerId),
        name: `${displayName.charAt(0).toUpperCase()}${displayName.slice(1)} Service`,
        isTest: false,
      });
    };

    for (const csproj of csprojFiles) {
      const fromPath = csproj.relativePath.replace(/\\/g, '/');
      register(fromPath);
      for (const refPath of parseCsprojProjectReferences(csproj.content)) {
        register(resolveCsprojReferencePath(fromPath, refPath));
      }
    }
  }
}
