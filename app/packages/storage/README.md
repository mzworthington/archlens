# @archlens/storage

Hexagonal object storage port shared by the CLI (publish) and Canvas (read).

## Port

`ObjectStoragePort` - `getObject`, `getObjectText`, `putObject`, `listObjectKeys`, `deleteObject`

The R2 path (`provider: 'r2'`) wraps sends with longer transient `InternalError` / 5xx retries (8 outer attempts). The HTTP consume path uses the same 8-attempt budget with backoff capped at 2s so Canvas can ride out CDN/R2 500s without waiting on the SDK send loop. Compose also skips re-uploading an existing content-hashed snapshot when `latest` already points at it.

Load coverage (concurrent publish puts + consume gets under injected 5xx) lives in `src/catalog/catalogPublishConsumeLoad.test.ts`. That is the catalog reliability gate — not the Yjs share-link collab path.

## Adapters

| Provider | Adapter                        | Typical use                            |
| -------- | ------------------------------ | -------------------------------------- |
| `r2`     | `createS3ObjectStorage`        | Hosted catalog publish (Cloudflare R2) |
| `s3`     | `createS3ObjectStorage`        | Customer AWS buckets                   |
| `azure`  | `createAzureBlobObjectStorage` | Customer Azure Blob containers         |
| `http`   | `createHttpObjectStorage`      | Read-only public CDN (Canvas sandbox)  |

## CLI

```bash
OBJECT_STORAGE_PROVIDER=r2 \
OBJECT_STORAGE_BUCKET=archlens-blueprint-catalog \
R2_ACCOUNT_ID=... \
R2_ACCESS_KEY_ID=... \
R2_SECRET_ACCESS_KEY=... \
archlens publish .archlens/blueprints/ --no-dry-run
```

## Canvas

Remote sandbox reads via the HTTP adapter (`@archlens/storage/http`) so the browser bundle does not include AWS/Azure SDKs.
