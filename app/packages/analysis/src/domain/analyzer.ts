import type { CodebaseParserPort, AnalysisFileSystemPort, LoggerPort } from './ports';
import { ModelExtractor } from './modelExtractor';
import { ContextLevelWriter } from '../writers/contextLevelWriter';
import { ContainerLevelWriter } from '../writers/containerLevelWriter';
import { ComponentLevelWriter } from '../writers/componentLevelWriter';
import { DEFAULT_BLUEPRINTS_DIR, type SystemNode, type SourceProvenance } from '@archlens/core';
import type { ParsedSourceFile } from './types';
import { DEFAULT_ANALYSIS_OPTIONS, type AnalysisOptions } from './analysisOptions';
import {
  discoverSystems,
  partitionFilesBySystem,
  type DiscoveredSystem,
} from './systemDiscovery/index';
import { parseCargoPackageName } from './systemDiscovery/helpers';
import { resolveBlueprintOutputSegment, resolveSystemEntityRef } from './entityRefContext';
import { throwIfAborted } from './cancellation';
import {
  attachForensicsToSchema,
  aggregateNodeForensics,
  fileMetricsToNodeForensics,
  normalizeFilePath,
} from '../forensics/attachForensics';
import type { FileMetrics } from '../forensics/types';
import { applyExternalDependenciesPass } from '../writers/externalDependenciesPass';
import { discoverCsprojFiles } from './discoverCsprojFiles';
import { buildWorkspacePackageEntryIndex, buildWorkspacePackageIndex } from './workspacePackages';
import { DEFAULT_WORKSPACE_PACKAGE_ROOTS } from './containerGrouping';
import { isPythonSourcePath, parsePythonPackageRootsFromPyproject } from './pythonDependencies';
export interface CodebaseAnalyzerDependencies {
  parser: CodebaseParserPort;
  fileSystem: AnalysisFileSystemPort;
  logger: LoggerPort;
  analysisOptions?: AnalysisOptions;
}

export interface RunAnalysisOptions {
  /** When set, component/container/context nodes are enriched before write. */
  forensicsByPath?: ReadonlyMap<string, FileMetrics>;
  /** Git provenance stamped onto every emitted schema (`metadata.source`). */
  source?: SourceProvenance;
}

export class CodebaseAnalyzer {
  private analysisOptions: AnalysisOptions;

  constructor(private deps: CodebaseAnalyzerDependencies) {
    this.analysisOptions = {
      ...DEFAULT_ANALYSIS_OPTIONS,
      ...(deps.analysisOptions ?? {}),
    };
  }

  private getMeaningfulName(sourceFiles: ParsedSourceFile[], globPattern: string): string {
    const topNamespaces: string[] = [];
    sourceFiles.forEach(file => {
      if (file.namespaces) {
        file.namespaces.forEach((ns: string) => {
          const firstPart = ns.split('.')[0];
          if (firstPart) {
            topNamespaces.push(firstPart);
          }
        });
      }
    });

    if (topNamespaces.length > 0) {
      const freqMap = new Map<string, number>();
      let maxCount = 0;
      let mostFreqName = '';
      topNamespaces.forEach(name => {
        const count = (freqMap.get(name) || 0) + 1;
        freqMap.set(name, count);
        if (count > maxCount) {
          maxCount = count;
          mostFreqName = name;
        }
      });
      if (mostFreqName) {
        return mostFreqName;
      }
    }

    try {
      const baseDir = globPattern.split('**')[0].replace(/\/$/, '').replace(/\\$/, '');
      const scanDir = baseDir
        ? this.deps.fileSystem.getAbsolutePath(
            this.deps.fileSystem.getCurrentWorkingDirectory(),
            baseDir
          )
        : this.deps.fileSystem.getCurrentWorkingDirectory();

      let pkgPath = this.deps.fileSystem.getAbsolutePath(scanDir, 'package.json');
      if (!this.deps.fileSystem.exists(pkgPath)) {
        pkgPath = this.deps.fileSystem.getAbsolutePath(
          this.deps.fileSystem.getCurrentWorkingDirectory(),
          'package.json'
        );
      }

      if (this.deps.fileSystem.exists(pkgPath)) {
        const name = this.deps.fileSystem.readPackageJsonName(pkgPath);
        if (name && name !== 'root') {
          const nameWithoutScope = name.includes('/') ? name.split('/')[1] : name;
          return nameWithoutScope;
        }
      }
    } catch {}

    try {
      const baseDir = globPattern.split('**')[0].replace(/\/$/, '').replace(/\\$/, '');
      if (baseDir) {
        const baseName = baseDir.split(/[\\/]/).filter(Boolean).pop();
        if (baseName) {
          return baseName;
        }
      }
    } catch {}

    const parts = this.deps.fileSystem.getCurrentWorkingDirectory().split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || 'blueprint';
  }

