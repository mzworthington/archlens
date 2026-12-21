import {
  DEFAULT_CATALOG_PRUNE_POLICY,
  groupCatalogKeysForPrune,
  parseEstateFragmentManifest,
  parseRemoteCatalogLatestPointer,
  parseRemoteCatalogSnapshotManifest,
  planCatalogPrune,
  remoteCatalogLatestManifestKey,
  remoteCatalogSnapshotManifestKey,
  type CatalogPruneFragmentRunMeta,
  type CatalogPrunePlan,
  type CatalogPrunePolicy,
  type CatalogPruneSnapshotMeta,
} from '@archlens/core';
import { DEFAULT_STORAGE_CONCURRENCY, mapPool } from '../lib/mapPool';
import type { ObjectStoragePort } from '../ports/objectStoragePort';

export type PruneRemoteCatalogOptions = {
  dryRun: boolean;
  policy?: CatalogPrunePolicy;
  now?: Date;
  /** Max concurrent deletes (default 16). */
  concurrency?: number;
};

export type PruneRemoteCatalogResult = {
  dryRun: boolean;
  plan: CatalogPrunePlan;
  deletedKeys: string[];
  latestRevision: string | null;
};

async function readSnapshotMetas(
  storage: ObjectStoragePort,
  revisionIds: Iterable<string>,
  concurrency: number
): Promise<CatalogPruneSnapshotMeta[]> {
  return mapPool([...revisionIds], concurrency, async revisionId => {
    try {
      const raw = JSON.parse(
        await storage.getObjectText(remoteCatalogSnapshotManifestKey(revisionId))
      ) as unknown;
      const manifest = parseRemoteCatalogSnapshotManifest(raw);
      return { revisionId: manifest.revision, publishedAt: manifest.publishedAt };
    } catch {
      return { revisionId, publishedAt: '1970-01-01T00:00:00.000Z' };
    }
  });
}

async function readFragmentRunMetas(
  storage: ObjectStoragePort,
  runKeys: Iterable<string>,
  concurrency: number
): Promise<CatalogPruneFragmentRunMeta[]> {
  return mapPool([...runKeys], concurrency, async runKey => {
    const [fragmentKey, runId] = runKey.split('/') as [string, string];
    try {
      const raw = JSON.parse(
        await storage.getObjectText(`fragments/${fragmentKey}/${runId}/manifest.json`)
      ) as unknown;
      const manifest = parseEstateFragmentManifest(raw);
      return {
        fragmentKey: manifest.fragmentKey,
        runId: manifest.runId,
        publishedAt: manifest.publishedAt,
      };
    } catch {
      return {
        fragmentKey,
        runId,
        publishedAt: '1970-01-01T00:00:00.000Z',
      };
    }
  });
}

/**
 * List estate catalog keys, plan retention (core), optionally delete.
 * Never deletes `latest/` or `overlays/`.
 */
export async function planAndOptionallyPruneRemoteCatalog(
  storage: ObjectStoragePort,
  options: PruneRemoteCatalogOptions
): Promise<PruneRemoteCatalogResult> {
  const objectKeys = await storage.listObjectKeys('');
  const grouped = groupCatalogKeysForPrune(objectKeys);

  let latestRevision: string | null = null;
  try {
    const raw = JSON.parse(
      await storage.getObjectText(remoteCatalogLatestManifestKey())
    ) as unknown;
    latestRevision = parseRemoteCatalogLatestPointer(raw).revision;
  } catch {
    latestRevision = null;
  }

  const concurrency = options.concurrency ?? DEFAULT_STORAGE_CONCURRENCY;
  const [snapshots, fragmentRuns] = await Promise.all([
    readSnapshotMetas(storage, grouped.snapshotKeysByRevision.keys(), concurrency),
    readFragmentRunMetas(storage, grouped.fragmentKeysByRun.keys(), concurrency),
  ]);

  const plan = planCatalogPrune({
    latestRevision,
    snapshots,
    fragmentRuns,
    objectKeys,
    policy: options.policy ?? DEFAULT_CATALOG_PRUNE_POLICY,
    now: options.now ?? new Date(),
  });

  if (options.dryRun) {
    return { dryRun: true, plan, deletedKeys: [], latestRevision };
  }

  await mapPool(plan.deleteKeys, concurrency, key => storage.deleteObject(key));
  return { dryRun: false, plan, deletedKeys: plan.deleteKeys, latestRevision };
}
