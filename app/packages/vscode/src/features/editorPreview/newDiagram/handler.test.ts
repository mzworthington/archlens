import { describe, expect, it } from 'vitest';
import { TRUST_COPY } from '../domain';
import { host } from '../testHost';
import { createChild, newDiagram } from './handler';

describe('new diagram command', () => {
  it('writes a new diagram into the workspace blueprints folder', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Orders',
    });

    await newDiagram(editor);

    expect(editor.written).toEqual([
      {
        path: '/repo/blueprints/orders/context.yaml',
        content: expect.stringContaining('name: Orders'),
      },
    ]);
    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/context.yaml');
    expect(editor.written[0]?.content).toContain('entityRef: orders');
    expect(editor.written[0]?.content).toContain('level: context');
  });

  it('creates a child when a diagram in the list is already selected', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await newDiagram(editor);

    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/containers.yaml');
    expect(
      editor.written.find(file => file.path === '/repo/blueprints/orders/billing/containers.yaml')
        ?.content
    ).toContain('name: Billing');
  });

  it('does not open a diagram while the workspace is untrusted', async () => {
    const editor = host({
      trusted: false,
      diagramName: 'Orders',
    });

    await newDiagram(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.written).toEqual([]);
    expect(editor.calls).toEqual([]);
  });
});

describe('create child command', () => {
  it('writes a container diagram under a system', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.calls).toContain('ask-name');
    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/billing/containers.yaml',
          content: expect.stringContaining('name: Billing'),
        }),
      ])
    );
    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/containers.yaml');
  });

  it('names the parent map node after the child diagram', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/context.yaml',
          content: expect.stringContaining('name: Billing'),
        }),
      ])
    );
  });

  it('writes a component diagram under a container', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'API',
      selectedPath: '/repo/blueprints/orders/billing/containers.yaml',
      files: [{ path: '/repo/blueprints/orders/billing/containers.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/api-components.yaml');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api-components.yaml'
      )?.content
    ).toContain('name: API');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api-components.yaml'
      )?.content
    ).toContain('level: component');
  });

  it('writes a component diagram under a component', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: Orders API
  entityRef: orders/api
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Handler',
      selectedPath: '/repo/blueprints/orders/billing/api-components.yaml',
      files: [{ path: '/repo/blueprints/orders/billing/api-components.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/billing/api/handler-components.yaml',
          content: expect.stringContaining('name: Handler'),
        }),
      ])
    );
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).toContain('level: component');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).not.toContain('level: code');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).toContain('entityRef: orders/api/handler');
  });
});
