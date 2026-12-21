import {
  materializeRemoteCatalogSnapshotBodies,
  remoteCatalogLatestManifestKey,
  remoteCatalogSnapshotManifestKey,
  type RemoteCatalogSnapshotPlan,
} from '@archlens/core';
import type { ObjectStoragePort } from '../ports/objectStoragePort';
import { uploadObjects } from '../lib/uploadObjects';

export type CatalogSnapshotUploadResult = {
  revisionId: string;
  provider: ObjectStoragePort['provider'];
  uploadedObjects: number;
  /** True when snapshot objects were already present and only `latest` was written. */
  reusedExistingSnapshot: boolean;
};

export type UploadRemoteCatalogSnapshotOptions = {
  /** CAS: update `latest/manifest.json` only if ETag matches. */
  latestIfMatch?: string;
  /** CAS: create `latest/manifest.json` only if missing (`*`). */
  latestIfNoneMatch?: string;
};

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    name?: string;
    code?: string;
    Code?: string;
    statusCode?: number;
    status?: number;
    $metadata?: { httpStatusCode?: number };
    message?: string;
  };
  if (err.statusCode === 404 || err.status === 404 || err.$metadata?.httpStatusCode === 404) {
    return true;
  }
  if (
    err.name === 'NoSuchKey' ||
    err.name === 'NotFound' ||
    err.code === 'NoSuchKey' ||
    err.code === 'BlobNotFound' ||
    err.Code === 'NoSuchKey'
  ) {
    return true;
  }
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return msg.includes('not found') || msg.includes('nosuchkey') || /\b404\b/.test(msg);
}

async function snapshotManifestExists(
  storage: ObjectStoragePort,
  revisionId: string
): Promise<boolean> {
  try {
    await storage.getObject(remoteCatalogSnapshotManifestKey(revisionId));
    return true;
  } catch (error) {
    if (isNotFoundError(error)) return false;
    throw error;
  }
}

export async function uploadRemoteCatalogSnapshot(
  plan: RemoteCatalogSnapshotPlan,
  storage: ObjectStoragePort,
  options: UploadRemoteCatalogSnapshotOptions = {}
): Promise<CatalogSnapshotUploadResult> {
  const latestKey = remoteCatalogLatestManifestKey();
  const reuseExisting = await snapshotManifestExists(storage, plan.revisionId);
  const materialized = materializeRemoteCatalogSnapshotBodies(plan).map(object => {
    if (object.key !== latestKey) return object;
    return {
      ...object,
      ...(options.latestIfMatch ? { ifMatch: options.latestIfMatch } : {}),
      ...(options.latestIfNoneMatch ? { ifNoneMatch: options.latestIfNoneMatch } : {}),
    };
  });
  const bodies = reuseExisting
    ? materialized.filter(object => object.key === latestKey)
    : materialized;

  const snapshotManifestKey = remoteCatalogSnapshotManifestKey(plan.revisionId);
  const result = await uploadObjects(storage, bodies, {
    writeLastKeys: [snapshotManifestKey, latestKey],
  });

  return {
    revisionId: plan.revisionId,
    provider: storage.provider,
    uploadedObjects: result.uploadedObjects,
    reusedExistingSnapshot: reuseExisting,
  };
}
