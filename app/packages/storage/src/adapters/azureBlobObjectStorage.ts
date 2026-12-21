import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type { AzureBlobStorageConfig } from '../config/objectStorageConfig';
import { joinObjectKey, normalizeObjectKeyPrefix } from '../lib/objectKey';
import type {
  ObjectStorageObjectMeta,
  ObjectStoragePort,
  ObjectStoragePutRequest,
} from '../ports/objectStoragePort';
import { ObjectStoragePreconditionFailedError } from '../ports/objectStoragePort';

function toBodyBytes(body: string | Uint8Array): Uint8Array {
  return typeof body === 'string' ? new TextEncoder().encode(body) : body;
}

function trimTrailingSlashes(value: string): string {
  let trimmed = value;
  while (trimmed.endsWith('/')) trimmed = trimmed.slice(0, -1);
  return trimmed;
}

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
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

function isAzurePreconditionFailed(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const statusCode = (error as { statusCode?: number }).statusCode;
  return statusCode === 412;
}

export function createAzureBlobObjectStorage(config: AzureBlobStorageConfig): ObjectStoragePort {
  const container = resolveContainerClient(config);
  const prefix = normalizeObjectKeyPrefix(config.keyPrefix);

  return {
    provider: 'azure',
    async getObject(key: string): Promise<Uint8Array> {
      return (await this.getObjectWithMeta(key)).body;
    },
    async getObjectText(key: string): Promise<string> {
      const bytes = await this.getObject(key);
      return new TextDecoder().decode(bytes);
    },
    async getObjectWithMeta(key: string): Promise<ObjectStorageObjectMeta> {
      const blob = container.getBlockBlobClient(joinObjectKey(prefix, key));
      const response = await blob.download();
      const body = response.readableStreamBody
        ? await readableToBytes(response.readableStreamBody)
        : response.blobBody
          ? new Uint8Array(await (await response.blobBody).arrayBuffer())
          : new Uint8Array();
      return {
        body,
        etag: response.etag?.replaceAll('"', ''),
      };
    },
    async listObjectKeys(listPrefix: string): Promise<string[]> {
      const fullPrefix = joinObjectKey(prefix, listPrefix);
      const keys: string[] = [];
      for await (const item of container.listBlobsFlat({ prefix: fullPrefix })) {
        const name = item.name;
        if (prefix) {
          const withSlash = `${trimTrailingSlashes(prefix)}/`;
          keys.push(name.startsWith(withSlash) ? name.slice(withSlash.length) : name);
        } else {
          keys.push(name);
        }
      }
      return keys.sort((a, b) => a.localeCompare(b));
    },
    async putObject(request: ObjectStoragePutRequest): Promise<void> {
      const blob = container.getBlockBlobClient(joinObjectKey(prefix, request.key));
      const bytes = toBodyBytes(request.body);
      const conditions: { ifMatch?: string; ifNoneMatch?: string } = {};
      if (request.ifMatch) conditions.ifMatch = request.ifMatch;
      if (request.ifNoneMatch) conditions.ifNoneMatch = request.ifNoneMatch;
      try {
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
      } catch (error) {
        if (isAzurePreconditionFailed(error)) {
          throw new ObjectStoragePreconditionFailedError(request.key);
        }
        throw error;
      }
    },
    async deleteObject(key: string): Promise<void> {
      const blob = container.getBlockBlobClient(joinObjectKey(prefix, key));
      await blob.deleteIfExists();
    },
  };
}
