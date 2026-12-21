import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceCatalogEntry } from '@archlens/core';

const catalog: WorkspaceCatalogEntry[] = [
  {
    path: 'blueprint/context.yaml',
    entityRef: 'blueprint/context',
    name: 'Context',
    level: 'context',
    nodeEntityRefs: [],
  },
];

describe('loadSampleWorkspaceSession', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('createSampleWorkspacePort uses bundled adapter when remote env is unset', async () => {
    vi.stubEnv('VITE_REMOTE_CATALOG_BASE_URL', '');
    const bundled = await import('./bundledSampleWorkspace');
    const { createSampleWorkspacePort } = await import('./sampleWorkspaceLoader');
    expect(createSampleWorkspacePort()).toBe(bundled.BundledSampleWorkspaceAdapter);
  });

  it('createSampleWorkspacePort prefers remote adapter when env is set', async () => {
    vi.stubEnv('VITE_REMOTE_CATALOG_BASE_URL', 'https://blueprints.example.test/');
    const remote = await import('./remoteCatalogWorkspace');
    const createRemote = vi
      .spyOn(remote, 'createRemoteCatalogWorkspaceAdapter')
      .mockReturnValue({ readFile: vi.fn() } as never);
    const { createSampleWorkspacePort } = await import('./sampleWorkspaceLoader');
    createSampleWorkspacePort();
    expect(createRemote).toHaveBeenCalledWith({
      baseUrl: 'https://blueprints.example.test/',
      workspaceName: 'samples',
    });
  });

  it('uses bundled catalog when remote env is unset', async () => {
    vi.stubEnv('VITE_REMOTE_CATALOG_BASE_URL', '');
    const bundled = await import('./bundledSampleWorkspace');
    vi.spyOn(bundled, 'loadBundledWorkspaceCatalog').mockResolvedValue(catalog);

    const { loadSampleWorkspaceSession } = await import('./sampleWorkspaceLoader');
    const session = await loadSampleWorkspaceSession();

    expect(session.usesRemoteCatalog).toBe(false);
    expect(session.catalog).toEqual(catalog);
    expect(session.workspacePort).toBe(bundled.BundledSampleWorkspaceAdapter);
  });

  it('falls back to bundled catalog when remote manifest is unavailable', async () => {
    vi.stubEnv('VITE_REMOTE_CATALOG_BASE_URL', 'https://blueprints.example.test/');
    const remote = await import('./remoteCatalogWorkspace');
    const bundled = await import('./bundledSampleWorkspace');
    vi.spyOn(remote, 'createRemoteCatalogWorkspaceAdapter').mockReturnValue({
      loadCatalog: vi.fn().mockRejectedValue(new Error('HTTP 404')),
    } as never);
    vi.spyOn(bundled, 'loadBundledWorkspaceCatalog').mockResolvedValue(catalog);

    const { loadSampleWorkspaceSession } = await import('./sampleWorkspaceLoader');
    const session = await loadSampleWorkspaceSession();

    expect(session.usesRemoteCatalog).toBe(false);
    expect(session.catalog).toEqual(catalog);
    expect(session.workspacePort).toBe(bundled.BundledSampleWorkspaceAdapter);
  });

  it('uses remote catalog when manifest resolves and keeps that revision on the same port', async () => {
    vi.stubEnv('VITE_REMOTE_CATALOG_BASE_URL', 'https://blueprints.example.test/');
    const remote = await import('./remoteCatalogWorkspace');
    const workspacePort = {
      loadCatalog: vi.fn().mockResolvedValue(catalog),
      getLoadedIdentity: () => ({
        revision: 'rev1',
        snapshotPrefix: 'snapshots/rev1/',
        publishedAt: '2026-08-04T12:00:00.000Z',
      }),
      readFile: vi.fn(),
    };
    const createRemote = vi
      .spyOn(remote, 'createRemoteCatalogWorkspaceAdapter')
      .mockReturnValue(workspacePort as never);

    const { loadSampleWorkspaceSession } = await import('./sampleWorkspaceLoader');
    const session = await loadSampleWorkspaceSession();

    expect(session.usesRemoteCatalog).toBe(true);
    expect(session.catalog).toEqual(catalog);
    expect(session.workspacePort).toBe(workspacePort);
    expect(workspacePort.loadCatalog).toHaveBeenCalledOnce();
    expect(workspacePort.getLoadedIdentity().revision).toBe('rev1');
    expect(createRemote).toHaveBeenCalledWith({
      baseUrl: 'https://blueprints.example.test/',
      workspaceName: 'samples',
    });
  });
});
