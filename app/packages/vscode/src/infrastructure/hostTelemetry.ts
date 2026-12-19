import {
  createEditorTelemetrySession,
  type EditorCaptureClient,
  type EditorHostName,
  type ListingChannel,
} from '../features/editorTelemetry/session';
import type { EditorEventProperties } from '../features/editorTelemetry/domain';
import { resolveEditorPostHogToken } from './posthogEditorClient';

export type HostTelemetry = {
  record(name: string, properties?: EditorEventProperties): Promise<void>;
  stop(): Promise<void>;
};

export function createHostTelemetry(input: {
  settingEnabled: () => boolean;
  hostTelemetryEnabled: () => boolean;
  token: () => string | undefined;
  workspaceTrusted: () => boolean;
  loadClient: () => Promise<EditorCaptureClient | undefined>;
  host: EditorHostName;
  extensionVersion: string;
  listingChannel: ListingChannel;
  distinctId: () => string;
}): HostTelemetry {
  const session = createEditorTelemetrySession({
    gates: () => ({
      settingEnabled: input.settingEnabled(),
      hostTelemetryEnabled: input.hostTelemetryEnabled(),
      tokenPresent: resolveEditorPostHogToken(input.token()) !== undefined,
      workspaceTrusted: input.workspaceTrusted(),
    }),
    loadClient: input.loadClient,
    context: {
      host: input.host,
      extensionVersion: input.extensionVersion,
      listingChannel: input.listingChannel,
    },
    distinctId: input.distinctId,
  });

  return {
    record: (name, properties) => session.capture(name, properties),
    stop: () => session.stop(),
  };
}

export function editorHostName(appName: string): EditorHostName {
  return appName.toLowerCase().includes('cursor') ? 'cursor' : 'vscode';
}

export function listingChannelFromPath(input: {
  extensionPath: string;
  extensionMode: number;
}): ListingChannel {
  if (input.extensionMode !== 1) return 'sideload';
  const normalized = input.extensionPath.replaceAll('\\', '/').toLowerCase();
  if (normalized.includes('/.cursor/extensions/')) return 'open-vsx';
  if (normalized.includes('/.vscode/extensions/')) return 'marketplace';
  return 'sideload';
}
