import { describe, expect, it, vi } from 'vitest';
import { createEditorTelemetrySession } from './session';

describe('editor telemetry session', () => {
  it('does not load PostHog while archlens.telemetry.enabled is off', async () => {
    const loadClient = vi.fn();
    const session = createEditorTelemetrySession({
      gates: () => ({
        settingEnabled: false,
        hostTelemetryEnabled: true,
        tokenPresent: true,
        workspaceTrusted: true,
      }),
      loadClient,
      context: {
        host: 'vscode',
        extensionVersion: '0.3.920',
        listingChannel: 'sideload',
      },
      distinctId: () => 'anon-1',
    });

    await session.capture('editor_generate', { scope: 'workspace', outcome: 'ok' });

    expect(loadClient).not.toHaveBeenCalled();
  });

  it('records generate with editor tags and no user content when both gates are on', async () => {
    const captured: { distinctId: string; event: string; properties: Record<string, unknown> }[] =
      [];
    const session = createEditorTelemetrySession({
      gates: () => ({
        settingEnabled: true,
        hostTelemetryEnabled: true,
        tokenPresent: true,
        workspaceTrusted: true,
      }),
      loadClient: async () => ({
        capture: input => {
          captured.push(input);
        },
      }),
      context: {
        host: 'cursor',
        extensionVersion: '0.3.920',
        listingChannel: 'open-vsx',
      },
      distinctId: () => 'anon-1',
    });

    await session.capture('editor_generate', {
      scope: 'workspace',
      outcome: 'ok',
      file_path: '/repo/src/app.ts',
      yaml: 'nodes: []',
    });

    expect(captured).toEqual([
      {
        distinctId: 'anon-1',
        event: 'editor_generate',
        properties: {
          scope: 'workspace',
          outcome: 'ok',
          surface: 'editor',
          host: 'cursor',
          extension_version: '0.3.920',
          listing_channel: 'open-vsx',
        },
      },
    ]);
  });

  it('stops sending after host telemetry turns off', async () => {
    let hostTelemetryEnabled = true;
    const captured: string[] = [];
    const session = createEditorTelemetrySession({
      gates: () => ({
        settingEnabled: true,
        hostTelemetryEnabled,
        tokenPresent: true,
        workspaceTrusted: true,
      }),
      loadClient: async () => ({
        capture: input => {
          captured.push(input.event);
        },
      }),
      context: {
        host: 'vscode',
        extensionVersion: '0.3.920',
        listingChannel: 'marketplace',
      },
      distinctId: () => 'anon-1',
    });

    await session.capture('editor_map_open', { map_source: 'workspace' });
    hostTelemetryEnabled = false;
    await session.capture('editor_generate', { outcome: 'ok' });

    expect(captured).toEqual(['editor_map_open']);
  });
});
