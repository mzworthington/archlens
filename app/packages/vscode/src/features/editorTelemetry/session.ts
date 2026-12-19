import {
  sanitizeEditorEvent,
  trackingAllowed,
  type EditorEventProperties,
  type TrackingGates,
} from './domain';

export type EditorHostName = 'vscode' | 'cursor';
export type ListingChannel = 'marketplace' | 'open-vsx' | 'sideload';

export type EditorTelemetryContext = {
  readonly host: EditorHostName;
  readonly extensionVersion: string;
  readonly listingChannel: ListingChannel;
};

export type EditorCaptureClient = {
  capture(input: {
    distinctId: string;
    event: string;
    properties: EditorEventProperties;
  }): void | Promise<void>;
  shutdown?(): void | Promise<void>;
};

export type EditorTelemetrySession = {
  capture(name: string, properties?: EditorEventProperties): Promise<void>;
  stop(): Promise<void>;
};

export function createEditorTelemetrySession(input: {
  gates: () => TrackingGates;
  loadClient: () => Promise<EditorCaptureClient | undefined>;
  context: EditorTelemetryContext;
  distinctId: () => string;
}): EditorTelemetrySession {
  let client: EditorCaptureClient | undefined;

  return {
    async capture(name, properties = {}) {
      if (!trackingAllowed(input.gates())) {
        if (client) {
          await client.shutdown?.();
          client = undefined;
        }
        return;
      }
      client ??= await input.loadClient();
      if (!client) return;
      const event = sanitizeEditorEvent({
        name,
        properties: {
          ...properties,
          surface: 'editor',
          host: input.context.host,
          extension_version: input.context.extensionVersion,
          listing_channel: input.context.listingChannel,
        },
      });
      await client.capture({
        distinctId: input.distinctId(),
        event: event.name,
        properties: event.properties,
      });
    },
    async stop() {
      if (!client) return;
      await client.shutdown?.();
      client = undefined;
    },
  };
}
