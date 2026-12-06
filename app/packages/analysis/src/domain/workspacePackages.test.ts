import { describe, it, expect } from 'vitest';
import { enrichWorkspaceWithExternals, type SystemSchema } from '@archlens/core';
import {
  buildWorkspacePackageEntryIndex,
  buildWorkspacePackageIndex,
  isRelativeImport,
  packageNameFromSpecifier,
  resolveWorkspacePackageContainer,
} from './workspacePackages';
import { ModelExtractor } from './modelExtractor';
import { componentMapKey } from './containerGrouping';

describe('workspacePackages', () => {
  it('detects relative imports', () => {
    expect(isRelativeImport('./App')).toBe(true);
    expect(isRelativeImport('../core/foo')).toBe(true);
    expect(isRelativeImport('@archlens/core')).toBe(false);
    expect(isRelativeImport('path')).toBe(false);
  });

  it('extracts scoped and unscoped package names from module specifiers', () => {
    expect(packageNameFromSpecifier('@archlens/core')).toBe('@archlens/core');
    expect(packageNameFromSpecifier('@archlens/core/rules/graph')).toBe('@archlens/core');
    expect(packageNameFromSpecifier('lodash-es')).toBe('lodash-es');
    expect(packageNameFromSpecifier('lodash-es/debounce')).toBe('lodash-es');
    expect(packageNameFromSpecifier('./relative')).toBeNull();
    expect(packageNameFromSpecifier('../relative')).toBeNull();
  });

  it('builds a package-name → container-id index from source paths and package.json names', () => {
    const index = buildWorkspacePackageIndex(
      [
        'app/packages/core/src/index.ts',
        'app/packages/canvas/src/App.tsx',
        'app/packages/cli/src/cli/archlens.ts',
      ],
      {},
      packageDir => {
        const names: Record<string, string> = {
          'app/packages/core': '@archlens/core',
          'app/packages/canvas': '@archlens/canvas',
          'app/packages/cli': '@archlens/cli',
        };
        return names[packageDir] ?? null;
      }
    );

    expect(index.get('@archlens/core')).toBe('core');
    expect(index.get('@archlens/canvas')).toBe('canvas');
    expect(index.get('@archlens/cli')).toBe('cli');
    expect(resolveWorkspacePackageContainer('@archlens/core', index)).toBe('core');
    expect(resolveWorkspacePackageContainer('@archlens/core/rules/graph', index)).toBe('core');
    expect(resolveWorkspacePackageContainer('react', index)).toBeNull();
  });
});

