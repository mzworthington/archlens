import {
  parseRemoteCatalogLatestPointer,
  parseWorkspaceCatalogJson,
  remoteCatalogLatestManifestKey,
  TRACELENS_INDEX_PATH,
  type RemoteCatalogLatestPointer,
  type WorkspaceCatalogEntry,
} from '@archlens/core';
import { createHttpObjectStorage } from '@archlens/storage/http';
import type { WorkspacePort } from '../../core';
import { CATALOG_BLUEPRINT_FETCH_CONCURRENCY, mapPool } from './catalogNetworkFetch';

export type RemoteCatalogWorkspaceOptions = {
  baseUrl: string;
  workspaceName: string;
  fetchImpl?: typeof fetch;
};

type ResolvedRemoteCatalog = {
  snapshotPrefix: string;
  revision: string;
  publishedAt: string;
  catalog: WorkspaceCatalogEntry[];
};

export type RemoteCatalogIdentity = {
  revision: string;
  snapshotPrefix: string;
  publishedAt: string;
};

export type RemoteCatalogWorkspacePort = WorkspacePort & {
  getLoadedIdentity(): RemoteCatalogIdentity | null;
  invalidateCache(): void;
  loadCatalog(): Promise<WorkspaceCatalogEntry[]>;
};

export function isRemoteCatalogWorkspacePort(
  port: WorkspacePort
): port is RemoteCatalogWorkspacePort {
  return 'getLoadedIdentity' in port && 'invalidateCache' in port && 'loadCatalog' in port;
}

/** Read `latest/manifest.json` without replacing the snapshot the canvas is using. */
export async function fetchRemoteCatalogLatestPointer(
  options: RemoteCatalogWorkspaceOptions
): Promise<RemoteCatalogLatestPointer> {
  const baseUrl = options.baseUrl.trim().replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${baseUrl}/${remoteCatalogLatestManifestKey()}`, {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for latest catalog pointer`);
  }
  return parseRemoteCatalogLatestPointer(JSON.parse(await response.text()));
}

async function fetchRemoteCatalogSnapshot(
  options: RemoteCatalogWorkspaceOptions
): Promise<ResolvedRemoteCatalog> {
  const normalizedBase = options.baseUrl.trim();
  const storage = createHttpObjectStorage({
    provider: 'http',
    baseUrl: normalizedBase,
    fetchImpl: options.fetchImpl,
  });
  const pointer = await fetchRemoteCatalogLatestPointer({
    ...options,
    baseUrl: normalizedBase,
  });
  const catalog = parseWorkspaceCatalogJson(
    JSON.parse(await storage.getObjectText(`${pointer.snapshotPrefix}catalog.json`))
  );
  return {
    snapshotPrefix: pointer.snapshotPrefix,
    revision: pointer.revision,
    publishedAt: pointer.publishedAt,
    catalog,
  };
}

export async function loadRemoteWorkspaceCatalog(
  options: RemoteCatalogWorkspaceOptions
): Promise<WorkspaceCatalogEntry[]> {
  const resolved = await fetchRemoteCatalogSnapshot(options);
  return resolved.catalog;
}

export function createRemoteCatalogWorkspaceAdapter(
  options: RemoteCatalogWorkspaceOptions
): RemoteCatalogWorkspacePort {
  let resolvedCatalogPromise: Promise<ResolvedRemoteCatalog> | null = null;
  let loadedIdentity: RemoteCatalogIdentity | null = null;

  function invalidateCache(): void {
    resolvedCatalogPromise = null;
    loadedIdentity = null;
  }

  async function resolveCatalog(): Promise<ResolvedRemoteCatalog> {
    if (resolvedCatalogPromise) {
      return resolvedCatalogPromise;
    }
    resolvedCatalogPromise = (async () => {
      try {
        const resolved = await fetchRemoteCatalogSnapshot(options);
        loadedIdentity = {
          revision: resolved.revision,
          snapshotPrefix: resolved.snapshotPrefix,
          publishedAt: resolved.publishedAt,
        };
        return resolved;
      } catch (error) {
        invalidateCache();
        throw error instanceof Error ? error : new Error(String(error));
      }
    })();
    return resolvedCatalogPromise;
  }

  async function fetchBlueprintContent(relativePath: string): Promise<string> {
    const normalized = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
    const resolved = await resolveCatalog();
    if (normalized !== TRACELENS_INDEX_PATH) {
      const allowed = new Set(resolved.catalog.map(entry => entry.path));
      if (!allowed.has(normalized)) {
        throw new Error(`Remote catalog does not contain blueprint path: ${normalized}`);
      }
    }

    const storage = createHttpObjectStorage({
      provider: 'http',
      baseUrl: options.baseUrl,
      fetchImpl: options.fetchImpl,
    });
    return storage.getObjectText(`${resolved.snapshotPrefix}${normalized}`);
  }

  return {
    selectDirectory: async () => true,
    readFile: async (relativePath: string): Promise<string> => fetchBlueprintContent(relativePath),
    writeFile: async () => false,
    getDirectoryName: () => options.workspaceName,
    hasPermission: async () => false,
    getLoadedIdentity: () => loadedIdentity,
    invalidateCache,
    loadCatalog: async () => (await resolveCatalog()).catalog,
    readDirectoryFiles: async (): Promise<Array<{ name: string; content: string }>> => {
      const resolved = await resolveCatalog();
      const paths = resolved.catalog.map(entry => entry.path);
      const contents = await mapPool(paths, CATALOG_BLUEPRINT_FETCH_CONCURRENCY, async name =>
        fetchBlueprintContent(name)
      );
      const entries = paths.map((name, index) => ({
        name,
        content: contents[index]!,
      }));
      return entries.sort((a, b) => a.name.localeCompare(b.name));
    },
  };
}
