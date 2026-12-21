import { describe, expect, it } from 'vitest';
import { NOTHING_TO_COPY, TRUST_COPY } from '../domain';
import { checkout, host } from '../testHost';

import { copyDiagram } from './handler';

describe('copy diagram command', () => {
  it('copies a flowchart and does not change the blueprint', async () => {
    const editor = host({
      trusted: true,
      schema: {
        name: 'Checkout',
        version: 'v4',
        level: 'context',
        nodes: [
          { entityRef: 'checkout/api', name: 'Checkout API', type: 'software-system' },
          { entityRef: 'checkout/billing', name: 'Billing', type: 'software-system' },
        ],
        dependencies: [{ from: 'checkout/api', to: 'checkout/billing', type: 'direct-call' }],
      },
    });

    await copyDiagram(editor);

    expect(editor.clipboard[0]).toContain('graph TD');
    expect(editor.clipboard[0]).toContain('Checkout API');
    expect(editor.clipboard[0]).toContain('Billing');
    expect(editor.calls).not.toContain('list:/repo');
  });

  it('copies the diagram on screen when a blueprint YAML is focused', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
      schema: {
        name: 'Checkout containers',
        version: 'v4',
        level: 'container',
        nodes: [{ entityRef: 'checkout/api', name: 'Child API', type: 'container' }],
        dependencies: [],
      },
    });

    await copyDiagram(editor);

    expect(editor.clipboard[0]).toContain('Child API');
    expect(editor.clipboard[0]).not.toContain('Billing');
  });

  it('copies Mermaid from the selected blueprint when the map is closed', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
    });

    await copyDiagram(editor);

    expect(editor.clipboard[0]).toContain('graph TD');
    expect(editor.clipboard[0]).toContain('Checkout API');
    expect(editor.clipboard[0]).toContain('Billing');
  });

  it('leaves the clipboard alone when the diagram has no systems', async () => {
    const editor = host({
      trusted: true,
      schema: { name: 'Empty', version: 'v4', level: 'context', nodes: [], dependencies: [] },
    });

    await copyDiagram(editor);

    expect(editor.messages).toEqual([NOTHING_TO_COPY]);
    expect(editor.clipboard).toEqual([]);
  });

  it('does not copy while the workspace is untrusted', async () => {
    const editor = host({
      trusted: false,
      schema: {
        name: 'Checkout',
        version: 'v4',
        level: 'context',
        nodes: [{ entityRef: 'checkout/api', name: 'Checkout API', type: 'software-system' }],
        dependencies: [],
      },
    });

    await copyDiagram(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.clipboard).toEqual([]);
  });
});
