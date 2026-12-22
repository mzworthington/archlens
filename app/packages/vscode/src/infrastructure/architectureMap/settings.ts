import {
  DEFAULT_BLUEPRINTS_FOLDER,
  safeBlueprintsFolder,
} from '../../features/editorPreview/copyConstants';
import {
  DEFAULT_FORENSICS_ENABLED,
  DEFAULT_FORENSICS_SINCE_DAYS,
  resolveForensicsSettings,
} from '../../features/editorPreview/workspaceForensics';
import type { FileUri, VsCodeHostLike as VsCodeLike } from '../vscodeTypes';

export function configuredBlueprintsFolder<Uri extends FileUri>(api: VsCodeLike<Uri>): string {
  const configured = api.workspace
    .getConfiguration('archlens')
    .get('blueprintsFolder', DEFAULT_BLUEPRINTS_FOLDER);
  return safeBlueprintsFolder(configured);
}

export function configuredForensicsSettings<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): { enabled: boolean; sinceDays: number } {
  const section = api.workspace.getConfiguration('archlens');
  return resolveForensicsSettings({
    enabled: section.get('forensics.enabled', DEFAULT_FORENSICS_ENABLED),
    sinceDays: section.get('forensics.sinceDays', DEFAULT_FORENSICS_SINCE_DAYS),
  });
}

export function configuredMapTheme<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): 'light' | 'dark' | 'system' {
  const configured = api.workspace.getConfiguration('archlens').get<string>('theme', 'light');
  if (configured === 'system' || configured === 'dark') return configured;
  return 'light';
}
