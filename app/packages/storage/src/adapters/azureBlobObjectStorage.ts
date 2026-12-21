import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type { AzureBlobStorageConfig } from '../config/objectStorageConfig';
import { joinObjectKey, normalizeObjectKeyPrefix, stripObjectKeyPrefix } from '../lib/objectKey';
import { toBodyBytes } from '../lib/toBodyBytes';
import type {
  ObjectStorageObjectMeta,
  ObjectStoragePort,
  ObjectStoragePutRequest,
} from '../ports/objectStoragePort';
import {
  buildBaseObjectReaders,
  concatByteChunks,
  normalizeEtag,
  withPreconditionCheck,
} from './adapterHelpers';

function resolveContainerClient(config: AzureBlobStorageConfig): ContainerClient {
  if (config.connectionString) {
    return BlobServiceClient.fromConnectionString(config.connectionString).getContainerClient(
      config.container
    );
  }
  if (config.accountUrl && config.sasToken) {
    const token = config.sasToken.replace(/^\?/, '');
    const separator = config.accountUrl.includes('?') ? '&' : '?';
    return new BlobServiceClient(`${config.accountUrl}${separator}${token}`).getContainerClient(
      config.container
    );
  }
  throw new Error(
    'Azure blob storage requires AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_ACCOUNT_URL + AZURE_STORAGE_SAS_TOKEN'
  );
}

async function readableToBytes(stream: NodeJS.ReadableStream | undefined): Promise<Uint8Array> {
  if (!stream) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) {
    chunks.push(
      typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk)
    );
  }
  return concatByteChunks(chunks);
}

export function createAzureBlobObjectStorage(config: AzureBlobStorageConfig): ObjectStoragePort {
  const container = resolveContainerClient(config);
  const prefix = normalizeObjectKeyPrefix(config.keyPrefix);

  const getObjectWithMeta = async (key: string): Promise<ObjectStorageObjectMeta> => {
    const blob = container.getBlockBlobClient(joinObjectKey(prefix, key));
    const response = await blob.download();
    const body = response.readableStreamBody
      ? await readableToBytes(response.readableStreamBody)
      : response.blobBody
        ? new Uint8Array(await (await response.blobBody).arrayBuffer())
        : new Uint8Array();
    return {
      body,
      etag: normalizeEtag(response.etag),
    };
  };

  return {
    provider: 'azure',
    ...buildBaseObjectReaders(getObjectWithMeta),
    getObjectWithMeta,
    async listObjectKeys(listPrefix: string): Promise<string[]> {
      const fullPrefix = joinObjectKey(prefix, listPrefix);
      const keys: string[] = [];
      for await (const item of container.listBlobsFlat({ prefix: fullPrefix })) {
        keys.push(stripObjectKeyPrefix(prefix, item.name));
      }
      return keys.sort((a, b) => a.localeCompare(b));
    },
    async putObject(request: ObjectStoragePutRequest): Promise<void> {
      const blob = container.getBlockBlobClient(joinObjectKey(prefix, request.key));
      const bytes = toBodyBytes(request.body);
      const conditions: { ifMatch?: string; ifNoneMatch?: string } = {};
      if (request.ifMatch) conditions.ifMatch = request.ifMatch;
      if (request.ifNoneMatch) conditions.ifNoneMatch = request.ifNoneMatch;
      await withPreconditionCheck(request.key, async () => {
        await blob.uploadData(bytes, {
          blobHTTPHeaders:
            request.contentType || request.cacheControl
              ? {
                  ...(request.contentType ? { blobContentType: request.contentType } : {}),
                  ...(request.cacheControl ? { blobCacheControl: request.cacheControl } : {}),
                }
              : undefined,
          conditions: Object.keys(conditions).length > 0 ? conditions : undefined,
        });
      });
    },
    async deleteObject(key: string): Promise<void> {
      const blob = container.getBlockBlobClient(joinObjectKey(prefix, key));
      await blob.deleteIfExists();
    },
  };
}
