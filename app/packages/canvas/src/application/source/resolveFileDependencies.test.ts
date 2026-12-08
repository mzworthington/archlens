import { describe, it, expect } from 'vitest';
import type { SystemSchema } from '@archlens/core';
import { resolveFileDependencies } from './resolveFileDependencies';

function makeSchema(overrides?: Partial<SystemSchema>): SystemSchema {
  return {
    name: 'Test System',
    version: '1.0.0',
    level: 'component',
    nodes: [
      {
        entityRef: 'api',
        name: 'API Controller',
        type: 'component',
        properties: { filepath: 'src/api/controller.ts' },
      },
      {
        entityRef: 'service',
        name: 'Order Service',
        type: 'component',
        properties: { filepath: 'src/domain/orderService.ts' },
      },
      {
        entityRef: 'repo',
        name: 'Order Repo',
        type: 'component',
        properties: { filepath: 'src/infra/orderRepo.ts' },
      },
      {
        entityRef: 'db',
        name: 'Postgres',
        type: 'database',
        properties: {},
      },
      {
        entityRef: 'entry',
        name: 'HTTP Router',
        type: 'component',
        properties: { filepath: 'src/http/router.ts' },
      },
    ],
    dependencies: [
      { from: 'entry', to: 'api', type: 'direct-call' },
      { from: 'api', to: 'service', type: 'direct-call' },
      { from: 'service', to: 'repo', type: 'read-write' },
      { from: 'repo', to: 'db', type: 'read-write' },
    ],
    ...overrides,
  };
}

describe('resolveFileDependencies', () => {
  it('resolves direct and transitive upstream and downstream file dependencies with hop counts', () => {
    const result = resolveFileDependencies({
      filepath: './src/domain/orderService.ts',
      schema: makeSchema(),
    });

    expect(result.currentNodeName).toBe('Order Service');
    expect(result.upstream).toEqual([
      expect.objectContaining({
        entityRef: 'api',
        name: 'API Controller',
        filepath: 'src/api/controller.ts',
        direction: 'upstream',
        hop: 1,
        dependencyType: 'direct-call',
      }),
      expect.objectContaining({
        entityRef: 'entry',
        name: 'HTTP Router',
        filepath: 'src/http/router.ts',
        direction: 'upstream',
        hop: 2,
      }),
    ]);

    // db has no filepath so it is omitted from navigable code files
    expect(result.downstream).toEqual([
      expect.objectContaining({
        entityRef: 'repo',
        name: 'Order Repo',
        filepath: 'src/infra/orderRepo.ts',
        direction: 'downstream',
        hop: 1,
        dependencyType: 'read-write',
      }),
    ]);
  });

  it('handles cycles without infinite loops and deduplicates by filepath', () => {
    const schema = makeSchema({
      dependencies: [
        { from: 'api', to: 'service', type: 'direct-call' },
        { from: 'service', to: 'api', type: 'direct-call' },
        { from: 'service', to: 'repo', type: 'direct-call' },
      ],
    });

    const result = resolveFileDependencies({
      filepath: 'src/domain/orderService.ts',
      schema,
    });

    expect(result.upstream.map(d => d.entityRef)).toEqual(['api']);
    expect(result.downstream.map(d => d.entityRef)).toEqual(['api', 'repo']);
  });

  it('filters out test nodes when showTests is false', () => {
    const schema = makeSchema({
      nodes: [
        ...makeSchema().nodes,
        {
          entityRef: 'service-test',
          name: 'Order Service Test',
          type: 'component',
          isTest: true,
          properties: { filepath: 'src/domain/orderService.test.ts' },
        },
      ],
      dependencies: [
        ...makeSchema().dependencies,
        { from: 'service-test', to: 'service', type: 'direct-call' },
      ],
    });

    const hidden = resolveFileDependencies({
      filepath: 'src/domain/orderService.ts',
      schema,
      showTests: false,
    });
    expect(hidden.upstream.some(d => d.entityRef === 'service-test')).toBe(false);

    const shown = resolveFileDependencies({
      filepath: 'src/domain/orderService.ts',
      schema,
      showTests: true,
    });
    expect(shown.upstream.some(d => d.entityRef === 'service-test')).toBe(true);
  });

  it('falls back to loadedSystems for cross-system provenance and filepaths', () => {
    const primary = makeSchema({
      nodes: [
        {
          entityRef: 'service',
          name: 'Order Service',
          type: 'component',
          properties: { filepath: 'src/domain/orderService.ts' },
        },
        {
          entityRef: 'billing:invoice',
          name: 'Invoice Service',
          type: 'component',
          external: true,
          properties: {},
        },
      ],
      dependencies: [{ from: 'service', to: 'billing:invoice', type: 'publish-subscribe' }],
    });

    const billingSchema = makeSchema({
      name: 'Billing',
      source: { remoteUrl: 'https://github.com/org/billing', scannedAtCommit: 'def' },
      nodes: [
        {
          entityRef: 'billing:invoice',
          name: 'Invoice Service',
          type: 'component',
          properties: { filepath: 'src/invoice.ts' },
        },
      ],
      dependencies: [],
    });

    const result = resolveFileDependencies({
      filepath: 'src/domain/orderService.ts',
      schema: primary,
      loadedSystems: [{ schema: primary }, { schema: billingSchema }],
    });

    expect(result.downstream).toEqual([
      expect.objectContaining({
        entityRef: 'billing:invoice',
        filepath: 'src/invoice.ts',
        source: { remoteUrl: 'https://github.com/org/billing', scannedAtCommit: 'def' },
      }),
    ]);
  });

  it('returns empty lists when filepath is missing or unmatched', () => {
    expect(resolveFileDependencies({ filepath: undefined, schema: makeSchema() })).toEqual({
      upstream: [],
      downstream: [],
    });
    expect(resolveFileDependencies({ filepath: 'src/unknown.ts', schema: makeSchema() })).toEqual({
      upstream: [],
      downstream: [],
    });
  });
});
