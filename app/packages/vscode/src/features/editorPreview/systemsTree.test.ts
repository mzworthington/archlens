import { describe, expect, it } from 'vitest';
import { buildSystemsTree, findScopedSystemNode, type SystemTreeNode } from './systemsTree';

const SCHEMA_VERSION = 'https://archlens.dev/schemas/v4/blueprint.schema.json';

describe('buildSystemsTree', () => {
  it('returns an empty tree when there are no files or only invalid YAML', () => {
    expect(buildSystemsTree([])).toEqual([]);
    expect(
      buildSystemsTree([{ path: '/ws/blueprints/notes.yaml', content: 'not: valid: [' }])
    ).toEqual([]);
  });

  it('nests context, container, and component blueprints using breadcrumb catalog logic', () => {
    const tree = buildSystemsTree(
      [
        {
          path: '/ws/blueprints/context.yaml',
          content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: thameslink-ticker
  name: thameslink-ticker
nodes:
  - entityRef: thameslink-ticker/infra
    type: software-system
    name: infra
dependencies: []
`,
        },
        {
          path: '/ws/blueprints/thameslink-ticker/infra/containers.yaml',
          content: `version: ${SCHEMA_VERSION}
level: container
metadata:
  entityRef: thameslink-ticker/infra
  name: infra
nodes:
  - entityRef: thameslink-ticker/infra/api
    type: container
    name: api
dependencies: []
`,
        },
        {
          path: '/ws/blueprints/thameslink-ticker/infra/api-components.yaml',
          content: `version: ${SCHEMA_VERSION}
level: component
metadata:
  entityRef: thameslink-ticker/infra/api
  name: api-components
nodes:
  - entityRef: thameslink-ticker/infra/api/handler
    type: component
    name: handler
dependencies: []
`,
        },
      ],
      'thameslink-ticker'
    );

    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({
      name: 'thameslink-ticker',
      level: 'context',
      entityRef: 'thameslink-ticker',
      path: '/ws/blueprints/context.yaml',
    });
    expect(tree[0]?.children).toHaveLength(1);
    expect(tree[0]?.children[0]).toMatchObject({
      name: 'infra',
      level: 'container',
      entityRef: 'thameslink-ticker/infra',
      path: '/ws/blueprints/thameslink-ticker/infra/containers.yaml',
    });
    expect(tree[0]?.children[0]?.children).toHaveLength(1);
    expect(tree[0]?.children[0]?.children[0]).toMatchObject({
      name: 'api-components',
      level: 'component',
      entityRef: 'thameslink-ticker/infra/api',
      path: '/ws/blueprints/thameslink-ticker/infra/api-components.yaml',
      children: [],
    });
  });

  it('nests a component diagram under its owning context diagram when no container diagram exists', () => {
    const tree = buildSystemsTree([
      {
        path: '/ws/blueprints/context.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: acme
  name: Acme
nodes:
  - entityRef: acme/billing
    type: software-system
    name: Billing
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/billing/stripe-components.yaml',
        content: `version: ${SCHEMA_VERSION}
level: component
metadata:
  entityRef: acme/billing/stripe
  name: Stripe Adapter
nodes: []
dependencies: []
`,
      },
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.name).toBe('Acme');
    expect(tree[0]?.children.map(child => child.name)).toEqual(['Stripe Adapter']);
  });

  it('skips invalid YAML files and keeps valid systems sorted at each level', () => {
    const tree = buildSystemsTree([
      {
        path: '/ws/blueprints/broken.yaml',
        content: 'invalid: [',
      },
      {
        path: '/ws/blueprints/zeta.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: zeta
  name: Zeta
nodes: []
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/alpha.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: alpha
  name: Alpha
nodes: []
dependencies: []
`,
      },
    ]);

    expect(tree.map(node => node.name)).toEqual(['Alpha', 'Zeta']);
  });

  it('keeps measured files out of the systems tree', () => {
    const tree = buildSystemsTree([
      {
        path: '/ws/blueprints/writers.yaml',
        content: `version: ${SCHEMA_VERSION}
level: component
metadata:
  entityRef: app/writers
  name: Writers Components
nodes:
  - entityRef: app/writers/low
    type: code-module
    name: low
    properties:
      filepath: src/low.ts
    forensics:
      hotspotScore: 0.2
      churn: 1
  - entityRef: app/writers/high
    type: code-module
    name: high
    properties:
      filepath: src/high.ts
    forensics:
      hotspotScore: 0.9
      churn: 4
      classifications:
        - hotspot
  - entityRef: app/writers/bare
    type: code-module
    name: bare
dependencies: []
`,
      },
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.name).toBe('Writers Components');
    expect(tree[0]?.children).toEqual([]);
  });

  it('nests component diagrams under their container diagram rather than skipping to context when container nodes are missing', () => {
    const tree = buildSystemsTree([
      {
        path: '/ws/blueprints/test/context.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: test
  name: Test
nodes:
  - entityRef: test/systemforlife
    type: software-system
    name: SystemForLife
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/test/new-web-app-components.yaml',
        content: `version: ${SCHEMA_VERSION}
level: component
metadata:
  entityRef: test/new-web-app
  name: New Web App Components
nodes: []
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/test/systemforlife/containers.yaml',
        content: `version: ${SCHEMA_VERSION}
level: container
metadata:
  entityRef: test/systemforlife
  name: SystemForLife
nodes: []
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/test/systemforlife/new-web-app-components.yaml',
        content: `version: ${SCHEMA_VERSION}
level: component
metadata:
  entityRef: test/systemforlife/new-web-app
  name: New Web App Components
nodes: []
dependencies: []
`,
      },
    ]);

    expect(tree).toHaveLength(1);
    const systemForLife = tree[0]?.children.find(child => child.name === 'SystemForLife');
    expect(systemForLife?.children.map(child => child.path)).toEqual([
      '/ws/blueprints/test/systemforlife/new-web-app-components.yaml',
    ]);
  });

  it('nests diagrams stored in a subfolder under their parent folder diagram even if level is context or entityRef matches', () => {
    const tree = buildSystemsTree([
      {
        path: '/ws/blueprints/cool/context.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: cool
  name: Cool
nodes: []
dependencies: []
`,
      },
      {
        path: '/ws/blueprints/cool/thing/containers.yaml',
        content: `version: ${SCHEMA_VERSION}
level: context
metadata:
  entityRef: cool
  name: Thing
nodes: []
dependencies: []
`,
      },
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.name).toBe('Cool');
    expect(tree[0]?.children.map(child => child.name)).toEqual(['Thing']);
  });
});

function system(
  id: string,
  entityRef: string,
  children: readonly SystemTreeNode[] = []
): SystemTreeNode {
  return {
    id,
    name: entityRef,
    level: 'component',
    entityRef,
    path: id,
    children,
  };
}

describe('findScopedSystemNode', () => {
  const canvas = system('/bp/canvas.yaml', 'acme/app/canvas');
  const app = system('/bp/app.yaml', 'acme/app', [canvas]);
  const roots = [system('/bp/context.yaml', 'acme', [app])];

  it('reveals the open canvas when the selected node is drawn on that canvas', () => {
    expect(
      findScopedSystemNode(roots, {
        path: '/bp/app.yaml',
        entityRef: 'acme/app/canvas/statefragment',
      })
    ).toBe(app);
  });

  it('reveals the child diagram when the selected node is that diagram', () => {
    expect(
      findScopedSystemNode(roots, {
        path: '/bp/app.yaml',
        entityRef: 'acme/app/canvas',
      })
    ).toBe(canvas);
  });

  it('reveals the deepest owning diagram when only a node is in scope', () => {
    expect(findScopedSystemNode(roots, { entityRef: 'acme/app/canvas/statefragment' })?.path).toBe(
      '/bp/canvas.yaml'
    );
  });

  it('matches the canvas path with or without a trailing slash', () => {
    expect(findScopedSystemNode(roots, { path: '/bp/app.yaml/' })).toBe(app);
  });

  it('prefers the node matching scope.path when two diagrams share an entityRef', () => {
    const first = system('/bp/new-web-app-components.yaml', 'test/new-web-app');
    const second = system('/bp/systemforlife/new-web-app-components.yaml', 'test/new-web-app');
    const duplicateRoots = [system('/bp/context.yaml', 'test', [first, second])];

    expect(
      findScopedSystemNode(duplicateRoots, {
        path: '/bp/systemforlife/new-web-app-components.yaml',
        entityRef: 'test/new-web-app',
      })
    ).toBe(second);
  });
});
