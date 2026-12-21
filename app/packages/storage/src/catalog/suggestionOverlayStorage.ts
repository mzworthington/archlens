import {
  parseSuggestionOverlayYaml,
  serializeSuggestionOverlay,
  suggestionOverlayObjectKey,
  tombstoneSuggestionOverlay,
  type SuggestionOverlay,
} from '@archlens/core';
import { DEFAULT_STORAGE_CONCURRENCY, mapPool } from '../lib/mapPool';
import type { ObjectStoragePort } from '../ports/objectStoragePort';

export type UploadSuggestionOverlayResult = {
  overlayId: string;
  key: string;
  provider: ObjectStoragePort['provider'];
};

/**
 * Write an accepted (or tombstoned) suggestion overlay under `overlays/{id}.yaml`.
 */
export async function uploadSuggestionOverlay(
  overlay: SuggestionOverlay,
  storage: ObjectStoragePort
): Promise<UploadSuggestionOverlayResult> {
  const key = suggestionOverlayObjectKey(overlay.overlayId);
  await storage.putObject({
    key,
    body: serializeSuggestionOverlay(overlay),
    contentType: 'application/yaml',
  });
  return { overlayId: overlay.overlayId, key, provider: storage.provider };
}

/**
 * Load every overlay document under `overlays/`.
 */
export async function loadSuggestionOverlaysFromStorage(
  storage: ObjectStoragePort
): Promise<SuggestionOverlay[]> {
  const keys = await storage.listObjectKeys('overlays/');
  const overlayKeys = keys.filter(key => key.endsWith('.yaml') || key.endsWith('.yml'));
  return mapPool(overlayKeys, DEFAULT_STORAGE_CONCURRENCY, async key =>
    parseSuggestionOverlayYaml(await storage.getObjectText(key))
  );
}

export async function rejectSuggestionOverlayInStorage(
  storage: ObjectStoragePort,
  overlayId: string,
  rejectedAt: string
): Promise<UploadSuggestionOverlayResult> {
  const key = suggestionOverlayObjectKey(overlayId);
  const existing = parseSuggestionOverlayYaml(await storage.getObjectText(key));
  const tombstone = tombstoneSuggestionOverlay(existing, rejectedAt);
  return uploadSuggestionOverlay(tombstone, storage);
}
