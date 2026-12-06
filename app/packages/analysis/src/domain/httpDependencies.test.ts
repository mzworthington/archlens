import { describe, expect, it } from 'vitest';
import { EntityRef, type SystemSchema } from '@archlens/core';
import { runResilienceSimulation } from '@archlens/core/resilience';
import { ModelExtractor } from './modelExtractor';
import type { ParsedSourceFile } from './types';

const parentRef = 'shop';

function sourceFile(
  overrides: Partial<ParsedSourceFile> & Pick<ParsedSourceFile, 'relativePath'>
): ParsedSourceFile {
  const baseName =
    overrides.baseName ??
    overrides.relativePath
      .split('/')
      .pop()
      ?.replace(/\.[^.]+$/, '') ??
    'file';
  return {
    filePath: overrides.relativePath,
    baseName,
    isTestFile: false,
    imports: [],
    newExpressions: [],
    callExpressions: [],
    ...overrides,
  };
}

describe('outbound HTTP calls', () => {
  it('adds an outbound HTTP edge when a TypeScript file calls fetch and nothing else', () => {
    const extractor = new ModelExtractor(parentRef);
    const { componentDependencies, componentNodesMap, containerDependencies } =
      extractor.extractGraph([
        sourceFile({
          relativePath: 'src/checkout/client.ts',
          callExpressions: ['fetch'],
        }),
      ]);

    const httpEdge = componentDependencies.find(dep => dep.description === 'HTTP');
    expect(httpEdge).toMatchObject({
      from: EntityRef.child(EntityRef.child(parentRef, 'checkout'), 'client'),
      type: 'direct-call',
      description: 'HTTP',
    });

    const httpNode = [...componentNodesMap.values()].find(node => node.entityRef === httpEdge?.to);
    expect(httpNode).toMatchObject({
      name: 'HTTP',
      external: true,
      type: 'rest-api',
    });

    expect(containerDependencies).toContainEqual(
      expect.objectContaining({
        from: EntityRef.child(parentRef, 'checkout'),
        type: 'direct-call',
        description: 'HTTP',
      })
    );
  });

  it('adds an outbound HTTP edge when a C# file calls HttpClient and nothing else', () => {
    const extractor = new ModelExtractor(parentRef);
    const { componentDependencies } = extractor.extractGraph([
      sourceFile({
        relativePath: 'src/Catalog.API/Clients/CatalogClient.cs',
        namespaces: ['eShop.Catalog.API.Clients'],
        callExpressions: ['client.GetAsync'],
      }),
    ]);

    expect(componentDependencies).toContainEqual(
      expect.objectContaining({
        from: EntityRef.child(EntityRef.child(parentRef, 'catalog-api'), 'clients'),
        type: 'direct-call',
        description: 'HTTP',
      })
    );
  });

  it('keeps project references and in-tree usings without inventing an HTTP edge', () => {
    const extractor = new ModelExtractor(parentRef);
    const { componentDependencies, containerDependencies } = extractor.extractGraph(
      [
        sourceFile({
          relativePath: 'src/Ordering.API/Application/Commands/CreateOrderCommand.cs',
          imports: [
            { moduleSpecifier: 'eShop.Ordering.Domain.Aggregates' },
            { moduleSpecifier: 'System.Net.Http' },
          ],
          namespaces: ['eShop.Ordering.API.Application.Commands'],
        }),
        sourceFile({
          relativePath: 'src/Ordering.Domain/Aggregates/Order.cs',
          namespaces: ['eShop.Ordering.Domain.Aggregates'],
        }),
      ],
      [
        {
          relativePath: 'src/Ordering.API/Ordering.API.csproj',
          content: `
<Project>
  <ItemGroup>
    <ProjectReference Include="..\\Ordering.Domain\\Ordering.Domain.csproj" />
    <ProjectReference Include="..\\Ordering.Infrastructure\\Ordering.Infrastructure.csproj" />
  </ItemGroup>
</Project>`,
        },
      ]
    );

    expect(componentDependencies).toContainEqual(
      expect.objectContaining({
        from: EntityRef.child(EntityRef.child(parentRef, 'ordering-api'), 'application'),
        to: EntityRef.child(EntityRef.child(parentRef, 'ordering-domain'), 'aggregates'),
      })
    );
    expect(containerDependencies).toContainEqual({
      from: EntityRef.child(parentRef, 'ordering-api'),
      to: EntityRef.child(parentRef, 'ordering-infrastructure'),
      type: 'inter-container',
      description: 'Project reference',
    });
    expect(componentDependencies.some(dep => dep.description === 'HTTP')).toBe(false);
    expect(containerDependencies.some(dep => dep.description === 'HTTP')).toBe(false);
  });

  it('includes the HTTP call when a failure simulation faults that call', () => {
    const extractor = new ModelExtractor(parentRef);
    const { componentDependencies, componentNodesMap } = extractor.extractGraph([
      sourceFile({
        relativePath: 'src/checkout/client.ts',
        callExpressions: ['axios.get'],
      }),
    ]);

    const httpEdge = componentDependencies.find(dep => dep.description === 'HTTP');
    if (!httpEdge) {
      throw new Error('expected an HTTP edge');
    }
    const nodes = [...componentNodesMap.values()].filter(
      node => node.entityRef === httpEdge.from || node.entityRef === httpEdge.to
    );
    const schema: SystemSchema = {
      name: 'Checkout',
      version: '1.0.0',
      level: 'component',
      nodes,
      dependencies: [httpEdge],
    };

    const result = runResilienceSimulation(schema, {
      faults: [{ nodeId: httpEdge.to, faultType: 'region-outage' }],
    });

    expect(result.faultNodeIds).toContain(httpEdge.to);
    expect(result.impactedNodes).toContain(httpEdge.to);
    expect(result.impactedNodes).toContain(httpEdge.from);
  });

  it('adds an external HTTP node for Python outbound HTTP calls', () => {
    const extractor = new ModelExtractor(parentRef);
    const {
      componentDependencies,
      containerDependencies,
      componentNodesMap,
      fileLevelDependencies,
    } = extractor.extractGraph([
      sourceFile({
        relativePath: 'src/romini/composition/story_audio.py',
        baseName: 'story_audio',
        callExpressions: ['urlopen'],
      }),
      sourceFile({
        relativePath: 'src/romini/features/analytics/posthog.py',
        baseName: 'posthog',
        callExpressions: ['requests.post'],
      }),
    ]);

    const compositionHttp = componentNodesMap.get('composition/outbound-http');
    expect(compositionHttp).toMatchObject({
      entityRef: `${parentRef}/composition/outbound-http`,
      external: true,
      name: 'HTTP',
    });
    expect(componentDependencies).toContainEqual({
      from: `${parentRef}/composition/composition`,
      to: `${parentRef}/composition/outbound-http`,
      type: 'direct-call',
      description: 'HTTP',
    });
    expect(fileLevelDependencies).toContainEqual({
      from: `${parentRef}/composition/composition/story_audio`,
      to: `${parentRef}/composition/outbound-http`,
      type: 'direct-call',
      description: 'HTTP',
    });
    expect(containerDependencies).toContainEqual({
      from: EntityRef.child(parentRef, 'composition'),
      to: EntityRef.child(parentRef, 'outbound-http'),
      type: 'direct-call',
      description: 'HTTP',
    });
  });
});
