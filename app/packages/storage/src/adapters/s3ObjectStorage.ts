import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import type { S3CompatibleStorageConfig } from '../config/objectStorageConfig';
import { defaultSleep } from '../lib/httpTransientRetry';
import { joinObjectKey, normalizeObjectKeyPrefix, stripObjectKeyPrefix } from '../lib/objectKey';
import { toBodyBytes } from '../lib/toBodyBytes';
import { isTransientObjectStorageError } from '../lib/transientObjectStorageError';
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

async function streamToBytes(body: unknown): Promise<Uint8Array> {
  if (!body) return new Uint8Array();
  if (body instanceof Uint8Array) return body;
  if (typeof body === 'string') return new TextEncoder().encode(body);
  if (
    typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray ===
    'function'
  ) {
    return (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
  }
  return concatByteChunks(chunks);
}

/**
 * R2-only outer attempts after the AWS SDK has already exhausted its own retries.
 * Other S3-compatible backends do not get this wrapper.
 *
 * Tuned for Bun + R2 where SDK metadata often shows `attempts: 1` /
 * `$retryable: undefined` even for InternalError - the outer loop is the real
 * backoff. Caps near ~30s of sleep across a single send.
 */
const R2_TRANSIENT_SEND_ATTEMPTS = 8;

/** Exposed for unit tests. */
export function r2TransientBackoffMs(failedAttempts: number): number {
  return Math.min(8000, 250 * 2 ** Math.max(0, failedAttempts - 1));
}

async function withR2TransientRetry<T>(
  operation: () => Promise<T>,
  attempts: number,
  sleepFn: (ms: number) => Promise<void>
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientObjectStorageError(error) || attempt === attempts) {
        throw error;
      }
      await sleepFn(r2TransientBackoffMs(attempt));
    }
  }
  throw lastError;
}

export type S3ObjectStorageDeps = {
  send?: S3Client['send'];
  sleep?: (ms: number) => Promise<void>;
};

export function createS3ObjectStorage(
  config: S3CompatibleStorageConfig,
  deps: S3ObjectStorageDeps = {}
): ObjectStoragePort {
  const isR2 = config.provider === 'r2';
  const clientConfig: S3ClientConfig = {
    region: config.region ?? (isR2 ? 'auto' : 'us-east-1'),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // R2 occasionally returns InternalError; give the SDK a few more attempts there only.
    ...(isR2 ? { maxAttempts: 6 } : {}),
  };
  if (config.endpoint) {
    clientConfig.endpoint = config.endpoint;
  }

  const client = new S3Client(clientConfig);
  const rawSend = deps.send ?? client.send.bind(client);
  // Outer backoff is R2-specific; AWS S3 / other backends use the SDK defaults only.
  const send: S3Client['send'] = isR2
    ? (((command, options) =>
        withR2TransientRetry(
          () => rawSend(command, options),
          R2_TRANSIENT_SEND_ATTEMPTS,
          deps.sleep ?? defaultSleep
        )) as S3Client['send'])
    : rawSend;
  const prefix = normalizeObjectKeyPrefix(config.keyPrefix);
  const resolveKey = (key: string): string => joinObjectKey(prefix, key);

  const getObjectWithMeta = async (key: string): Promise<ObjectStorageObjectMeta> => {
    const response = await send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: resolveKey(key),
      })
    );
    return {
      body: await streamToBytes(response.Body),
      etag: normalizeEtag(response.ETag),
    };
  };

  return {
    provider: config.provider,
    ...buildBaseObjectReaders(getObjectWithMeta),
    getObjectWithMeta,
    async listObjectKeys(listPrefix: string): Promise<string[]> {
      const fullPrefix = resolveKey(listPrefix);
      const keys: string[] = [];
      let continuationToken: string | undefined;
      do {
        const response = await send(
          new ListObjectsV2Command({
            Bucket: config.bucket,
            Prefix: fullPrefix,
            ContinuationToken: continuationToken,
          })
        );
        for (const item of response.Contents ?? []) {
          if (item.Key) keys.push(stripObjectKeyPrefix(prefix, item.Key));
        }
        continuationToken = response.IsTruncated ? response.NextContinuationToken : undefined;
      } while (continuationToken);
      return keys.sort((a, b) => a.localeCompare(b));
    },
    async putObject(request: ObjectStoragePutRequest): Promise<void> {
      await withPreconditionCheck(request.key, async () => {
        await send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: resolveKey(request.key),
            Body: toBodyBytes(request.body),
            ContentType: request.contentType,
            ...(request.cacheControl ? { CacheControl: request.cacheControl } : {}),
            ...(request.ifMatch ? { IfMatch: request.ifMatch } : {}),
            ...(request.ifNoneMatch ? { IfNoneMatch: request.ifNoneMatch } : {}),
          })
        );
      });
    },
    async deleteObject(key: string): Promise<void> {
      await send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: resolveKey(key),
        })
      );
    },
  };
}
