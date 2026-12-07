import type { SystemSchema } from '@archlens/core';
import {
  parseSchemaFromYaml,
  parseTraceLensIndexJson,
  resolveWorkspaceEntityRefs,
  systemSchemaPublicUrl,
  TRACELENS_INDEX_PATH,
  type WorkspaceCatalogEntry,
} from '@archlens/core';
import type { WorkingCopyPort, WorkspacePort, LoggerPort } from '../../../../core';
import { applyDiskFirstDraftResolution } from './openWorkspace';
import type { BlueprintStoreSet } from '../../store';

type LoadedSystem = { path: string; name: string; schema: SystemSchema; isIndexSummary?: boolean };

export type EnsureSystemLoadedDeps = {
  workspacePort: WorkspacePort;
  workingCopyPort: WorkingCopyPort;
  logger: LoggerPort;
  get: () => {
    loadedSystems: LoadedSystem[];
    workspaceCatalog: WorkspaceCatalogEntry[];
    workspaceName: string;
    nodeRefMap: Record<string, Record<string, string>>;
  };
  set: BlueprintStoreSet;
};

/** In-flight loads keyed by path so concurrent navigations coalesce. */
const inflightLoads = new Map<string, Promise<boolean>>();

const BATCH_FETCH_CONCURRENCY = 24;

function resolveSystemName(
  schema: SystemSchema,
  catalogEntry: WorkspaceCatalogEntry | undefined,
  path: string
): string {
  return (
    schema.name ||
    catalogEntry?.name ||
    path
      .split('/')
      .pop()!
      .replace(/\.ya?ml$/, '')
  );
}

function buildContextStubIfNeeded(
  path: string,
  catalogEntry: WorkspaceCatalogEntry | undefined,
  workspaceCatalog: readonly WorkspaceCatalogEntry[],
  existingPaths: ReadonlySet<string>
): { path: string; schema: SystemSchema } | null {
  const contextEntry =
    (catalogEntry?.parentEntityRef
      ? workspaceCatalog.find(
          e => e.level === 'context' && e.entityRef === catalogEntry.parentEntityRef
        )
      : undefined) ||
    workspaceCatalog.find(
      e => e.level === 'context' && path.startsWith(`${e.path.split('/')[0]}/`)
    ) ||
    workspaceCatalog.find(e => e.level === 'context');

  if (!contextEntry || existingPaths.has(contextEntry.path) || path === contextEntry.path) {
    return null;
  }

  return {
    path: contextEntry.path,
    schema: {
      name: contextEntry.name,
      version: systemSchemaPublicUrl(),
      level: 'context',
      entityRef: contextEntry.entityRef,
      nodes: contextEntry.nodeEntityRefs.map(entityRef => ({
        entityRef,
        type: 'software-system',
        name: entityRef,
      })),
      dependencies: [],
    },
  };
}

/**
 * Try loading scoped diagrams from a single precomputed `tracelens-index.json`
 * file instead of fetching N individual YAMLs. Returns false when no index exists.
 */
