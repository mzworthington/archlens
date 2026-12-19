import { describe, expect, it, vi } from 'vitest';
import { createHostTelemetry } from './hostTelemetry';

describe('host telemetry binding', () => {
  it('does not load PostHog when the ArchLens setting is off', async () => {
    const loadClient = vi.fn();
    const telemetry = createHostTelemetry({
      settingEnabled: () => false,
      hostTelemetryEnabled: () => true,
      token: () => 'phc_test',
      workspaceTrusted: () => true,
      loadClient,
      host: 'vscode',
      extensionVersion: '0.3.920',
      listingChannel: 'sideload',
      distinctId: () => 'anon-1',
    });

    await telemetry.record('editor_activate');

    expect(loadClient).not.toHaveBeenCalled();
  });
});
