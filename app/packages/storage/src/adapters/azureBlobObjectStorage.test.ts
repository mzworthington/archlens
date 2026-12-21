import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectStoragePreconditionFailedError } from '../ports/objectStoragePort';

const mockState = vi.hoisted(() => {
  const download = vi.fn();
  const getProperties = vi.fn();
  const downloadToBuffer = vi.fn();
  const uploadData = vi.fn();
  const deleteIfExists = vi.fn();
  const listBlobsFlat = vi.fn();
  const getBlockBlobClient = vi.fn(() => ({
    download,
    getProperties,
    downloadToBuffer,
    uploadData,
    deleteIfExists,
  }));
  const getContainerClient = vi.fn(() => ({
    getBlockBlobClient,
    listBlobsFlat,
  }));
  const fromConnectionString = vi.fn(() => ({
    getContainerClient,
  }));
  const blobServiceUrls: string[] = [];

  class MockBlobServiceClient {
    static fromConnectionString = fromConnectionString;
    getContainerClient = getContainerClient;
    constructor(url: string) {
      blobServiceUrls.push(url);
    }
  }

  return {
    download,
    getProperties,
    downloadToBuffer,
    uploadData,
    deleteIfExists,
    listBlobsFlat,
    getBlockBlobClient,
    getContainerClient,
    fromConnectionString,
    blobServiceUrls,
    MockBlobServiceClient,
  };
});

vi.mock('@azure/storage-blob', () => ({
  BlobServiceClient: mockState.MockBlobServiceClient,
}));

import { createAzureBlobObjectStorage } from './azureBlobObjectStorage';

describe('Feature: Azure Blob object storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.blobServiceUrls.length = 0;
  });

  it('strips leading ? from sasToken and uses & when accountUrl already has a query string', () => {
    createAzureBlobObjectStorage({
      provider: 'azure',
      container: 'catalog',
      accountUrl: 'https://acct.blob.core.windows.net',
      sasToken: '?sv=2024-01-01&sig=abc',
    });
    expect(mockState.blobServiceUrls[0]).toBe(
      'https://acct.blob.core.windows.net?sv=2024-01-01&sig=abc'
    );

    createAzureBlobObjectStorage({
      provider: 'azure',
      container: 'catalog',
      accountUrl: 'https://acct.blob.core.windows.net?comp=list',
      sasToken: '?sv=2024-01-01&sig=abc',
    });
    expect(mockState.blobServiceUrls[1]).toBe(
      'https://acct.blob.core.windows.net?comp=list&sv=2024-01-01&sig=abc'
    );
  });

  it('reads body and etag from a single download() call in getObjectWithMeta', async () => {
    mockState.download.mockResolvedValue({
      etag: '"etag-123"',
      readableStreamBody: Readable.from([Buffer.from('hello '), Buffer.from('azure')]),
    });

    const storage = createAzureBlobObjectStorage({
      provider: 'azure',
      container: 'catalog',
      connectionString: 'UseDevelopmentStorage=true',
      keyPrefix: 'tenant-a',
    });

    const meta = await storage.getObjectWithMeta('snapshots/rev1/catalog.json');

    expect(mockState.getBlockBlobClient).toHaveBeenCalledWith(
      'tenant-a/snapshots/rev1/catalog.json'
    );
    expect(mockState.download).toHaveBeenCalledTimes(1);
    expect(mockState.getProperties).not.toHaveBeenCalled();
    expect(mockState.downloadToBuffer).not.toHaveBeenCalled();
    expect(meta.etag).toBe('etag-123');
    expect(new TextDecoder().decode(meta.body)).toBe('hello azure');
  });

  it('maps Azure 412 precondition failures to ObjectStoragePreconditionFailedError', async () => {
    mockState.uploadData.mockRejectedValue({ statusCode: 412 });

    const storage = createAzureBlobObjectStorage({
      provider: 'azure',
      container: 'catalog',
      connectionString: 'UseDevelopmentStorage=true',
    });

    await expect(
      storage.putObject({
        key: 'latest/manifest.json',
        body: '{}',
        ifMatch: 'old-etag',
      })
    ).rejects.toBeInstanceOf(ObjectStoragePreconditionFailedError);
  });
});
