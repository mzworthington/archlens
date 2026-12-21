import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EMPTY_MAP_COPY } from '../../features/editorPreview/domain';
import { createChild, openArchitectureMap } from '../../features/editorPreview';

import { createEditorHost } from '../vscodeHost';
import { checkout, editor } from '../vscodeHostFake';
import { onBlueprintDiskChange } from './catalog';

describe('editor host', () => {
  it('reads blueprints again after a yaml file changes on disk', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const readsBefore = fake.calls.filter(
      call => call === 'read:/repo/.archlens/blueprints/context.yaml'
    ).length;

    onBlueprintDiskChange(() => undefined);
    await openArchitectureMap(host);

    const readsAfter = fake.calls.filter(
      call => call === 'read:/repo/.archlens/blueprints/context.yaml'
    ).length;
    expect(readsAfter).toBeGreaterThan(readsBefore);
  });

  it('opens the architecture map while workspace search is still running', async () => {
    const fake = editor({
      trusted: true,
      findFilesDelayMs: 1500,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    const started = Date.now();
    await openArchitectureMap(host);

    expect(Date.now() - started).toBeLessThan(400);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('shows a newly created child diagram while workspace search is still running', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      findFilesDelayMs: 1500,
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    const started = Date.now();
    await createChild(host);

    expect(Date.now() - started).toBeLessThan(400);
    expect(fake.lastShow()?.yaml).toContain('name: Billing');
    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('name: Billing');
  });

  it('reads blueprints in the folder that was right-clicked', async () => {
    const folder = '/repo/.archlens/blueprints';
    const fake = editor({
      trusted: true,
      directory: folder,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api, { fsPath: folder, toString: () => folder });

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('opens the YAML file that is already focused', async () => {
    const fake = editor({
      trusted: true,
      activePath: '/repo/.archlens/blueprints/context.yaml',
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('ignores a blueprint path outside the chosen folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
      leaked: [{ path: '/other/secret.yaml', content: checkout.replace('Checkout API', 'Secret') }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).not.toContain('read:/other/secret.yaml');
    expect(fake.html[0]).not.toContain('Secret');
    expect(fake.html[0]).toContain('Checkout API');
  });

  it('does not resend unchanged blueprints when the open map shows another diagram', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    fake.posted.length = 0;

    await openArchitectureMap(host);

    expect(fake.lastShow()).toBeDefined();
    expect(fake.lastShow()).not.toHaveProperty('blueprints');
  });

  it('does not open a stored copy that is missing from the workspace', async () => {
    const storage = mkdtempSync(path.join(tmpdir(), 'archlens-storage-'));
    mkdirSync(path.join(storage, 'blueprints'), { recursive: true });
    writeFileSync(path.join(storage, 'blueprints', 'context.yaml'), checkout);
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: storage, toString: () => storage },
    });

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain(EMPTY_MAP_COPY);
      expect(fake.html.at(-1)).not.toContain('Checkout API');
    } finally {
      rmSync(storage, { recursive: true, force: true });
    }
  });

  it('opens the workspace blueprint when the same path exists in extension storage', async () => {
    const storage = mkdtempSync(path.join(tmpdir(), 'archlens-storage-'));
    mkdirSync(path.join(storage, 'blueprints'), { recursive: true });
    writeFileSync(
      path.join(storage, 'blueprints', 'context.yaml'),
      checkout.replace('name: Checkout', 'name: Stored Checkout')
    );
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: storage, toString: () => storage },
    });

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain('name: Checkout');
      expect(fake.html.at(-1)).not.toContain('Stored Checkout');
    } finally {
      rmSync(storage, { recursive: true, force: true });
    }
  });
});
