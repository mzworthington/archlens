import type {
  ObjectStoragePort,
  ObjectStoragePutRequest,
  PutObjectsOptions,
} from '../ports/objectStoragePort';
import { DEFAULT_STORAGE_CONCURRENCY, mapPool } from './mapPool';
import { joinObjectKey, normalizeObjectKeyPrefix } from './objectKey';

export type UploadObjectsResult = {
  uploadedObjects: number;
};

/**
 * Upload objects through an `ObjectStoragePort`, optionally deferring pointer keys
 * until all snapshot objects are written (ADR-0010 atomic cutover).
 */
export async function uploadObjects(
  storage: ObjectStoragePort,
  objects: readonly ObjectStoragePutRequest[],
  options: PutObjectsOptions & { keyPrefix?: string } = {}
): Promise<UploadObjectsResult> {
  const prefix = normalizeObjectKeyPrefix(options.keyPrefix);
  const writeLast = new Set(options.writeLastKeys ?? []);
  const snapshotObjects: ObjectStoragePutRequest[] = [];
  const deferredByKey = new Map<string, ObjectStoragePutRequest[]>();

  for (const object of objects) {
    if (!writeLast.has(object.key)) {
      snapshotObjects.push(object);
      continue;
    }
    const list = deferredByKey.get(object.key);
    if (list) list.push(object);
    else deferredByKey.set(object.key, [object]);
  }

  const put = async (object: ObjectStoragePutRequest): Promise<void> => {
    await storage.putObject({
      ...object,
      key: joinObjectKey(prefix, object.key),
    });
  };

  await mapPool(snapshotObjects, options.concurrency ?? DEFAULT_STORAGE_CONCURRENCY, put);
  for (const key of writeLast) {
    const matching = deferredByKey.get(key);
    if (!matching) continue;
    for (const object of matching) {
      await put(object);
    }
  }

  return { uploadedObjects: objects.length };
}
