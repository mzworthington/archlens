import { describe, expect, it } from 'vitest';
import { NO_CHANGES_COPY, UNSAVED_BLUEPRINT_COPY } from '../domain';

import { checkout, host } from '../testHost';

import { compareWithScan } from './handler';

describe('compare with a fresh scan', () => {
  it('uses the interest prompt while generation is off and does not scan', async () => {
    const editor = host({ trusted: true, enabled: false, choice: 'cancel' });

    await compareWithScan(editor);

    expect(editor.calls).toContain('prompt');
    expect(editor.calls.some(call => call.startsWith('sources:'))).toBe(false);
    expect(editor.reviews).toEqual([]);
  });

  it('stops before a scan when the open blueprint is unsaved', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      unsaved: true,
      sourceFiles: ['/repo/src/catalog.ts'],
    });

    await compareWithScan(editor);

    expect(editor.messages).toEqual([UNSAVED_BLUEPRINT_COPY]);
    expect(editor.calls.some(call => call.startsWith('sources:'))).toBe(false);
    expect(editor.reviews).toEqual([]);
  });

  it('shows an added system in the same review and writes nothing until Write blueprint', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'keep',
      files: [
        {
          path: '/repo/blueprints/context.yaml',
          content: checkout
            .replace('name: Checkout API', 'name: api')
            .replace('name: Billing', 'name: billing'),
        },
      ],
      sourceFiles: ['/repo/src/catalog.ts', '/repo/checkout/api.ts', '/repo/checkout/billing.ts'],
    });

    await compareWithScan(editor);

    expect(editor.reviews).toEqual([
      [
        { status: 'Added', name: 'checkout' },
        { status: 'Added', name: 'core' },
        { status: 'Removed', name: 'api' },
        { status: 'Removed', name: 'billing' },
      ],
    ]);
    expect(editor.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
  });

  it('says there are no changes when the blueprint already matches', async () => {
    const matching = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Repo
  entityRef: repo
nodes:
  - entityRef: repo/core
    type: software-system
    name: core
dependencies: []
`;
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [{ path: '/repo/blueprints/context.yaml', content: matching }],
      sourceFiles: ['/repo/src/catalog.ts'],
    });

    await compareWithScan(editor);

    expect(editor.messages).toEqual([NO_CHANGES_COPY]);
    expect(editor.reviews).toEqual([]);
  });
});
