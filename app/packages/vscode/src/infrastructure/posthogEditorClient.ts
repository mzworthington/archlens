import { PostHog } from 'posthog-node';
import type { EditorCaptureClient } from '../features/editorTelemetry/session';

const DEFAULT_EDITOR_POSTHOG_HOST = 'https://a.mzworthington.co.uk';

export function resolveEditorPostHogToken(token: string | undefined): string | undefined {
  const trimmed = token?.trim() ?? '';
  return trimmed === '' ? undefined : trimmed;
}

export function createPostHogEditorClient(input: {
  token: string;
  host?: string;
}): EditorCaptureClient {
  const client = new PostHog(input.token, {
    host: input.host ?? DEFAULT_EDITOR_POSTHOG_HOST,
    disableGeoip: true,
  });
  return {
    capture({ distinctId, event, properties }) {
      client.capture({
        distinctId,
        event,
        properties,
      });
    },
    async shutdown() {
      await client.shutdown();
    },
  };
}
