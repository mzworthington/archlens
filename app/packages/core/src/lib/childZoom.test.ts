import { describe, expect, it } from 'vitest';
import { buildChildZoomDiagram } from './childZoom';

describe('buildChildZoomDiagram', () => {
  it('builds an empty child diagram whose identity matches the node', () => {
    const zoom = buildChildZoomDiagram({
      nodeEntityRef: 'billing/api',
      nodeName: 'API',
      parentLevel: 'container',
      version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
      parentPath: 'blueprints/billing/containers.yaml',
      existingPaths: ['blueprints/billing/containers.yaml'],
    });

    expect(zoom).toEqual({
      path: 'blueprints/billing/api-components.yaml',
      schema: {
        entityRef: 'billing/api',
        name: 'API Components',
        version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
        level: 'component',
        nodes: [],
        dependencies: [],
      },
    });
  });

  it('names the child file from the selected node display name', () => {
    const zoom = buildChildZoomDiagram({
      nodeEntityRef: 'billing/software-system-1204',
      nodeName: 'Billing Service',
      parentLevel: 'container',
      version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
      parentPath: 'blueprints/billing/containers.yaml',
      existingPaths: ['blueprints/billing/containers.yaml'],
    });

    expect(zoom?.path).toBe('blueprints/billing/billing-service-components.yaml');
  });

  it('strips characters that are unsafe in a filename', () => {
    const zoom = buildChildZoomDiagram({
      nodeEntityRef: 'billing/software-system-1204',
      nodeName: 'Billing / Service!',
      parentLevel: 'container',
      version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
      parentPath: 'blueprints/billing/containers.yaml',
      existingPaths: ['blueprints/billing/containers.yaml'],
    });

    expect(zoom?.path).toBe('blueprints/billing/billing-service-components.yaml');
  });

  it('keeps a child of a component diagram at component level', () => {
    const zoom = buildChildZoomDiagram({
      nodeEntityRef: 'billing/api/handler',
      nodeName: 'Handler',
      parentLevel: 'component',
      version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
      parentPath: 'blueprints/billing/api-components.yaml',
      existingPaths: ['blueprints/billing/api-components.yaml'],
    });

    expect(zoom).toEqual({
      path: 'blueprints/billing/handler-components.yaml',
      schema: {
        entityRef: 'billing/api/handler',
        name: 'Handler Components',
        version: 'https://archlens.dev/schemas/v4/blueprint.schema.json',
        level: 'component',
        nodes: [],
        dependencies: [],
      },
    });
  });
});