  private enrichMapsWithForensics(
    componentNodesMap: Map<string, SystemNode>,
    containerNodesMap: Map<string, SystemNode>,
    fileLevelNodesMap: Map<string, SystemNode>,
    forensicsByPath: ReadonlyMap<string, FileMetrics>
  ): SystemNode[] {
    for (const [key, node] of componentNodesMap) {
      const memberFilepaths = node.properties?.memberFilepaths;
      if (Array.isArray(memberFilepaths) && memberFilepaths.length > 1) {
        const childNodes = memberFilepaths
          .filter((path): path is string => typeof path === 'string')
          .map(filepath => {
            const metrics = forensicsByPath.get(normalizeFilePath(filepath));
            return metrics ? { forensics: fileMetricsToNodeForensics(metrics) } : null;
          })
          .filter((entry): entry is { forensics: NonNullable<SystemNode['forensics']> } => !!entry);
        const forensics = aggregateNodeForensics(
          childNodes.map(
            entry =>
              ({
                entityRef: 'rollup',
                type: 'code-module',
                name: 'rollup',
                forensics: entry.forensics,
              }) satisfies SystemNode
          )
        );
        if (forensics) {
          componentNodesMap.set(key, { ...node, forensics });
        }
        continue;
      }

      const filepath = node.properties?.filepath;
      if (typeof filepath !== 'string') continue;
      const metrics = forensicsByPath.get(normalizeFilePath(filepath));
      if (!metrics) continue;
      componentNodesMap.set(key, {
        ...node,
        forensics: fileMetricsToNodeForensics(metrics),
      });
    }

    for (const [key, node] of fileLevelNodesMap) {
      const filepath = node.properties?.filepath;
      if (typeof filepath !== 'string') continue;
      const metrics = forensicsByPath.get(normalizeFilePath(filepath));
      if (!metrics) continue;
      fileLevelNodesMap.set(key, {
        ...node,
        forensics: fileMetricsToNodeForensics(metrics),
      });
    }

    const componentNodes = Array.from(componentNodesMap.values());
    for (const [key, node] of containerNodesMap) {
      const rolled = attachForensicsToSchema(
        {
          name: 'containers',
          version: '1.0.0',
          level: 'container',
          nodes: [node],
          dependencies: [],
        },
        forensicsByPath,
        { componentNodes }
      );
      const enriched = rolled.nodes[0];
      if (enriched?.forensics) {
        containerNodesMap.set(key, { ...node, forensics: enriched.forensics });
      }
    }

    return componentNodes;
  }