describe('ModelExtractor workspace package imports', () => {
  const packageIndex = new Map([
    ['@archlens/core', 'core'],
    ['@archlens/cli', 'cli'],
  ]);

  it('creates inter-container edges for workspace package imports', () => {
    const extractor = new ModelExtractor('blueprint/app', { workspacePackageIndex: packageIndex });
    const { containerDependencies, componentDependencies } = extractor.extractGraph([
      {
        filePath: 'app/packages/canvas/src/App.tsx',
        relativePath: 'app/packages/canvas/src/App.tsx',
        baseName: 'App',
        isTestFile: false,
        imports: [{ moduleSpecifier: '@archlens/core' }],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'app/packages/core/src/index.ts',
        relativePath: 'app/packages/core/src/index.ts',
        baseName: 'index',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'app/packages/core/src/rules/graph.ts',
        relativePath: 'app/packages/core/src/rules/graph.ts',
        baseName: 'graph',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ]);

    expect(
      containerDependencies.some(
        d =>
          d.from === 'blueprint/app/canvas' &&
          d.to === 'blueprint/app/core' &&
          d.type === 'inter-container'
      )
    ).toBe(true);

    expect(
      componentDependencies.some(
        d =>
          d.from === 'blueprint/app/canvas/app' &&
          d.to === 'blueprint/app/core/index' &&
          d.type === 'direct-call'
      )
    ).toBe(true);
  });

  it('resolves workspace package subpath imports to target components', () => {
    const extractor = new ModelExtractor('blueprint/app', { workspacePackageIndex: packageIndex });
    const { componentDependencies } = extractor.extractGraph([
      {
        filePath: 'app/packages/canvas/src/App.tsx',
        relativePath: 'app/packages/canvas/src/App.tsx',
        baseName: 'App',
        isTestFile: false,
        imports: [{ moduleSpecifier: '@archlens/core/rules/graph' }],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'app/packages/core/src/rules/graph.ts',
        relativePath: 'app/packages/core/src/rules/graph.ts',
        baseName: 'graph',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ]);

    expect(
      componentDependencies.some(
        d => d.from === 'blueprint/app/canvas/app' && d.to === 'blueprint/app/core/rules'
      )
    ).toBe(true);
  });

  it('does not treat Node built-ins as local cross-container imports', () => {
    const extractor = new ModelExtractor('blueprint/app', { workspacePackageIndex: packageIndex });
    const { containerDependencies } = extractor.extractGraph([
      {
        filePath: 'app/packages/cli/scripts/copyTreeSitterWasms.ts',
        relativePath: 'app/packages/cli/scripts/copyTreeSitterWasms.ts',
        baseName: 'copyTreeSitterWasms',
        isTestFile: false,
        imports: [{ moduleSpecifier: 'path' }, { moduleSpecifier: 'fs' }],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'app/packages/core/src/rules/path.ts',
        relativePath: 'app/packages/core/src/rules/path.ts',
        baseName: 'path',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ]);

    expect(
      containerDependencies.some(
        d => d.from === 'blueprint/app/cli' && d.to === 'blueprint/app/core'
      )
    ).toBe(false);
  });

  it('still resolves relative imports within and across containers', () => {
    const extractor = new ModelExtractor('blueprint/app');
    const { componentDependencies } = extractor.extractGraph([
      {
        filePath: 'app/packages/canvas/src/db/db.ts',
        relativePath: 'app/packages/canvas/src/db/db.ts',
        baseName: 'db',
        isTestFile: false,
        imports: [{ moduleSpecifier: '../App' }],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'app/packages/canvas/src/App.tsx',
        relativePath: 'app/packages/canvas/src/App.tsx',
        baseName: 'App',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ]);

    expect(
      componentDependencies.some(d => d.from.includes('/canvas/db') && d.to.includes('/canvas/app'))
    ).toBe(true);
    expect(componentMapKey('canvas', 'app')).toBe('canvas/app');
  });

  it('links Rust workspace crates across :: imports using hyphen-to-underscore normalization', () => {
    const resolveOptions = {
      workspacePackageRoots: ['crates'],
      isPackageRoot: (dir: string) =>
        dir === 'crates/ticker-protocol' || dir === 'crates/ticker-worker',
    };
    const sourcePaths = ['crates/ticker-protocol/src/lib.rs', 'crates/ticker-worker/src/lib.rs'];
    const packageIndex = buildWorkspacePackageIndex(sourcePaths, resolveOptions, dir =>
      dir === 'crates/ticker-protocol' ? 'ticker-protocol' : 'ticker-worker'
    );
    const entryIndex = buildWorkspacePackageEntryIndex(sourcePaths, resolveOptions);

    expect(resolveWorkspacePackageContainer('ticker_protocol::TickerPayload', packageIndex)).toBe(
      'ticker-protocol'
    );
    expect(entryIndex.get('ticker-protocol')).toBe('lib');

    const extractor = new ModelExtractor('blueprint/crates', {
      ...resolveOptions,
      workspacePackageIndex: packageIndex,
      workspacePackageEntryIndex: entryIndex,
    });
    const { containerDependencies, componentDependencies } = extractor.extractGraph([
      {
        filePath: 'crates/ticker-worker/src/lib.rs',
        relativePath: 'crates/ticker-worker/src/lib.rs',
        baseName: 'lib',
        isTestFile: false,
        imports: [{ moduleSpecifier: 'ticker_protocol::TickerPayload' }],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: 'crates/ticker-protocol/src/lib.rs',
        relativePath: 'crates/ticker-protocol/src/lib.rs',
        baseName: 'lib',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ]);

    expect(containerDependencies).toContainEqual({
      from: 'blueprint/crates/ticker-worker',
      to: 'blueprint/crates/ticker-protocol',
      type: 'inter-container',
    });
    expect(componentDependencies).toContainEqual({
      from: 'blueprint/crates/ticker-worker/lib',
      to: 'blueprint/crates/ticker-protocol/lib',
      type: 'direct-call',
      description: 'ticker_protocol',
    });
  });
});

describe('workspace package imports and externals pass', () => {
  it('materializes cross-container package targets as externals on component diagrams', () => {
    const canvasComponents: SystemSchema = {
      entityRef: 'blueprint/app/canvas',
      name: 'Canvas Components',
      version: '1.0.0',
      level: 'component',
      nodes: [
        {
          entityRef: 'blueprint/app/canvas/app',
          type: 'gateway-api',
          name: 'App Service',
        },
      ],
      dependencies: [
        {
          from: 'blueprint/app/canvas/app',
          to: 'blueprint/app/core/index',
          type: 'direct-call',
        },
      ],
    };

    const coreComponents: SystemSchema = {
      entityRef: 'blueprint/app/core',
      name: 'Core Components',
      version: '1.0.0',
      level: 'component',
      nodes: [
        {
          entityRef: 'blueprint/app/core/index',
          type: 'background-worker',
          name: 'index Service',
        },
      ],
      dependencies: [],
    };

    const containers: SystemSchema = {
      entityRef: 'blueprint/app',
      name: 'App Containers',
      version: '1.0.0',
      level: 'container',
      nodes: [
        { entityRef: 'blueprint/app/canvas', type: 'container', name: 'Canvas Service' },
        { entityRef: 'blueprint/app/core', type: 'container', name: 'Core Service' },
      ],
      dependencies: [
        {
          from: 'blueprint/app/canvas',
          to: 'blueprint/app/core',
          type: 'inter-container',
        },
      ],
    };

    const loaded = [
      { path: 'containers.yaml', name: 'Containers', schema: containers },
      { path: 'canvas-components.yaml', name: 'Canvas', schema: canvasComponents },
      { path: 'core-components.yaml', name: 'Core', schema: coreComponents },
    ];

    const enriched = enrichWorkspaceWithExternals(loaded, {
      mode: 'unresolved',
      enrichLevels: ['component'],
    });

    const canvasPkg = enriched.find(s => s.path === 'canvas-components.yaml')!.schema;
    expect(
      canvasPkg.nodes.find(n => n.entityRef === 'blueprint/app/core/index' && n.external)
    ).toMatchObject({
      name: expect.stringContaining('External'),
    });
  });
});
