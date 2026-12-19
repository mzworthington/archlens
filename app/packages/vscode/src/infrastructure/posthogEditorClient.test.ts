import { describe, expect, it, vi } from 'vitest';

const capture = vi.fn();
const identify = vi.fn();
const shutdown = vi.fn(async () => undefined);
const constructed: { token: string; options: Record<string, unknown> }[] = [];

vi.mock('posthog-node', () => ({
  PostHog: class {
    constructor(token: string, options: Record<string, unknown>) {
      constructed.push({ token, options });
    }
    capture = capture;
    identify = identify;
    shutdown = shutdown;
  },
}));

import { createPostHogEditorClient, resolveEditorPostHogToken } from './posthogEditorClient';

describe('editor PostHog adapter', () => {
  it('does not create a client when the packaged token is missing', () => {
    expect(resolveEditorPostHogToken('')).toBeUndefined();
    expect(resolveEditorPostHogToken('   ')).toBeUndefined();
  });

  it('captures without identify and without session replay', async () => {
    constructed.length = 0;
    capture.mockClear();
    identify.mockClear();
    const client = createPostHogEditorClient({ token: 'phc_test' });
    await client.capture({
      distinctId: 'anon-1',
      event: 'editor_activate',
      properties: { surface: 'editor' },
    });

    expect(constructed).toEqual([
      {
        token: 'phc_test',
        options: {
          host: 'https://a.mzworthington.co.uk',
          disableGeoip: true,
        },
      },
    ]);
    expect(capture).toHaveBeenCalledWith({
      distinctId: 'anon-1',
      event: 'editor_activate',
      properties: { surface: 'editor' },
    });
    expect(identify).not.toHaveBeenCalled();
  });
});
