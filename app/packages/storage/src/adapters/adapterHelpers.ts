import type { ObjectStorageObjectMeta, ObjectStoragePort } from '../ports/objectStoragePort';
import { ObjectStoragePreconditionFailedError } from '../ports/objectStoragePort';

export function normalizeEtag(etag: string | null | undefined): string | undefined {
  return etag ? etag.replaceAll('"', '') : undefined;
}

export function concatByteChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

function isPreconditionFailedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as {
    name?: string;
    statusCode?: number;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    record.statusCode === 412 ||
    record.name === 'PreconditionFailed' ||
    record.name === '412' ||
    record.$metadata?.httpStatusCode === 412
  );
}

export async function withPreconditionCheck(
  key: string,
  operation: () => Promise<void>
): Promise<void> {
  try {
    await operation();
  } catch (error) {
    if (isPreconditionFailedError(error)) {
      throw new ObjectStoragePreconditionFailedError(key);
    }
    throw error;
  }
}

export function buildBaseObjectReaders(
  getObjectWithMeta: (key: string) => Promise<ObjectStorageObjectMeta>
): Pick<ObjectStoragePort, 'getObject' | 'getObjectText'> {
  return {
    async getObject(key: string): Promise<Uint8Array> {
      return (await getObjectWithMeta(key)).body;
    },
    async getObjectText(key: string): Promise<string> {
      return new TextDecoder().decode((await getObjectWithMeta(key)).body);
    },
  };
}