  private collectPythonPackageRoots(
    cwd: string,
    systemRootPath: string,
    files: readonly ParsedSourceFile[]
  ): string[] {
    const pythonFiles = files.filter(file => isPythonSourcePath(file.relativePath));
    if (pythonFiles.length === 0) return [];

    const candidateDirs = new Set<string>(['']);
    const normalizedSystemRoot = systemRootPath
      .replace(/\\/g, '/')
      .split('/')
      .filter(Boolean)
      .join('/');
    if (normalizedSystemRoot) candidateDirs.add(normalizedSystemRoot);

    for (const file of pythonFiles) {
      const segments = file.relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
      for (let i = 1; i < segments.length; i++) {
        candidateDirs.add(segments.slice(0, i).join('/'));
      }
    }

    const roots = new Set<string>();
    for (const dir of candidateDirs) {
      const pyprojectPath = dir
        ? this.deps.fileSystem.getAbsolutePath(cwd, dir, 'pyproject.toml')
        : this.deps.fileSystem.getAbsolutePath(cwd, 'pyproject.toml');
      const pyprojectText = this.deps.fileSystem.readText(pyprojectPath);
      if (!pyprojectText) continue;
      for (const root of parsePythonPackageRootsFromPyproject(pyprojectText, dir)) {
        roots.add(root);
      }
    }
    return [...roots];
  }

