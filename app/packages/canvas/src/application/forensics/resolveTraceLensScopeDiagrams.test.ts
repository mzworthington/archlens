import { describe, expect, it } from 'vitest';
import { resolveDiagramPathsForEntityScope } from './resolveTraceLensScopeDiagrams';

describe('resolveDiagramPathsForEntityScope', () => {
  it('collects home and child diagram paths from the workspace catalog', () => {
    const paths = resolveDiagramPathsForEntityScope('samples/golden-journey/checkout-day', [
      {
        path: 'containers.yaml',
        name: 'Golden Journey Estate',
        level: 'container',
        entityRef: 'samples/golden-journey',
        nodeEntityRefs: ['samples/golden-journey/checkout-day'],
      },
      {
        path: 'checkout-platform/checkout-day-containers.yaml',
        name: 'Checkout Day',
        level: 'container',
        entityRef: 'samples/golden-journey/checkout-day',
        nodeEntityRefs: [],
      },
    ]);

    expect(paths).toEqual(
      expect.arrayContaining(['containers.yaml', 'checkout-platform/checkout-day-containers.yaml'])
    );
  });

  it('collects descendant container and component diagrams in the scoped subtree', () => {
    const paths = resolveDiagramPathsForEntityScope('romini', [
      {
        path: 'romini/context.yaml',
        name: 'RoMini',
        level: 'context',
        entityRef: 'romini',
        nodeEntityRefs: ['romini', 'romini/src'],
      },
      {
        path: 'romini/src/containers.yaml',
        name: 'src',
        level: 'container',
        entityRef: 'romini/src',
        parentEntityRef: 'romini',
        nodeEntityRefs: ['romini/src/adapters'],
      },
      {
        path: 'romini/src/adapters-components.yaml',
        name: 'adapters',
        level: 'component',
        entityRef: 'romini/src/adapters',
        parentEntityRef: 'romini/src',
        nodeEntityRefs: ['romini/src/adapters/sqlite'],
      },
      {
        path: 'backstage/context.yaml',
        name: 'Backstage',
        level: 'context',
        entityRef: 'backstage',
        nodeEntityRefs: ['backstage'],
      },
    ]);

    expect(paths).toEqual(
      expect.arrayContaining([
        'romini/context.yaml',
        'romini/src/containers.yaml',
        'romini/src/adapters-components.yaml',
      ])
    );
    expect(paths).not.toContain('backstage/context.yaml');
  });
});