export async function loadTraceLensIndexSystems(
  paths: readonly string[],
  deps: EnsureSystemLoadedDeps,
  isCancelled?: () => boolean
): Promise<boolean> {
  const { get, set, logger, workspacePort } = deps;
  try {
    const raw = await workspacePort.readFile(TRACELENS_INDEX_PATH);
    if (isCancelled?.()) return true;
    const index = parseTraceLensIndexJson(JSON.parse(raw));
    if (!index) return false;

    const targetPaths = new Set(paths);
    const existingPaths = new Set(get().loadedSystems.map(s => s.path));
    const additions: LoadedSystem[] = [];

    for (const diagram of index.diagrams) {
      if (!targetPaths.has(diagram.path) || existingPaths.has(diagram.path)) continue;
      additions.push({
        path: diagram.path,
        name: diagram.name,
        schema: diagram.schema,
        isIndexSummary: true,
      });
    }

    if (additions.length > 0) {
      set({ loadedSystems: [...get().loadedSystems, ...additions] });
      logger.info('Loaded TraceLens index diagrams', { count: additions.length });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetch, parse, resolve, and commit a batch of workspace files in one store update.
 * Avoids O(N^2) entity-ref resolution and per-file re-renders on large scopes.
 */
export async function ensureSystemsLoadedBatch(
  paths: readonly string[],
  deps: EnsureSystemLoadedDeps,
  isCancelled?: () => boolean
): Promise<number> {
  const { get, set, logger, workspacePort, workingCopyPort } = deps;
  const alreadyLoaded = new Set(get().loadedSystems.map(s => s.path));
  const pendingPaths = paths.filter(path => !alreadyLoaded.has(path));
  if (pendingPaths.length === 0) return 0;

  const parsed: Array<{ path: string; name: string; schema: SystemSchema }> = [];
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < pendingPaths.length) {
      if (isCancelled?.()) return;
      const path = pendingPaths[nextIndex];
      nextIndex += 1;
      if (!path) continue;

      try {
        const catalogEntry = get().workspaceCatalog.find(e => e.path === path);
        const content = await workspacePort.readFile(path);
        const schema = parseSchemaFromYaml(content);
        parsed.push({
          path,
          name: resolveSystemName(schema, catalogEntry, path),
          schema,
        });
      } catch (err) {
        logger.error('Failed to lazy-load workspace system', err, { path });
      }
    }
  };

  const workerCount = Math.min(BATCH_FETCH_CONCURRENCY, pendingPaths.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  if (isCancelled?.() || parsed.length === 0) return 0;

  const { loadedSystems, workspaceCatalog, workspaceName } = get();
  const filesForResolve: Array<{ path: string; schema: SystemSchema }> = [
    ...loadedSystems.map(s => ({ path: s.path, schema: s.schema })),
    ...parsed.map(p => ({ path: p.path, schema: p.schema })),
  ];
  const existingPaths = new Set(filesForResolve.map(f => f.path));

  for (const item of parsed) {
    const catalogEntry = workspaceCatalog.find(e => e.path === item.path);
    const stub = buildContextStubIfNeeded(item.path, catalogEntry, workspaceCatalog, existingPaths);
    if (stub) {
      filesForResolve.unshift(stub);
      existingPaths.add(stub.path);
    }
  }

  const resolved = resolveWorkspaceEntityRefs(filesForResolve, workspaceName);
  const candidates: LoadedSystem[] = parsed.map(item => ({
    path: item.path,
    name: item.name,
    schema: resolved.schemas[item.path] || item.schema,
  }));

  const { systems } = await applyDiskFirstDraftResolution(
    candidates,
    resolved,
    workingCopyPort,
    logger
  );
  if (isCancelled?.() || systems.length === 0) return 0;

  const nextLoaded = [...get().loadedSystems];
  const loadedPathSet = new Set(nextLoaded.map(s => s.path));
  let added = 0;
  for (const system of systems) {
    if (!loadedPathSet.has(system.path)) {
      nextLoaded.push(system);
      loadedPathSet.add(system.path);
      added += 1;
    }
  }

  const nextNodeRefMap = { ...get().nodeRefMap, ...resolved.nodeRefMap };
  for (const system of systems) {
    nextNodeRefMap[system.path] = resolved.nodeRefMap[system.path] || {};
  }

  set({
    loadedSystems: nextLoaded,
    nodeRefMap: nextNodeRefMap,
  });
  logger.info('Batch-loaded workspace systems', { count: added });
  return added;
}

/**
 * Parse, resolve and draft-reconcile a single workspace file into `loadedSystems`.
 * No-ops when already cached. Returns false if the file cannot be loaded.
 */
export async function ensureSystemLoaded(
  path: string,
  deps: EnsureSystemLoadedDeps
): Promise<boolean> {
  const { get, set, logger, workspacePort, workingCopyPort } = deps;
  if (get().loadedSystems.some(s => s.path === path && !s.isIndexSummary)) {
    return true;
  }

  const existing = inflightLoads.get(path);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const catalogEntry = get().workspaceCatalog.find(e => e.path === path);
      const content = await workspacePort.readFile(path);
      const schema = parseSchemaFromYaml(content);
      const name =
        schema.name ||
        catalogEntry?.name ||
        path
          .split('/')
          .pop()!
          .replace(/\.ya?ml$/, '');

      const { loadedSystems, workspaceCatalog, workspaceName } = get();
      const filesForResolve: Array<{ path: string; schema: SystemSchema }> = [
        ...loadedSystems.map(s => ({ path: s.path, schema: s.schema })),
        { path, schema },
      ];

      // Stub the parent context (not the first catalog context) so short refs resolve.
      const contextEntry =
        (catalogEntry?.parentEntityRef
          ? workspaceCatalog.find(
              e => e.level === 'context' && e.entityRef === catalogEntry.parentEntityRef
            )
          : undefined) ||
        workspaceCatalog.find(
          e => e.level === 'context' && path.startsWith(`${e.path.split('/')[0]}/`)
        ) ||
        workspaceCatalog.find(e => e.level === 'context');
      if (
        contextEntry &&
        !filesForResolve.some(f => f.path === contextEntry.path) &&
        path !== contextEntry.path
      ) {
        filesForResolve.unshift({
          path: contextEntry.path,
          schema: {
            name: contextEntry.name,
            version: systemSchemaPublicUrl(),
            level: 'context',
            entityRef: contextEntry.entityRef,
            nodes: contextEntry.nodeEntityRefs.map(entityRef => ({
              entityRef,
              type: 'software-system',
              name: entityRef,
            })),
            dependencies: [],
          },
        });
      }

      const resolved = resolveWorkspaceEntityRefs(filesForResolve, workspaceName);
      const resolvedSchema = resolved.schemas[path] || schema;
      const candidate: LoadedSystem = { path, name, schema: resolvedSchema };

      const { systems } = await applyDiskFirstDraftResolution(
        [candidate],
        resolved,
        workingCopyPort,
        logger
      );
      const loaded = systems[0];
      if (!loaded) return false;

      const nextLoaded = [...get().loadedSystems];
      const existingIndex = nextLoaded.findIndex(s => s.path === path);
      if (existingIndex >= 0) {
        nextLoaded[existingIndex] = loaded;
      } else {
        nextLoaded.push(loaded);
      }

      set({
        loadedSystems: nextLoaded,
        nodeRefMap: {
          ...get().nodeRefMap,
          ...resolved.nodeRefMap,
          [path]: resolved.nodeRefMap[path] || {},
        },
      });
      logger.info('Lazy-loaded workspace system', { path, name: loaded.name });
      return true;
    } catch (err) {
      logger.error('Failed to lazy-load workspace system', err, { path });
      return false;
    } finally {
      inflightLoads.delete(path);
    }
  })();

  inflightLoads.set(path, promise);
  return promise;
}
