import type { MapPanelAction } from '../../features/editorPreview/mapSession/ports';

export function panelAction(message: unknown): MapPanelAction | undefined {
  if (!isRecord(message)) return undefined;
  if (message.type === 'drill' && typeof message.entityRef === 'string') {
    return { type: 'drill', entityRef: message.entityRef };
  }
  if (message.type === 'back') return { type: 'back' };
  if (message.type === 'editSchema') return { type: 'editSchema' };
  if (message.type === 'breadcrumb' && typeof message.sourcePath === 'string') {
    return { type: 'breadcrumb', sourcePath: message.sourcePath };
  }
  if (message.type === 'sync' && typeof message.yaml === 'string') {
    return typeof message.path === 'string'
      ? { type: 'sync', yaml: message.yaml, path: message.path }
      : { type: 'sync', yaml: message.yaml };
  }
  if (message.type === 'saveBlueprint' && Array.isArray(message.files)) {
    const files = message.files.flatMap(file => {
      if (!isRecord(file) || typeof file.path !== 'string' || typeof file.yaml !== 'string') {
        return [];
      }
      return [{ path: file.path, yaml: file.yaml }];
    });
    return { type: 'saveBlueprint', files };
  }
  if (
    message.type === 'writeBlueprint' &&
    typeof message.path === 'string' &&
    typeof message.yaml === 'string'
  ) {
    return { type: 'writeBlueprint', path: message.path, yaml: message.yaml };
  }
  if (
    message.type === 'openSource' &&
    typeof message.requestId === 'string' &&
    typeof message.filepath === 'string'
  ) {
    return { type: 'openSource', requestId: message.requestId, filepath: message.filepath };
  }
  return undefined;
}

export function isRecord(message: unknown): message is Record<string, unknown> {
  return typeof message === 'object' && message !== null;
}
