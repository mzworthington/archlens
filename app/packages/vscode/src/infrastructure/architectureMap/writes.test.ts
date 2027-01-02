import { describe, expect, it } from 'vitest';
import { NO_LOWER_COPY } from '../../features/editorPreview/domain';
import { newDiagram, openArchitectureMap } from '../../features/editorPreview';

import { blueprintYaml } from '../../features/editorPreview/testHost';
import { checkout, container, fakeHost } from '../vscodeHostFake';

describe('editor host', () => {
  it('writes a diagram edit into the open blueprint without reloading the map', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    const panels = fake.html.length;
    const next = checkout.replace('name: Billing', 'name: Payments');

    await fake.send({ type: 'sync', yaml: next });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')?.content
    ).toBe(next);
    expect(fake.html).toHaveLength(panels);
    expect(fake.calls).toContain('edit:/repo/.archlens/blueprints/context.yaml');
    expect(fake.calls).toContain('save:/repo/.archlens/blueprints/context.yaml');
  });

  it('writes a Create zoom child sync to the child file and leaves the parent blueprint', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/checkout/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    const childYaml = blueprintYaml({
      level: 'container',
      entityRef: 'checkout/api',
      name: 'Checkout API Containers',
    });

    await fake.send({
      type: 'sync',
      yaml: childYaml,
      path: '/repo/.archlens/blueprints/checkout/api-containers.yaml',
    });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/checkout/context.yaml')
        ?.content
    ).toBe(checkout);
    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/checkout/api-containers.yaml'
      )?.content
    ).toBe(childYaml);
  });

  it('does not overwrite the open parent when a child sync has no file path', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/checkout/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    const childYaml = blueprintYaml({
      level: 'container',
      entityRef: 'checkout/api',
      name: 'Checkout API Containers',
    });

    await fake.send({ type: 'sync', yaml: childYaml });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/checkout/context.yaml')
        ?.content
    ).toBe(checkout);
  });

  it('redraws the synced diagram when the map page loads again', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const next = checkout.replace('name: Billing', 'name: Payments');
    await fake.send({ type: 'sync', yaml: next });
    fake.posted.length = 0;

    await fake.send({ type: 'ready' });

    expect(fake.lastShow()?.yaml).toContain('Payments');
    expect(fake.lastShow()?.yaml).not.toContain('name: Billing');
  });

  it('drills into a child diagram and returns with Alt+Left', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });

    expect(fake.html).toHaveLength(1);
    expect(fake.lastShow()?.yaml).toContain('name: Checkout API');
    expect(fake.lastShow()?.yaml).toContain('Handler');
    expect(fake.lastShow()?.yaml).not.toContain('Billing');

    await fake.send({ type: 'back' });

    expect(fake.lastShow()?.yaml).toContain('Checkout API');
    expect(fake.lastShow()?.yaml).toContain('Billing');
  });

  it('stays on the diagram when Enter has no child', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);

    await fake.send({ type: 'drill', entityRef: 'checkout/billing' });

    expect(fake.calls).toContain(`message:${NO_LOWER_COPY}`);
    expect(fake.html.at(-1)).toContain('Billing');
    expect(fake.html.at(-1)).not.toContain('Handler');
  });

  it('opens a workspace source file on openSource and reports opened=false when missing or outside workspace', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/infra/envResolve.ts', content: 'export const x = 1;' },
      ],
    });
    await openArchitectureMap(host);

    await fake.send({ type: 'openSource', requestId: 'req-1', filepath: 'infra/envResolve.ts' });
    expect(fake.calls).toContain('show:/repo/infra/envResolve.ts');
    expect(fake.calls).toContain('text:3');
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-1',
      opened: true,
    });

    await fake.send({ type: 'openSource', requestId: 'req-2', filepath: 'infra/missing.ts' });
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-2',
      opened: false,
    });

    await fake.send({ type: 'openSource', requestId: 'req-3', filepath: '../outside.ts' });
    expect(fake.posted.at(-1)).toEqual({
      type: 'openSourceResult',
      requestId: 'req-3',
      opened: false,
    });
  });

  it('writes a Create zoom child into the workspace blueprints folder', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    await newDiagram(host);

    await fake.send({
      type: 'writeBlueprint',
      path: '/repo/.archlens/blueprints/orders-containers.yaml',
      yaml: 'level: component\nmetadata:\n  name: Orders Containers\nnodes: []\ndependencies: []\n',
    });

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/orders-containers.yaml')
        ?.content
    ).toContain('name: Orders Containers');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });

  it('opens the blueprint YAML in the editor when Edit schema is requested', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);

    await fake.send({ type: 'editSchema' });

    expect(fake.calls).toContain('show:/repo/.archlens/blueprints/context.yaml');
  });

  it('writes nothing when a save is requested in an untrusted workspace', async () => {
    const { fake, host } = await fakeHost({
      trusted: false,
      diagramName: 'Orders',
      writeBlueprint: true,
    });

    await newDiagram(host);
    await fake.send({
      type: 'saveBlueprint',
      files: [
        {
          path: '/repo/.archlens/blueprints/orders.yaml',
          yaml: 'level: container\nmetadata:\n  name: Orders\nnodes: []\ndependencies: []\n',
        },
      ],
    });

    expect(fake.files).toEqual([]);
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
  });

  it('does not mutate shown state when applyTextDocument fails during sync', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const failingApi = {
      ...fake.api,
      workspace: {
        ...fake.api.workspace,
        applyTextDocument: async () => {
          throw new Error('apply failed');
        },
      },
    };
    const { writeSyncedBlueprint } = await import('./writes');
    const shown = {
      session: 1,
      path: '/repo/.archlens/blueprints/context.yaml',
      synced: checkout,
    };
    const next = checkout.replace('name: Billing', 'name: FailedUpdate');

    await expect(writeSyncedBlueprint(failingApi, shown, next)).rejects.toThrow('apply failed');
    expect(shown.synced).toBe(checkout);
  });

  it('does not update shown state when saveTextDocument fails', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const failingApi = {
      ...fake.api,
      workspace: {
        ...fake.api.workspace,
        saveTextDocument: async () => {
          throw new Error('save failed');
        },
      },
    };
    const { writeSyncedBlueprint } = await import('./writes');
    const shown = {
      session: 1,
      path: '/repo/.archlens/blueprints/context.yaml',
      synced: checkout,
    };
    const next = checkout.replace('name: Billing', 'name: FailedSave');

    await expect(writeSyncedBlueprint(failingApi, shown, next)).rejects.toThrow('save failed');
    expect(shown.synced).toBe(checkout);
  });

  it('guards entityRef/level mismatch on new unsaved files without path', async () => {
    const { fake } = await fakeHost({
      trusted: true,
      files: [],
    });
    const { writeSyncedBlueprint } = await import('./writes');
    const shown = {
      session: 1,
      path: '/repo/.archlens/blueprints/missing.yaml',
      synced: checkout,
    };

    await writeSyncedBlueprint(fake.api, shown, container);

    expect(fake.files).toEqual([]);
    expect(shown.synced).toBe(checkout);
  });

  it('does not write a blueprint path with parent segments', async () => {
    const { fake, host } = await fakeHost({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    await openArchitectureMap(host);
    const { writeWorkspaceBlueprint } = await import('./writes');
    const escaped = '/repo/.archlens/blueprints/../../.bashrc';

    const wrote = await writeWorkspaceBlueprint(fake.api, escaped, checkout);

    expect(wrote).toBe(false);
    expect(fake.files.find(file => file.path.endsWith('.bashrc'))).toBeUndefined();
  });
});
