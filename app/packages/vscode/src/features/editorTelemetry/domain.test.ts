import { describe, expect, it } from 'vitest';
import {
  durationBucket,
  fileCountBucket,
  languageCounts,
  sanitizeEditorEvent,
  trackingAllowed,
} from './domain';

describe('editor tracking gates', () => {
  it('sends nothing while archlens.telemetry.enabled is off', () => {
    expect(
      trackingAllowed({
        settingEnabled: false,
        hostTelemetryEnabled: true,
        tokenPresent: true,
        workspaceTrusted: true,
      })
    ).toBe(false);
  });

  it('sends nothing while host telemetry is off even when the ArchLens setting is on', () => {
    expect(
      trackingAllowed({
        settingEnabled: true,
        hostTelemetryEnabled: false,
        tokenPresent: true,
        workspaceTrusted: true,
      })
    ).toBe(false);
  });

  it('sends nothing when the packaged build has no PostHog token', () => {
    expect(
      trackingAllowed({
        settingEnabled: true,
        hostTelemetryEnabled: true,
        tokenPresent: false,
        workspaceTrusted: true,
      })
    ).toBe(false);
  });

  it('sends nothing in Restricted Mode', () => {
    expect(
      trackingAllowed({
        settingEnabled: true,
        hostTelemetryEnabled: true,
        tokenPresent: true,
        workspaceTrusted: false,
      })
    ).toBe(false);
  });

  it('allows tracking only when the setting, host telemetry, token, and trust are all on', () => {
    expect(
      trackingAllowed({
        settingEnabled: true,
        hostTelemetryEnabled: true,
        tokenPresent: true,
        workspaceTrusted: true,
      })
    ).toBe(true);
  });
});

describe('editor tracking payload', () => {
  it('drops paths, YAML, source, names, and secrets from an event', () => {
    expect(
      sanitizeEditorEvent({
        name: 'editor_generate',
        properties: {
          scope: 'workspace',
          outcome: 'ok',
          file_path: '/Users/me/secret-repo/src/app.ts',
          yaml: 'nodes: []',
          source: 'export const x = 1',
          repository: 'secret-repo',
          folder: 'src',
          author: 'Ada',
          commit_message: 'fix login',
          email: 'ada@example.com',
          room_secret: 'hunter2',
        },
      })
    ).toEqual({
      name: 'editor_generate',
      properties: {
        scope: 'workspace',
        outcome: 'ok',
      },
    });
  });

  it('reports file counts as buckets rather than an exact total', () => {
    expect(fileCountBucket(0)).toBe('0');
    expect(fileCountBucket(7)).toBe('1-10');
    expect(fileCountBucket(40)).toBe('11-50');
    expect(fileCountBucket(120)).toBe('51-200');
    expect(fileCountBucket(500)).toBe('201+');
  });

  it('reports duration as a bucket rather than an exact millisecond count', () => {
    expect(durationBucket(200)).toBe('<1s');
    expect(durationBucket(2500)).toBe('1-5s');
    expect(durationBucket(9000)).toBe('5-15s');
    expect(durationBucket(30000)).toBe('15-60s');
    expect(durationBucket(90000)).toBe('60s+');
  });

  it('counts languages without keeping file paths', () => {
    expect(
      languageCounts([
        '/repo/src/app.ts',
        '/repo/src/lib.ts',
        '/repo/cmd/main.go',
        '/repo/README.md',
      ])
    ).toEqual({ TypeScript: 2, Go: 1 });
  });
});