  async runAnalysis(
    contextName: string,
    outputDir: string,
    globPattern: string = 'src/**/*.{ts,tsx}',
    signal?: AbortSignal,
    options: RunAnalysisOptions = {}
  ): Promise<DiscoveredSystem[]> {
    throwIfAborted(signal);
    this.deps.logger.info('🚀 Starting Multi-Level Codebase Analysis...');

    const sourceFiles = await this.deps.parser.parseSourceFiles(globPattern, signal);
    throwIfAborted(signal);

    const fallbackName = this.getMeaningfulName(sourceFiles, globPattern);
    const cwd = this.deps.fileSystem.getCurrentWorkingDirectory();

    const systems = discoverSystems(cwd, this.deps.fileSystem, {
      systems: this.analysisOptions.systems,
      fallbackId: fallbackName,
      systemName: this.analysisOptions.systemName,
      productName: this.analysisOptions.systemName ? contextName : undefined,
    });

    const workspacePackageRoots = [
      ...new Set([
        ...DEFAULT_WORKSPACE_PACKAGE_ROOTS,
        ...systems
          .filter(s => s.kind === 'workspace' || s.kind === 'config')
          .map(s => s.rootPath)
          .filter(Boolean),
      ]),
    ];

    const partitioned = partitionFilesBySystem(sourceFiles, systems);
    const csprojFiles = discoverCsprojFiles(
      globPattern,
      this.deps.fileSystem,
      this.analysisOptions
    );
    const partitionedCsproj = partitionFilesBySystem(csprojFiles, systems);
    const rootDir = this.deps.fileSystem.getAbsolutePath(outputDir || DEFAULT_BLUEPRINTS_DIR);
    if (!this.deps.fileSystem.exists(rootDir)) this.deps.fileSystem.mkdir(rootDir);

    const contextWriter = new ContextLevelWriter(this.deps.fileSystem, this.deps.logger);
    const containerWriter = new ContainerLevelWriter(this.deps.fileSystem, this.deps.logger);
    const componentWriter = new ComponentLevelWriter(this.deps.fileSystem, this.deps.logger);

    const emittedSystems = systems.filter(system => {
      const files = partitioned.get(system.id) || [];
      // Always keep the product hub on the context diagram, even with no source files.
      return (
        files.length > 0 ||
        system.kind === 'fallback' ||
        system.kind === 'product' ||
        (system.kind === 'config' && !system.rootPath)
      );
    });

    const allComponentNodes: SystemNode[] = [];
    const forensicsByPath = options.forensicsByPath;

    for (const system of emittedSystems) {
      throwIfAborted(signal);

      if (system.kind === 'product') {
        // Hub is context-only; containers live under workspace/standalone systems.
        continue;
      }

      const files = partitioned.get(system.id) || [];
      const systemCsprojFiles = partitionedCsproj.get(system.id) || [];

      this.deps.logger.info(
        `📦 System [${system.id}] (${system.kind}) - ${files.length} source file(s)`
      );

      const parentRef = resolveSystemEntityRef(contextName, system.id);
      const resolveOptions = {
        rollupModules: this.analysisOptions.rollupModules,
        workspacePackageRoots: workspacePackageRoots.length > 0 ? workspacePackageRoots : undefined,
        isPackageRoot: (packageDirRelative: string) =>
          this.deps.fileSystem.exists(
            this.deps.fileSystem.getAbsolutePath(cwd, packageDirRelative, 'package.json')
          ) ||
          this.deps.fileSystem.exists(
            this.deps.fileSystem.getAbsolutePath(cwd, packageDirRelative, 'Cargo.toml')
          ),
      };
      const sourcePaths = files.map(file => file.relativePath);
      const workspacePackageIndex = buildWorkspacePackageIndex(
        sourcePaths,
        resolveOptions,
        packageDirRelative => {
          const npmName = this.deps.fileSystem.readPackageJsonName(
            this.deps.fileSystem.getAbsolutePath(cwd, packageDirRelative, 'package.json')
          );
          if (npmName) return npmName;

          const cargoText = this.deps.fileSystem.readText(
            this.deps.fileSystem.getAbsolutePath(cwd, packageDirRelative, 'Cargo.toml')
          );
          return cargoText ? parseCargoPackageName(cargoText) : null;
        }
      );
      const workspacePackageEntryIndex = buildWorkspacePackageEntryIndex(
        sourcePaths,
        resolveOptions
      );
      const pythonPackageRoots = this.collectPythonPackageRoots(cwd, system.rootPath, files);
      const extractor = new ModelExtractor(parentRef, {
        ...resolveOptions,
        workspacePackageIndex,
        workspacePackageEntryIndex,
        ...(pythonPackageRoots.length > 0 ? { pythonPackageRoots } : {}),
      });
      const {
        componentNodesMap,
        componentDependencies,
        containerNodesMap,
        containerDependencies,
        fileLevelNodesMap,
        fileLevelDependencies,
      } = extractor.extractGraph(files, systemCsprojFiles);

      if (forensicsByPath && forensicsByPath.size > 0) {
        allComponentNodes.push(
          ...this.enrichMapsWithForensics(
            componentNodesMap,
            containerNodesMap,
            fileLevelNodesMap,
            forensicsByPath
          )
        );
      } else {
        allComponentNodes.push(...componentNodesMap.values());
      }

      const blueprintsDir = this.deps.fileSystem.getAbsolutePath(
        rootDir,
        resolveBlueprintOutputSegment(contextName, system.id)
      );
      if (!this.deps.fileSystem.exists(blueprintsDir)) this.deps.fileSystem.mkdir(blueprintsDir);

      await containerWriter.write(
        blueprintsDir,
        contextName,
        system.id,
        containerNodesMap,
        containerDependencies,
        options.source
      );

      throwIfAborted(signal);

      await componentWriter.write(
        blueprintsDir,
        contextName,
        system.id,
        componentNodesMap,
        componentDependencies,
        containerNodesMap,
        options.source,
        fileLevelNodesMap,
        fileLevelDependencies
      );
    }

    throwIfAborted(signal);
    const contextWriteOptions = {
      ...(forensicsByPath && forensicsByPath.size > 0
        ? { forensicsComponentNodes: allComponentNodes }
        : {}),
      ...(options.source ? { source: options.source } : {}),
    };
    await contextWriter.writeSystems(
      rootDir,
      contextName,
      emittedSystems.map(s => ({
        entityRef: s.id,
        displayName: s.displayName,
        rootPath: s.rootPath,
        productId: s.productId,
        isProductHub: s.kind === 'product' || s.kind === 'fallback',
      })),
      Object.keys(contextWriteOptions).length > 0 ? contextWriteOptions : undefined
    );

    throwIfAborted(signal);
    await applyExternalDependenciesPass(rootDir, this.deps.fileSystem, this.deps.logger);

    throwIfAborted(signal);
    this.deps.logger.info(`✅ Multi-level structural blueprint generation complete.`);
    return systems;
  }
}
