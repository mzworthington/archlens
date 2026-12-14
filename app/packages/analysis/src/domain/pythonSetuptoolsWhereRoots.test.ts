import { describe, it, expect } from 'vitest';
import {
  buildPythonModuleIndex,
  inferPythonPackageRoots,
  modulePathFromPythonFile,
  parsePythonPackageRootsFromPyproject,
  resolvePythonImport,
  resolvePythonPackageRoots,
} from './pythonDependencies';
import { ModelExtractor } from './modelExtractor';
import { CodebaseAnalyzer } from './analyzer';
import type { AnalysisFileSystemPort } from './ports';
import type { ParsedSourceFile } from './types';
import { EntityRef } from '@archlens/core';

function file(path: string, imports: { moduleSpecifier: string }[] = []): ParsedSourceFile {
  const baseName = path.split('/').pop()!.replace(/\.py$/, '');
  return {
    filePath: path,
    relativePath: path,
    baseName,
    isTestFile: false,
    imports,
    newExpressions: [],
    callExpressions: [],
    namespaces: [],
  };
}

const gpioFiles: ParsedSourceFile[] = [
  file('monitor/api/monitor/app.py', [
    { moduleSpecifier: 'monitor.service.aggregator_service' },
    { moduleSpecifier: 'monitor.ci_gateway' },
    { moduleSpecifier: 'monitor.output' },
    { moduleSpecifier: 'monitor.webhooks.server' },
  ]),
  file('monitor/api/monitor/__init__.py'),
  file('monitor/api/monitor/service/aggregator_service.py'),
  file('monitor/api/monitor/service/__init__.py'),
  file('monitor/api/monitor/ci_gateway/github.py'),
  file('monitor/api/monitor/ci_gateway/__init__.py'),
  file('monitor/api/monitor/output/websocket_output.py'),
  file('monitor/api/monitor/output/__init__.py'),
  file('monitor/api/monitor/webhooks/server.py'),
  file('monitor/api/monitor/webhooks/__init__.py'),
  file('monitor/device/pi/gpio_pi/app.py', [
    { moduleSpecifier: 'gpio_pi.follower' },
    { moduleSpecifier: 'gpio_pi.gpio.board' },
  ]),
  file('monitor/device/pi/gpio_pi/__init__.py'),
  file('monitor/device/pi/gpio_pi/follower.py'),
  file('monitor/device/pi/gpio_pi/gpio/board.py'),
  file('monitor/device/pi/gpio_pi/gpio/__init__.py'),
];

