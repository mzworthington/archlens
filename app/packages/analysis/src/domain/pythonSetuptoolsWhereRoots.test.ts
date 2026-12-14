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
});
