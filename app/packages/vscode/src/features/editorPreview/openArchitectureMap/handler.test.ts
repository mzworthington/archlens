import { describe, expect, it } from 'vitest';
import { NO_WORKSPACE_COPY, TRUST_COPY } from '../domain';
import { checkout, host } from '../testHost';
import { openArchitectureMap, openBlueprintFile } from './handler';

describe('open architecture map command', () => {
  it('does not read a blueprint while the workspace is untrusted', async () => {
    const editor = host({
      trusted: false,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });

    await openArchitectureMap(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.calls).toEqual([]);
    expect(editor.diagrams).toEqual([]);
  });

  it('shows the systems from the blueprint in a trusted folder', async () => {
    const editor = host({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });

    await openArchitectureMap(editor);

    expect(editor.diagrams).toEqual(['Checkout API, Billing']);
    expect(editor.calls).toContain('list:/repo');
  });

  it('records a workspace map open without the blueprint path', async () => {
    const editor = host({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });

    await openArchitectureMap(editor);

    expect(editor.events).toContainEqual({
      name: 'editor_map_open',
      properties: { map_source: 'workspace' },
    });
    expect(JSON.stringify(editor.events)).not.toContain('context.yaml');
  });

  it('tells the user to open a folder when no workspace folder is open', async () => {
    const editor = host({ trusted: true, folders: [], files: [] });

    await openArchitectureMap(editor);

    expect(editor.messages).toEqual([NO_WORKSPACE_COPY]);
    expect(editor.calls).toEqual([]);
    expect(editor.diagrams).toEqual([]);
  });

  it('says there is no map when the trusted folder has no blueprint', async () => {
    const editor = host({ trusted: true, files: [] });

    await openArchitectureMap(editor);

    expect(editor.calls).toContain('empty-panel');
    expect(editor.calls.some(call => call.startsWith('progress:'))).toBe(false);
    expect(editor.messages).toEqual([]);
    expect(editor.diagrams).toEqual([]);
  });

  it('does not scan source when the architecture map opens', async () => {
    const editor = host({
      trusted: true,
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
      sourceFiles: ['/repo/src/catalog.ts'],
    });

    await openArchitectureMap(editor);

    expect(editor.calls.some(call => call.startsWith('progress:'))).toBe(false);
    expect(editor.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
    expect(editor.diagrams).toEqual(['Checkout API, Billing']);
  });

  it('does not merge several workspace folders into one map', async () => {
    const editor = host({
      trusted: true,
      folders: [
        { name: 'api', path: '/api' },
        { name: 'web', path: '/web' },
      ],
      picked: '/web',
      files: [{ path: '/web/blueprints/context.yaml', content: checkout }],
    });

    await openArchitectureMap(editor);

    expect(editor.calls).toContain('pick-folder');
    expect(editor.calls).toContain('list:/web');
    expect(editor.calls).not.toContain('list:/api');
  });
});

describe('open blueprint file command', () => {
  it('opens the YAML file for editing', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
    });

    await openBlueprintFile(editor);

    expect(editor.calls).toContain('show-file:/repo/blueprints/checkout.yaml');
  });

  it('opens the map for that blueprint', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
    });

    await openBlueprintFile(editor);

    expect(editor.diagrams).toEqual(['Checkout API, Billing']);
    expect(editor.calls.some(call => call.startsWith('progress:'))).toBe(false);
  });
});