describe('gpio setuptools where-layout Python deps', () => {
  it('parses setuptools where roots from pyproject.toml', () => {
    const text = `
[tool.setuptools.packages.find]
where = ["monitor/api", "monitor/device/pi"]
include = ["monitor", "monitor.*", "gpio_pi", "gpio_pi.*"]

[tool.pytest.ini_options]
pythonpath = ["monitor/api", "monitor/device/menu-bar", "monitor/device/pi"]
`;
    expect(parsePythonPackageRootsFromPyproject(text).sort()).toEqual([
      'monitor/api',
      'monitor/device/menu-bar',
      'monitor/device/pi',
    ]);
  });

  it('parses package roots when TOML section headers have trailing comments', () => {
    const text = `
[tool.setuptools.packages.find] # package discovery
where = ["monitor/api", "monitor/device/pi"]

[tool.pytest.ini_options] # tests
pythonpath = ["monitor/device/menu-bar"]

[tool.ruff] # lint
src = ["monitor/api"]
`;
    expect(parsePythonPackageRootsFromPyproject(text).sort()).toEqual([
      'monitor/api',
      'monitor/device/menu-bar',
      'monitor/device/pi',
    ]);
  });

  it('infers package roots from importable top-level packages under where-style paths', () => {
    expect(inferPythonPackageRoots(gpioFiles).sort()).toEqual(['monitor/api', 'monitor/device/pi']);
  });

  it('maps gpio module paths after stripping where roots', () => {
    const roots = ['monitor/api', 'monitor/device/pi'];
    expect(
      modulePathFromPythonFile('monitor/api/monitor/service/aggregator_service.py', roots)
    ).toBe('monitor.service.aggregator_service');
    expect(modulePathFromPythonFile('monitor/device/pi/gpio_pi/app.py', roots)).toBe('gpio_pi.app');
  });

  it('resolves gpio absolute imports to containers across where roots', () => {
    const index = buildPythonModuleIndex(gpioFiles, {});
    expect(
      resolvePythonImport('monitor/api/monitor/app.py', 'monitor.service.aggregator_service', index)
    ).toEqual(
      expect.objectContaining({
        containerId: 'service',
      })
    );
    expect(
      resolvePythonImport('monitor/device/pi/gpio_pi/app.py', 'gpio_pi.follower', index)
    ).toEqual(
      expect.objectContaining({
        containerId: 'gpio_pi',
      })
    );
    expect(
      resolvePythonImport('monitor/device/pi/gpio_pi/app.py', 'gpio_pi.gpio.board', index)
    ).toEqual(
      expect.objectContaining({
        containerId: 'gpio',
      })
    );
  });

  it('emits inter-container edges for gpio Python imports', () => {
    const extractor = new ModelExtractor('gpio-build-monitor');
    const { containerDependencies } = extractor.extractGraph(gpioFiles);

    expect(containerDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: EntityRef.child('gpio-build-monitor', 'monitor'),
          to: EntityRef.child('gpio-build-monitor', 'service'),
        }),
        expect.objectContaining({
          from: EntityRef.child('gpio-build-monitor', 'monitor'),
          to: EntityRef.child('gpio-build-monitor', 'ci_gateway'),
        }),
        expect.objectContaining({
          from: EntityRef.child('gpio-build-monitor', 'monitor'),
          to: EntityRef.child('gpio-build-monitor', 'output'),
        }),
        expect.objectContaining({
          from: EntityRef.child('gpio-build-monitor', 'monitor'),
          to: EntityRef.child('gpio-build-monitor', 'webhooks'),
        }),
        expect.objectContaining({
          from: EntityRef.child('gpio-build-monitor', 'gpio_pi'),
          to: EntityRef.child('gpio-build-monitor', 'gpio'),
        }),
      ])
    );
  });

  it('keeps the importable package after a repeated path segment (monitor/api/monitor)', () => {
    expect(inferPythonPackageRoots(gpioFiles).sort()).toEqual(['monitor/api', 'monitor/device/pi']);
    expect(
      modulePathFromPythonFile('monitor/api/monitor/ci_gateway/github.py', ['monitor/api'])
    ).toBe('monitor.ci_gateway.github');
  });

  it('unions applicable explicit roots with inference instead of suppressing it', () => {
    const roots = resolvePythonPackageRoots(gpioFiles, ['src', 'monitor/api']);
    expect(roots.sort()).toEqual(['monitor/api', 'monitor/device/pi']);
  });

  it('aligns node containers with edges for nested where + src layouts', () => {
    const nested: ParsedSourceFile[] = [
      file('vendor/code/src/acme/composition/dashboard.py', [
        { moduleSpecifier: 'acme.features.library.add_track' },
      ]),
      file('vendor/code/src/acme/features/library/add_track.py'),
    ];
    const extractor = new ModelExtractor('demo', { pythonPackageRoots: ['vendor/code'] });
    const { containerDependencies, containerNodesMap } = extractor.extractGraph(nested);

    expect([...containerNodesMap.keys()].sort()).toEqual(['composition', 'features']);
    expect(containerDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: EntityRef.child('demo', 'composition'),
          to: EntityRef.child('demo', 'features'),
        }),
      ])
    );
  });

  it('does not overstrip repeated package names or third-party module collisions', () => {
    const files: ParsedSourceFile[] = [
      ...gpioFiles,
      file('monitor/api/monitor/monitor.py', [
        { moduleSpecifier: 'github' },
        { moduleSpecifier: 'redis' },
      ]),
      file('monitor/api/monitor/adapters/redis.py'),
    ];

    expect(inferPythonPackageRoots(files).sort()).toEqual(['monitor/api', 'monitor/device/pi']);

    const extractor = new ModelExtractor('gpio-build-monitor');
    const { containerDependencies } = extractor.extractGraph(files);
    expect(containerDependencies).toContainEqual(
      expect.objectContaining({
        from: EntityRef.child('gpio-build-monitor', 'monitor'),
        to: EntityRef.child('gpio-build-monitor', 'ci_gateway'),
      })
    );
  });

  it('aligns node containers and edges for nested src layouts with explicit or inferred roots', () => {
    const nestedSrcFiles: ParsedSourceFile[] = [
      file('backend/src/acme/api/routes.py', [{ moduleSpecifier: 'acme.domain.order' }]),
      file('backend/src/acme/domain/order.py'),
    ];

    for (const options of [{ pythonPackageRoots: ['backend/src'] }, {}]) {
      const extractor = new ModelExtractor('acme-app', options);
      const { containerNodesMap, containerDependencies, componentDependencies } =
        extractor.extractGraph(nestedSrcFiles);

      expect([...containerNodesMap.keys()].sort()).toEqual(['api', 'domain']);
      expect(containerDependencies).toContainEqual(
        expect.objectContaining({
          from: EntityRef.child('acme-app', 'api'),
          to: EntityRef.child('acme-app', 'domain'),
        })
      );
      expect(componentDependencies).toContainEqual(
        expect.objectContaining({
          from: EntityRef.child(EntityRef.child('acme-app', 'api'), 'acme'),
          to: EntityRef.child(EntityRef.child('acme-app', 'domain'), 'domain'),
        })
      );
    }
  });

  it('falls back to inference for files not covered by explicit pyproject roots', () => {
    const nestedGpioFiles: ParsedSourceFile[] = [
      file('src/root_app/main.py'),
      file('nested/gpio/monitor/api/monitor/app.py', [{ moduleSpecifier: 'monitor.ci_gateway' }]),
      file('nested/gpio/monitor/api/monitor/ci_gateway/__init__.py'),
    ];

    expect(resolvePythonPackageRoots(nestedGpioFiles, ['src']).sort()).toEqual([
      'nested/gpio/monitor/api',
      'src',
    ]);

    const extractor = new ModelExtractor('monorepo', { pythonPackageRoots: ['src'] });
    const { containerDependencies } = extractor.extractGraph(nestedGpioFiles);
    expect(containerDependencies).toContainEqual(
      expect.objectContaining({
        from: EntityRef.child('monorepo', 'monitor'),
        to: EntityRef.child('monorepo', 'ci_gateway'),
      })
    );
  });

  it('resolves nested pyproject.toml roots relative to their directory in CodebaseAnalyzer', async () => {
    expect(
      parsePythonPackageRootsFromPyproject(
        `
[tool.setuptools.packages.find]
where = ["monitor/api", "."]
`,
        'services/gpio'
      ).sort()
    ).toEqual(['services/gpio', 'services/gpio/monitor/api']);

    const filesByPath = new Map<string, string>([
      ['/repo/pyproject.toml', '[tool.ruff]\nsrc = ["src"]\n'],
      [
        '/repo/services/gpio/pyproject.toml',
        '[tool.setuptools.packages.find]\nwhere = ["monitor/api"]\n',
      ],
    ]);
    const written = new Map<string, string>();
    const fileSystem: AnalysisFileSystemPort = {
      writeSchema: async (filePath, yamlContent) => {
        written.set(filePath, yamlContent);
      },
      readSchema: async filePath => written.get(filePath) ?? '',
      exists: filePath => filesByPath.has(filePath) || written.has(filePath),
      mkdir: () => {},
      unlink: () => {},
      readPackageJsonName: () => null,
      readText: filePath => filesByPath.get(filePath) ?? null,
      listDirectoryNames: () => [],
      getRelativePath: (from, to) => to.replace(`${from}/`, ''),
      getAbsolutePath: (...parts) => parts.join('/').replace(/\/+/g, '/'),
      getCurrentWorkingDirectory: () => '/repo',
    };

    const analyzer = new CodebaseAnalyzer({
      parser: {
        parseSourceFiles: async () => [
          file('services/gpio/monitor/api/monitor/app.py', [
            { moduleSpecifier: 'monitor.ci_gateway' },
          ]),
          file('services/gpio/monitor/api/monitor/ci_gateway/__init__.py'),
        ],
      },
      fileSystem,
      logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
    });

    await analyzer.runAnalysis('monorepo', '/out', '**/*.py');
    const containerYaml = [...written.entries()].find(([k]) => k.endsWith('containers.yaml'))?.[1];
    expect(containerYaml).toContain('from: monorepo/repo/monitor');
    expect(containerYaml).toContain('to: monorepo/repo/ci_gateway');
  });
});
