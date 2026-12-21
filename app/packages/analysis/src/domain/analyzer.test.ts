import { vi, describe, it, expect, beforeEach } from 'vitest';
import { CodebaseAnalyzer } from './analyzer';
import { MockParser, MockFileSystem, MockLogger } from '../test/fakes';

const mockContextWrite = vi.fn();
const mockContextWriteSystems = vi.fn();
const mockContainerWrite = vi.fn();
const mockComponentWrite = vi.fn();

vi.mock('../writers/contextLevelWriter.ts', () => {
  return {
    ContextLevelWriter: class {
      write = mockContextWrite;
      writeSystems = mockContextWriteSystems;
    },
  };
});

vi.mock('../writers/containerLevelWriter.ts', () => {
  return {
    ContainerLevelWriter: class {
      write = mockContainerWrite;
    },
  };
});

vi.mock('../writers/componentLevelWriter.ts', () => {
  return {
    ComponentLevelWriter: class {
      write = mockComponentWrite;
    },
  };
});

describe('CodebaseAnalyzer Domain Service', () => {
  let parser: MockParser;
  let fileSystem: MockFileSystem;
  let logger: MockLogger;
  let analyzer: CodebaseAnalyzer;

  beforeEach(() => {
    vi.clearAllMocks();
    parser = new MockParser();
    fileSystem = new MockFileSystem();
    logger = new MockLogger();
    fileSystem.existingFiles.add('/workspace/package.json');
    analyzer = new CodebaseAnalyzer({ parser, fileSystem, logger });
  });

  it('should correctly run analysis and delegate to writers', async () => {
    parser.files = [
      {
        filePath: '/workspace/src/domain/graph.ts',
        relativePath: 'src/domain/graph.ts',
        baseName: 'graph',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: '/workspace/src/adapters/Canvas.tsx',
        relativePath: 'src/adapters/Canvas.tsx',
        baseName: 'Canvas',
        isTestFile: false,
        imports: [{ moduleSpecifier: 'react' }, { moduleSpecifier: '../domain/graph' }],
        newExpressions: [],
        callExpressions: ['fetch'],
      },
    ];

    await analyzer.runAnalysis('test-pkg', 'blueprints');

    expect(mockContextWriteSystems).toHaveBeenCalledTimes(1);
    expect(mockContextWriteSystems).toHaveBeenCalledWith(
      '/workspace/blueprints',
      'test-pkg',
      [
        {
          entityRef: 'test-pkg',
          displayName: 'Test Pkg',
          rootPath: '',
          productId: 'test-pkg',
          isProductHub: true,
        },
      ],
      undefined
    );

    expect(mockContainerWrite).toHaveBeenCalledTimes(1);
    const containerArgs = mockContainerWrite.mock.calls[0];
    expect(containerArgs[0]).toBe('/workspace/blueprints/test-pkg/system');
    expect(containerArgs[1]).toBe('test-pkg');
    expect(containerArgs[2]).toBe('test-pkg');
    const containerNodesMap = containerArgs[3];
    expect(containerNodesMap.has('domain')).toBe(true);
    expect(containerNodesMap.has('adapters')).toBe(true);

    expect(mockComponentWrite).toHaveBeenCalledTimes(1);
    const componentArgs = mockComponentWrite.mock.calls[0];
    expect(componentArgs[0]).toBe('/workspace/blueprints/test-pkg/system');
    expect(componentArgs[1]).toBe('test-pkg');
    expect(componentArgs[2]).toBe('test-pkg');
    const componentNodesMap = componentArgs[3];
    expect(componentNodesMap.has('domain/graph')).toBe(true);
    expect(componentNodesMap.has('adapters/canvas')).toBe(true);
  });

  it('splits complex monorepos into multiple systems from workspaces', async () => {
    fileSystem.textFiles.set(
      '/workspace/package.json',
      JSON.stringify({ name: 'backstage', workspaces: ['packages/*', 'plugins/*'] })
    );
    fileSystem.textFiles.set(
      '/workspace/microsite/package.json',
      JSON.stringify({ name: 'microsite' })
    );
    fileSystem.directories.set('/workspace', ['packages', 'plugins', 'microsite', 'docs']);
    fileSystem.existingFiles.add('/workspace/packages/catalog/package.json');
    fileSystem.existingFiles.add('/workspace/plugins/search/package.json');

    parser.files = [
      {
        filePath: '/workspace/packages/catalog/src/index.ts',
        relativePath: 'packages/catalog/src/index.ts',
        baseName: 'index',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: '/workspace/plugins/search/src/plugin.ts',
        relativePath: 'plugins/search/src/plugin.ts',
        baseName: 'plugin',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: '/workspace/microsite/src/pages/index.tsx',
        relativePath: 'microsite/src/pages/index.tsx',
        baseName: 'index',
        isTestFile: false,
        imports: [{ moduleSpecifier: 'react' }],
        newExpressions: [],
        callExpressions: [],
      },
    ];

    await analyzer.runAnalysis('backstage', 'blueprints');

    expect(mockContextWriteSystems).toHaveBeenCalledTimes(1);
    const systemsArg = mockContextWriteSystems.mock.calls[0][2] as Array<{
      entityRef: string;
      productId: string;
      isProductHub?: boolean;
    }>;
    expect(systemsArg.map(s => s.entityRef).sort()).toEqual([
      'backstage',
      'microsite',
      'packages',
      'plugins',
    ]);
    expect(systemsArg.find(s => s.entityRef === 'backstage')?.isProductHub).toBe(true);
    expect(systemsArg.every(s => s.productId === 'backstage')).toBe(true);
    expect(mockContainerWrite.mock.calls.map(c => c[0]).sort()).toEqual([
      '/workspace/blueprints/backstage/microsite',
      '/workspace/blueprints/backstage/packages',
      '/workspace/blueprints/backstage/plugins',
    ]);
  });

  it('uses --system-name for multi-repo product membership', async () => {
    parser.files = [
      {
        filePath: '/workspace/src/api.ts',
        relativePath: 'src/api.ts',
        baseName: 'api',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ];

    analyzer = new CodebaseAnalyzer({
      parser,
      fileSystem,
      logger,
      analysisOptions: { ignore: [], include: [], systems: [], systemName: 'frontend-api' },
    });

    await analyzer.runAnalysis('acme', 'blueprints');

    expect(mockContextWriteSystems).toHaveBeenCalledTimes(1);
    expect(mockContextWriteSystems).toHaveBeenCalledWith(
      '/workspace/blueprints',
      'acme',
      [
        {
          entityRef: 'acme',
          displayName: 'Acme',
          rootPath: '',
          productId: 'acme',
          isProductHub: true,
        },
        {
          entityRef: 'frontend-api',
          displayName: 'Frontend Api',
          rootPath: '',
          productId: 'acme',
          isProductHub: false,
        },
      ],
      undefined
    );
    expect(mockContainerWrite.mock.calls[0]?.[0]).toBe('/workspace/blueprints/acme/frontend-api');
  });

  it('should not throw if analyzing an empty file set', async () => {
    parser.files = [];
    await expect(analyzer.runAnalysis('test-pkg', 'blueprints')).resolves.not.toThrow();
  });

  it('writes to .archlens/blueprints when the output directory is omitted', async () => {
    parser.files = [];
    await analyzer.runAnalysis('test-pkg', '');
    expect(fileSystem.createdDirs.has('/workspace/.archlens/blueprints')).toBe(true);
  });

  it('attaches forensics onto component and container nodes when metrics are provided', async () => {
    parser.files = [
      {
        filePath: '/workspace/src/domain/graph.ts',
        relativePath: 'src/domain/graph.ts',
        baseName: 'graph',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ];

    const forensicsByPath = new Map([
      [
        'src/domain/graph.ts',
        {
          path: 'src/domain/graph.ts',
          complexity: 22,
          loc: 40,
          sloc: 30,
          churn: 7,
          authorCount: 1,
          topAuthorPercent: 1,
          coupledFiles: [],
          hotspotScore: 0.85,
          classifications: ['hotspot' as const, 'knowledge-silo' as const],
          sinceDays: 45,
        },
      ],
    ]);

    await analyzer.runAnalysis('test-pkg', 'blueprints', 'src/**/*.ts', undefined, {
      forensicsByPath,
    });

    const componentNodesMap = mockComponentWrite.mock.calls[0][3] as Map<
      string,
      { forensics?: { complexity?: number; hotspotScore?: number; sinceDays?: number } }
    >;
    const graph = componentNodesMap.get('domain/graph');
    expect(graph?.forensics?.complexity).toBe(22);
    expect(graph?.forensics?.hotspotScore).toBe(0.85);
    expect(graph?.forensics?.sinceDays).toBe(45);

    const containerNodesMap = mockContainerWrite.mock.calls[0][3] as Map<
      string,
      { forensics?: { hotspotCount?: number; fileCount?: number; sinceDays?: number } }
    >;
    expect(containerNodesMap.get('domain')?.forensics?.fileCount).toBe(1);
    expect(containerNodesMap.get('domain')?.forensics?.hotspotCount).toBe(1);
    expect(containerNodesMap.get('domain')?.forensics?.sinceDays).toBe(45);

    expect(mockContextWriteSystems).toHaveBeenCalledWith(
      '/workspace/blueprints',
      'test-pkg',
      expect.any(Array),
      expect.objectContaining({
        forensicsComponentNodes: expect.any(Array),
      })
    );
  });

  it('attaches forensics onto file-level nodes that drill-down diagrams render', async () => {
    parser.files = [
      {
        filePath: '/workspace/src/writers/baseWriter.ts',
        relativePath: 'src/writers/baseWriter.ts',
        baseName: 'baseWriter',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
      {
        filePath: '/workspace/src/writers/containerLevelWriter.ts',
        relativePath: 'src/writers/containerLevelWriter.ts',
        baseName: 'containerLevelWriter',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ];

    const metricsFor = (relativePath: string, churn: number) => ({
      path: relativePath,
      complexity: 4,
      loc: 20,
      sloc: 16,
      churn,
      authorCount: 1,
      topAuthorPercent: 1,
      coupledFiles: [],
      hotspotScore: 0.4,
      classifications: [] as const,
      sinceDays: 365,
    });

    await analyzer.runAnalysis('test-pkg', 'blueprints', 'src/**/*.ts', undefined, {
      forensicsByPath: new Map([
        ['src/writers/baseWriter.ts', metricsFor('src/writers/baseWriter.ts', 11)],
        [
          'src/writers/containerLevelWriter.ts',
          metricsFor('src/writers/containerLevelWriter.ts', 6),
        ],
      ]),
    });

    const fileLevelNodes = mockComponentWrite.mock.calls[0]?.[7] as Map<
      string,
      { properties?: { filepath?: string }; forensics?: { churn?: number } }
    >;
    const byPath = new Map(
      [...fileLevelNodes.values()].map(node => [node.properties?.filepath, node.forensics?.churn])
    );
    expect([...byPath.keys()]).toEqual(
      expect.arrayContaining(['src/writers/baseWriter.ts', 'src/writers/containerLevelWriter.ts'])
    );
    expect(byPath.get('src/writers/baseWriter.ts')).toBe(11);
    expect(byPath.get('src/writers/containerLevelWriter.ts')).toBe(6);
  });

  it('stops when the abort signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      analyzer.runAnalysis('test-pkg', 'blueprints', 'src/**/*.ts', controller.signal)
    ).rejects.toMatchObject({ name: 'CancellationError' });
    expect(mockContextWriteSystems).not.toHaveBeenCalled();
  });

  it('does not suppress default workspace package roots when a nested config rootPath is configured', async () => {
    fileSystem.existingFiles.add('/workspace/services/billing/packages/auth/package.json');
    parser.files = [
      {
        filePath: '/workspace/services/billing/packages/auth/src/domain/service.ts',
        relativePath: 'services/billing/packages/auth/src/domain/service.ts',
        baseName: 'service',
        isTestFile: false,
        imports: [],
        newExpressions: [],
        callExpressions: [],
      },
    ];

    analyzer = new CodebaseAnalyzer({
      parser,
      fileSystem,
      logger,
      analysisOptions: {
        ignore: [],
        include: [],
        systems: ['services/billing'],
      },
    });

    await analyzer.runAnalysis('acme', 'blueprints');

    expect(mockContainerWrite).toHaveBeenCalledTimes(1);
    const containerNodesMap = mockContainerWrite.mock.calls[0]![3] as Map<string, unknown>;
    expect(containerNodesMap.has('auth')).toBe(true);
  });
});
