import { describe, expect, it } from 'vitest';
import { NO_WORKSPACE_COPY, TRUST_COPY } from '../domain';
import { blueprintYaml, host } from '../testHost';
import { createChild, newDiagram } from './handler';

const ordersContext = blueprintYaml({ level: 'context', entityRef: 'orders', name: 'Orders' });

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
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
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

  it('tells the user to open a folder when no workspace folder is open', async () => {
    const editor = host({
      trusted: true,
      folders: [],
      diagramName: 'Orders',
    });

    await newDiagram(editor);

    expect(editor.messages).toEqual([NO_WORKSPACE_COPY]);
    expect(editor.written).toEqual([]);
    expect(editor.calls).toEqual([]);
  });

  it('lets the user choose a parent diagram and C4 level from the plus button', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      diagramParent: '/repo/blueprints/orders/context.yaml',
      diagramLevel: 'container',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
    });

    await newDiagram(editor);

    expect(editor.calls).toContain('pick-parent');
    expect(editor.calls).toContain('pick-level');
    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/containers.yaml');
    expect(
      editor.written.find(file => file.path === '/repo/blueprints/orders/billing/containers.yaml')
        ?.content
    ).toContain('level: container');
  });

  it('lets the user create a new top-level system at a chosen C4 level even when a row is selected', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Payments',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      diagramParent: 'none',
      diagramLevel: 'container',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
    });

    await newDiagram(editor);

    expect(editor.calls).toContain('diagram:/repo/blueprints/payments/containers.yaml');
    expect(editor.written[0]?.content).toContain('level: container');
    expect(editor.written[0]?.content).toContain('entityRef: payments');
  });

  it('lets the user search systems when Context is chosen, or pick None for a top-level system', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Payments',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      diagramLevel: 'context',
      diagramParent: 'none',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
    });

    await newDiagram(editor);

    expect(editor.calls).toContain('pick-parent');
    expect(editor.calls).toContain('diagram:/repo/blueprints/payments/context.yaml');
    expect(editor.written[0]?.content).toContain('level: context');
    expect(editor.written[0]?.content).toContain('entityRef: payments');
  });

  it('orders context parents at the top and preserves tree depth for containers and components', async () => {
    const capturedParents: { path: string; level: string; depth?: number }[] = [];
    const ordersContainers = blueprintYaml({
      level: 'container',
      entityRef: 'orders/api',
      name: 'Orders Containers',
    });
    const ordersComponent = blueprintYaml({
      level: 'component',
      entityRef: 'orders/api/auth',
      name: 'API Components',
    });
    const base = host({
      trusted: true,
      diagramName: 'Auth',
      diagramLevel: 'component',
      files: [
        { path: '/repo/blueprints/orders/api-components.yaml', content: ordersComponent },
        { path: '/repo/blueprints/orders/containers.yaml', content: ordersContainers },
        { path: '/repo/blueprints/orders/context.yaml', content: ordersContext },
      ],
    });
    base.pickDiagramParent = async ({ parents }) => {
      capturedParents.push(...parents.map(p => ({ path: p.path, level: p.level, depth: p.depth })));
      return parents[0]?.path;
    };

    await newDiagram(base);

    expect(capturedParents.map(p => ({ level: p.level, depth: p.depth }))).toEqual([
      { level: 'context', depth: 0 },
      { level: 'container', depth: 1 },
      { level: 'component', depth: 2 },
    ]);
  });

  it('orders context parents at the top and preserves tree depth for containers and components', async () => {
    const capturedParents: { path: string; level: string; depth?: number }[] = [];
    const ordersContainers = blueprintYaml({
      level: 'container',
      entityRef: 'orders/api',
      name: 'Orders Containers',
    });
    const ordersComponent = blueprintYaml({
      level: 'component',
      entityRef: 'orders/api/auth',
      name: 'API Components',
    });
    const base = host({
      trusted: true,
      diagramName: 'Auth',
      diagramLevel: 'component',
      files: [
        { path: '/repo/blueprints/orders/api-components.yaml', content: ordersComponent },
        { path: '/repo/blueprints/orders/containers.yaml', content: ordersContainers },
        { path: '/repo/blueprints/orders/context.yaml', content: ordersContext },
      ],
    });
    base.pickDiagramParent = async ({ parents }) => {
      capturedParents.push(...parents.map(p => ({ path: p.path, level: p.level, depth: p.depth })));
      return parents[0]?.path;
    };

    await newDiagram(base);

    expect(capturedParents.map(p => ({ level: p.level, depth: p.depth }))).toEqual([
      { level: 'context', depth: 0 },
      { level: 'container', depth: 1 },
      { level: 'component', depth: 2 },
    ]);
  });

  it('cancels without writing when the C4 level or parent picker is dismissed', async () => {
    const cancelledLevel = host({
      trusted: true,
      diagramName: 'Payments',
      diagramLevel: null,
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
    });
    await newDiagram(cancelledLevel);
    expect(cancelledLevel.written).toEqual([]);
    expect(cancelledLevel.calls).toEqual(['list:/repo', 'pick-level']);

    const cancelledParent = host({
      trusted: true,
      diagramName: 'Payments',
      diagramLevel: 'container',
      diagramParent: null,
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
    });
    await newDiagram(cancelledParent);
    expect(cancelledParent.written).toEqual([]);
    expect(cancelledParent.calls).toEqual(['list:/repo', 'pick-level', 'pick-parent']);
  });
});

describe('create child command', () => {
  it('writes a container diagram under a system', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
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
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: ordersContext }],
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
    const parent = blueprintYaml({ level: 'container', entityRef: 'orders', name: 'Orders' });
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
    const parent = blueprintYaml({
      level: 'component',
      entityRef: 'orders/api',
      name: 'Orders API',
    });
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
