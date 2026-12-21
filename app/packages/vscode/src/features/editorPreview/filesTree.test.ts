import { describe, expect, it } from 'vitest';
import { buildBlueprintFileTree } from './filesTree';

describe('files tree', () => {
  it('nests blueprint YAML under the folders that contain it', () => {
    expect(
      buildBlueprintFileTree([
        { path: '/repo/.archlens/blueprints/superamazingtest.yaml' },
        { path: '/repo/.archlens/blueprints/archlens/context.yaml' },
        { path: '/repo/.archlens/blueprints/archlens/app/adapters-components.yaml' },
        { path: '/repo/.archlens/blueprints/archlens/cloudflare/adapters-components.yaml' },
      ])
    ).toEqual([
      {
        kind: 'folder',
        path: '/repo/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'folder',
            path: '/repo/.archlens/blueprints/archlens/app',
            name: 'app',
            children: [
              {
                kind: 'file',
                path: '/repo/.archlens/blueprints/archlens/app/adapters-components.yaml',
                name: 'adapters-components.yaml',
              },
            ],
          },
          {
            kind: 'folder',
            path: '/repo/.archlens/blueprints/archlens/cloudflare',
            name: 'cloudflare',
            children: [
              {
                kind: 'file',
                path: '/repo/.archlens/blueprints/archlens/cloudflare/adapters-components.yaml',
                name: 'adapters-components.yaml',
              },
            ],
          },
          {
            kind: 'file',
            path: '/repo/.archlens/blueprints/archlens/context.yaml',
            name: 'context.yaml',
          },
        ],
      },
      {
        kind: 'file',
        path: '/repo/.archlens/blueprints/superamazingtest.yaml',
        name: 'superamazingtest.yaml',
      },
    ]);
  });

  it('keeps the system folder when every blueprint sits inside it', () => {
    expect(
      buildBlueprintFileTree(
        [{ path: '/repo/.archlens/blueprints/archlens/context.yaml' }],
        '.archlens/blueprints'
      )
    ).toEqual([
      {
        kind: 'folder',
        path: '/repo/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'file',
            path: '/repo/.archlens/blueprints/archlens/context.yaml',
            name: 'context.yaml',
          },
        ],
      },
    ]);
  });
});
