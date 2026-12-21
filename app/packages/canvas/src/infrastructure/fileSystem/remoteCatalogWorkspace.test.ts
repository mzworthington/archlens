import { describe, expect, it, vi } from 'vitest';
import {
  createRemoteCatalogWorkspaceAdapter,
  fetchRemoteCatalogLatestPointer,
  loadRemoteWorkspaceCatalog,
} from './remoteCatalogWorkspace';

const v4 = 'https://archlens.dev/schemas/v4/blueprint.schema.json';

const contextYaml = `
version: ${v4}
level: context
metadata:
  entityRef: samples
  name: Samples
nodes:
  - entityRef: samples/golden-journey
    type: software-system
    name: Golden Journey
dependencies: []
`;

const catalog = [
  {
    path: 'golden-journey/context.yaml',
    name: 'Samples',
    level: 'context' as const,
    entityRef: 'samples',
    nodeEntityRefs: ['samples/golden-journey'],
  },
];

describe('Feature: Hosted sandbox reads remote catalog', () => {
  it('follows latest pointer → catalog → lazy YAML consume protocol', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const href = String(input);
      if (href.endsWith('/latest/manifest.json')) {
        return new Response(
          JSON.stringify({
            revision: 'rev1',
            publishedAt: '2026-08-04T12:00:00.000Z',
            snapshotPrefix: 'snapshots/rev1/',
          }),
          { status: 200 }
        );
      }
      if (href.endsWith('/snapshots/rev1/catalog.json')) {
        return new Response(JSON.stringify(catalog), { status: 200 });
      }
      if (href.endsWith('/snapshots/rev1/golden-journey/context.yaml')) {
        return new Response(contextYaml, { status: 200 });
      }
      return new Response('missing', { status: 404 });
    });

    const options = {
      baseUrl: 'https://blueprints.example.dev/',
      workspaceName: 'samples',
      fetchImpl,
    };

    const loadedCatalog = await loadRemoteWorkspaceCatalog(options);
    expect(loadedCatalog).toHaveLength(1);
    const latestCalls = fetchImpl.mock.calls.filter(([input]) =>
      String(input).endsWith('/latest/manifest.json')
    );
    expect(latestCalls.length).toBeGreaterThan(0);
    for (const [, init] of latestCalls) {
      expect(init).toMatchObject({ cache: 'no-store' });
    }

    const adapter = createRemoteCatalogWorkspaceAdapter(options);
    const content = await adapter.readFile('golden-journey/context.yaml');
    expect(content).toContain('entityRef: samples');
    expect(adapter.getDirectoryName()).toBe('samples');
  });

  it('rejects diagram paths that are not listed in the remote catalog', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const href = String(input);
      if (href.endsWith('/latest/manifest.json')) {
        return new Response(
          JSON.stringify({
            revision: 'rev1',
            publishedAt: '2026-08-04T12:00:00.000Z',
            snapshotPrefix: 'snapshots/rev1/',
          }),
          { status: 200 }
        );
      }
      if (href.endsWith('/snapshots/rev1/catalog.json')) {
        return new Response(JSON.stringify(catalog), { status: 200 });
      }
      return new Response('missing', { status: 404 });
    });

    const adapter = createRemoteCatalogWorkspaceAdapter({
      baseUrl: 'https://blueprints.example.dev/',
      workspaceName: 'samples',
      fetchImpl,
    });

    await expect(adapter.readFile('missing/context.yaml')).rejects.toHaveProperty(
      'message',
      expect.stringMatching(/does not contain blueprint path/i)
    );
  });

  it('checks latest without replacing the snapshot already on the canvas', async () => {
    let revision = 'rev1';
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const href = String(input);
      if (href.endsWith('/latest/manifest.json')) {
        return new Response(
          JSON.stringify({
            revision,
            publishedAt: '2026-08-04T12:00:00.000Z',
            snapshotPrefix: `snapshots/${revision}/`,
          }),
          { status: 200 }
        );
      }
      if (href.endsWith('/snapshots/rev1/catalog.json')) {
        return new Response(JSON.stringify(catalog), { status: 200 });
      }
      if (href.endsWith('/snapshots/rev1/golden-journey/context.yaml')) {
        return new Response(contextYaml, { status: 200 });
      }
      if (href.endsWith('/snapshots/rev2/catalog.json')) {
        return new Response(JSON.stringify(catalog), { status: 200 });
      }
      return new Response('missing', { status: 404 });
    });

    const options = {
      baseUrl: 'https://blueprints.example.dev/',
      workspaceName: 'samples',
      fetchImpl,
    };

    const adapter = createRemoteCatalogWorkspaceAdapter(options);
    await adapter.loadCatalog();
    expect(adapter.getLoadedIdentity()?.revision).toBe('rev1');

    revision = 'rev2';
    const latest = await fetchRemoteCatalogLatestPointer(options);
    expect(latest.revision).toBe('rev2');
    expect(adapter.getLoadedIdentity()?.revision).toBe('rev1');

    await adapter.readFile('golden-journey/context.yaml');
    expect(fetchImpl.mock.calls.some(([input]) => String(input).includes('/snapshots/rev2/'))).toBe(
      false
    );

    adapter.invalidateCache();
    await adapter.loadCatalog();
    expect(adapter.getLoadedIdentity()?.revision).toBe('rev2');
  });

  it('isolates catalog cache per createRemoteCatalogWorkspaceAdapter instance', async () => {
    let revision = 'rev1';
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const href = String(input);
      if (href.endsWith('/latest/manifest.json')) {
        return new Response(
          JSON.stringify({
            revision,
            publishedAt: '2026-08-04T12:00:00.000Z',
            snapshotPrefix: `snapshots/${revision}/`,
          }),
          { status: 200 }
        );
      }
      if (href.endsWith(`/snapshots/${revision}/catalog.json`)) {
        return new Response(JSON.stringify(catalog), { status: 200 });
      }
      return new Response('missing', { status: 404 });
    });

    const adapterA = createRemoteCatalogWorkspaceAdapter({
      baseUrl: 'https://blueprints.example.dev/',
      workspaceName: 'samples',
      fetchImpl,
    });
    const adapterB = createRemoteCatalogWorkspaceAdapter({
      baseUrl: 'https://blueprints.example.dev/',
      workspaceName: 'samples',
      fetchImpl,
    });

    await adapterA.loadCatalog();
    expect(adapterA.getLoadedIdentity()?.revision).toBe('rev1');
    expect(adapterB.getLoadedIdentity()).toBeNull();

    revision = 'rev2';
    await adapterB.loadCatalog();
    expect(adapterB.getLoadedIdentity()?.revision).toBe('rev2');
    expect(adapterA.getLoadedIdentity()?.revision).toBe('rev1');
  });
});
