import { describe, it, expect } from 'vitest';
import {
  buildWorkspaceCatalog,
  buildCatalogAncestorChain,
  listChildDiagramExternals,
  mergeWorkspaceCatalogEntries,
  resolveChildDiagramEntry,
  resolveEntityHome,
} from './workspaceCatalog';
import type { SystemSchema } from '../models/schema';

describe('workspaceCatalog', () => {
  it('treats sibling context diagrams as peers without a shared parent context', () => {
    const application: SystemSchema = {
      name: 'Application',
      version: '1.0.0',
      level: 'context',
      entityRef: 'application',
      nodes: [{ entityRef: 'eshop', type: 'software-system', name: 'Eshop' }],
      dependencies: [],
    };
    const samplesSchema: SystemSchema = {
      name: 'Samples',
      version: '1.0.0',
      level: 'context',
      entityRef: 'samples',
      nodes: [],
      dependencies: [],
    };
    const infrastructure: SystemSchema = {
      name: 'Infrastructure',
      version: '1.0.0',
      level: 'context',
      entityRef: 'infrastructure',
      nodes: [],
      dependencies: [],
    };
    const eshopContainers: SystemSchema = {
      name: 'Eshop Containers',
      version: '1.0.0',
      level: 'container',
      entityRef: 'eshop',
      nodes: [],
      dependencies: [],
    };

    const catalog = buildWorkspaceCatalog([
      { path: 'application/context.yaml', schema: application },
      { path: 'golden-journey/context.yaml', schema: samplesSchema },
      { path: 'infrastructure/context.yaml', schema: infrastructure },
      { path: 'eshop/containers.yaml', schema: eshopContainers },
    ]);

    expect(catalog.find(e => e.entityRef === 'samples')?.parentEntityRef).toBeUndefined();
    expect(catalog.find(e => e.entityRef === 'infrastructure')?.parentEntityRef).toBeUndefined();
    expect(catalog.find(e => e.entityRef === 'application')?.parentEntityRef).toBeUndefined();
    expect(catalog.find(e => e.entityRef === 'eshop')?.parentEntityRef).toBe('application');
  });

  it('builds ancestor chains from catalog parent links', () => {
    const application: SystemSchema = {
      name: 'Application',
      version: '1.0.0',
      level: 'context',
      entityRef: 'application',
      nodes: [{ entityRef: 'eshop', type: 'software-system', name: 'Eshop' }],
      dependencies: [],
    };
    const eshopContainers: SystemSchema = {
      name: 'Eshop Containers',
      version: '1.0.0',
      level: 'container',
      entityRef: 'eshop',
      nodes: [],
      dependencies: [],
    };
    const catalog = buildWorkspaceCatalog([
      { path: 'application/context.yaml', schema: application },
      { path: 'eshop/containers.yaml', schema: eshopContainers },
    ]);

    expect(buildCatalogAncestorChain(catalog, 'eshop').map(entry => entry.entityRef)).toEqual([
      'application',
      'eshop',
    ]);
  });

  it('derives entityRef from schema name when missing', () => {
    const orphan: SystemSchema = {
      name: 'Orphan System',
      version: '1.0.0',
      level: 'container',
      nodes: [],
      dependencies: [],
    };
    const catalog = buildWorkspaceCatalog([{ path: 'orphan.yaml', schema: orphan }]);
    expect(catalog[0]?.entityRef).toBe('orphan-system');
  });

  describe('resolveEntityHome', () => {
    const context: SystemSchema = {
      name: 'Context',
      version: '1.0.0',
      level: 'context',
      nodes: [{ entityRef: 'billing', type: 'software-system', name: 'Billing' }],
      dependencies: [],
    };
    const containers: SystemSchema = {
      name: 'Billing Containers',
      version: '1.0.0',
      level: 'container',
      entityRef: 'billing',
      nodes: [{ entityRef: 'billing/api', type: 'microservice', name: 'API' }],
      dependencies: [],
    };
    const catalog = buildWorkspaceCatalog([
      { path: 'context.yaml', schema: context },
      { path: 'containers.yaml', schema: containers },
    ]);

    it('returns the diagram entry when entityRef is a diagram identity', () => {
      expect(resolveEntityHome(catalog, 'billing')?.path).toBe('containers.yaml');
    });

    it('returns the owning diagram when entityRef is a native node', () => {
      expect(resolveEntityHome(catalog, 'billing/api')?.path).toBe('containers.yaml');
    });

    it('prefers the context diagram when context and containers share an entityRef', () => {
      const stressContext: SystemSchema = {
        name: 'AdviceLens Stress Tests',
        version: '1.0.0',
        level: 'context',
        entityRef: 'advicelens-stress',
        nodes: [
          {
            entityRef: 'advicelens-stress',
            type: 'group',
            name: 'AdviceLens Stress Tests',
          },
        ],
        dependencies: [],
      };
      const stressContainers: SystemSchema = {
        name: 'AdviceLens Stress Tests',
        version: '1.0.0',
        level: 'container',
        entityRef: 'advicelens-stress',
        nodes: [],
        dependencies: [],
      };
      // containers.yaml sorts before context.yaml - regression for peer context URLs
      const ambiguous = buildWorkspaceCatalog([
        { path: 'advicelens-stress/containers.yaml', schema: stressContainers },
        { path: 'advicelens-stress/context.yaml', schema: stressContext },
      ]);

      expect(resolveEntityHome(ambiguous, 'advicelens-stress')?.path).toBe(
        'advicelens-stress/context.yaml'
      );
      expect(resolveChildDiagramEntry(ambiguous, 'advicelens-stress')?.path).toBe(
        'advicelens-stress/containers.yaml'
      );
    });

    it('returns undefined when entityRef is not in the workspace', () => {
      expect(resolveEntityHome(catalog, 'missing/service')).toBeUndefined();
      expect(resolveEntityHome(catalog, '')).toBeUndefined();
    });

    it('ignores external proxy nodes when resolving the canonical home diagram', () => {
      const notifications: SystemSchema = {
        name: 'Notifications Components',
        version: '1.0.0',
        level: 'component',
        entityRef: 'backstage/plugins/notifications',
        nodes: [
          {
            entityRef: 'backstage/plugins/techdocs-react/api',
            type: 'component',
            name: 'api Service (External)',
            external: true,
          },
        ],
        dependencies: [],
      };
      const techdocs: SystemSchema = {
        name: 'Techdocs Components',
        version: '1.0.0',
        level: 'component',
        entityRef: 'backstage/plugins/techdocs-react',
        nodes: [
          {
            entityRef: 'backstage/plugins/techdocs-react/api',
            type: 'component',
            name: 'api Service',
          },
        ],
        dependencies: [],
      };

      const proxyCatalog = buildWorkspaceCatalog([
        { path: 'plugins/notifications-components.yaml', schema: notifications },
        { path: 'plugins/techdocs-react-components.yaml', schema: techdocs },
      ]);

      expect(resolveEntityHome(proxyCatalog, 'backstage/plugins/techdocs-react/api')?.path).toBe(
        'plugins/techdocs-react-components.yaml'
      );
    });
  });

  describe('resolveChildDiagramEntry', () => {
    const context: SystemSchema = {
      name: 'Context',
      version: '1.0.0',
      level: 'context',
      nodes: [{ entityRef: 'billing', type: 'software-system', name: 'Billing' }],
      dependencies: [],
    };
    const containers: SystemSchema = {
      name: 'Billing Containers',
      version: '1.0.0',
      level: 'container',
      entityRef: 'billing',
      nodes: [
        { entityRef: 'billing/api', type: 'microservice', name: 'API' },
        {
          entityRef: 'billing/legacy',
          type: 'microservice',
          name: 'Legacy (External)',
          external: true,
        },
      ],
      dependencies: [],
    };
    const catalog = buildWorkspaceCatalog([
      { path: 'context.yaml', schema: context },
      { path: 'containers.yaml', schema: containers },
    ]);
    const loadedSystems = [
      { path: 'context.yaml', schema: context },
      { path: 'containers.yaml', schema: containers },
    ];

    it('returns the child diagram entry for a parent node entityRef', () => {
      expect(resolveChildDiagramEntry(catalog, 'billing')?.path).toBe('containers.yaml');
    });

    it('returns undefined when only a context diagram shares the entityRef', () => {
      const contextOnly = buildWorkspaceCatalog([
        {
          path: 'gpio/context.yaml',
          schema: {
            name: 'GPIO',
            version: '1.0.0',
            level: 'context',
            entityRef: 'gpio',
            nodes: [{ entityRef: 'gpio', type: 'software-system', name: 'GPIO' }],
            dependencies: [],
          },
        },
      ]);
      expect(resolveChildDiagramEntry(contextOnly, 'gpio')).toBeUndefined();
    });

    it('returns undefined when no child diagram exists', () => {
      expect(resolveChildDiagramEntry(catalog, 'missing')).toBeUndefined();
    });

    it('lists external nodes on the child diagram', () => {
      expect(listChildDiagramExternals(catalog, loadedSystems, 'billing')).toEqual([
        {
          entityRef: 'billing/legacy',
          name: 'Legacy (External)',
          type: 'microservice',
        },
      ]);
    });

    it('returns an empty list when the child diagram has no externals', () => {
      const emptyChild: SystemSchema = {
        ...containers,
        nodes: [{ entityRef: 'billing/api', type: 'microservice', name: 'API' }],
      };
      const systems = [
        { path: 'context.yaml', schema: context },
        { path: 'containers.yaml', schema: emptyChild },
      ];
      expect(listChildDiagramExternals(catalog, systems, 'billing')).toEqual([]);
    });
  });

  describe('mergeWorkspaceCatalogEntries', () => {
    it('keeps path stubs when lazy load only has a subset of diagrams', () => {
      const base = [
        {
          path: 'context.yaml',
          name: 'Context',
          level: 'context' as const,
          entityRef: 'billing',
          nodeEntityRefs: [],
        },
        {
          path: 'containers.yaml',
          name: 'Containers',
          level: 'container' as const,
          entityRef: 'billing/api',
          nodeEntityRefs: [],
        },
      ];
      const loaded = [
        {
          path: 'context.yaml',
          name: 'Context',
          level: 'context' as const,
          entityRef: 'billing',
          nodeEntityRefs: ['billing/api'],
        },
      ];

      const merged = mergeWorkspaceCatalogEntries(base, loaded);
      expect(merged).toHaveLength(2);
      expect(merged.find(e => e.path === 'containers.yaml')?.entityRef).toBe('billing/api');
      expect(merged.find(e => e.path === 'context.yaml')?.nodeEntityRefs).toEqual(['billing/api']);
    });

    it('links a component diagram to its container ancestor by entityRef prefix even when container nodes are absent', () => {
      const context: SystemSchema = {
        version: '4.0.0',
        name: 'Test',
        level: 'context',
        entityRef: 'test',
        nodes: [
          {
            id: 'sys',
            type: 'software-system',
            name: 'SystemForLife',
            entityRef: 'test/systemforlife',
          },
        ],
        dependencies: [],
      };
      const containers: SystemSchema = {
        version: '4.0.0',
        name: 'SystemForLife',
        level: 'container',
        entityRef: 'test/systemforlife',
        nodes: [],
        dependencies: [],
      };
      const components: SystemSchema = {
        version: '4.0.0',
        name: 'New Web App Components',
        level: 'component',
        entityRef: 'test/systemforlife/new-web-app',
        nodes: [],
        dependencies: [],
      };

      const catalog = buildWorkspaceCatalog([
        { path: 'test/context.yaml', schema: context },
        { path: 'test/systemforlife/containers.yaml', schema: containers },
        { path: 'test/systemforlife/new-web-app-components.yaml', schema: components },
      ]);

      expect(
        catalog.find(e => e.path === 'test/systemforlife/new-web-app-components.yaml')
          ?.parentEntityRef
      ).toBe('test/systemforlife');
    });
  });
});
