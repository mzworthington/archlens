import { describe, expect, it } from 'vitest';
import { EMPTY_MAP_COPY } from '../../features/editorPreview/domain';
import { newDiagram, openArchitectureMap } from '../../features/editorPreview';

import { createEditorHost } from '../vscodeHost';
import { checkout, container, editor } from '../vscodeHostFake';
import { subscribeMapScope } from '../mapScope';

import { bindTraceLensView, bindWorkspaceDisplayView } from '../traceLensView';
import { onBlueprintDiskChange } from './catalog';

describe('editor host', () => {
  it('opens an empty map panel when the trusted folder has no blueprint', async () => {
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('panel:2');
    expect(fake.calls).toContain('scripts:false');
    expect(fake.html.at(-1)).toContain(EMPTY_MAP_COPY);
    expect(fake.html.at(-1)).not.toContain('<article');
    expect(fake.calls.some(call => call.startsWith('show:'))).toBe(false);

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
  });

  it('replaces the empty map with the diagram in the same panel slot', async () => {
    const fake = editor({ trusted: true, files: [] });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    fake.files.push({
      path: '/repo/.archlens/blueprints/checkout/context.yaml',
      content: checkout,
    });
    onBlueprintDiskChange(() => undefined);
    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call === 'dispose-panel')).toHaveLength(1);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('opens the diagram beside the blueprint in a trusted folder', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toContain('read:/repo/.archlens/blueprints/context.yaml');
    expect(fake.calls.some(call => call.startsWith('text:'))).toBe(false);
    expect(fake.calls).toContain('panel:2');
    expect(fake.html[0]).toContain('Checkout API');
    expect(fake.html[0]).toContain('canvas-preview.js');

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
    expect(fake.calls).toContain('reveal:stay');
    expect(fake.calls.some(call => call.startsWith('reveal:1'))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('text:'))).toBe(false);
    expect(fake.html).toHaveLength(1);
  });

  it('opens a new map after the architecture panel is disposed', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.disposeOpenPanel();

    await openArchitectureMap(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2', 'panel:2']);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('closes the architecture map without reading a disposed webview', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    expect(() => fake.disposeOpenPanel()).not.toThrow();
  });

  it('opens the map after the sidebar webviews are disposed', async () => {
    const sidebar = { disposed: false };
    const view = {
      html: '',
      postMessage() {
        if (sidebar.disposed) throw new Error('Webview is disposed');
      },
    };
    bindTraceLensView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'trace',
    });
    bindWorkspaceDisplayView({
      webview: view,
      extensionFsPath: '/ext',
      theme: 'light',
      nonce: 'display',
    });
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    sidebar.disposed = true;

    try {
      await openArchitectureMap(host);
      expect(fake.html.at(-1)).toContain('Checkout API');
    } finally {
      const idle = { html: '', postMessage() {} };
      bindTraceLensView({
        webview: idle,
        extensionFsPath: '/ext',
        theme: 'light',
        nonce: 'idle-trace',
      });
      bindWorkspaceDisplayView({
        webview: idle,
        extensionFsPath: '/ext',
        theme: 'light',
        nonce: 'idle-display',
      });
    }
  });

  it('tells the open map to use a progress cursor while host work is in progress', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    let busyDuringTask = false;
    const result = await host.withProgress?.('Generating architecture blueprints…', async () => {
      busyDuringTask = fake.posted.some(
        message =>
          typeof message === 'object' &&
          message !== null &&
          (message as { type?: string; busy?: boolean }).type === 'busy' &&
          (message as { busy?: boolean }).busy === true
      );
      return 'done';
    });

    expect(busyDuringTask).toBe(true);
    expect(fake.posted.at(-1)).toEqual({ type: 'busy', busy: false });
    expect(result).toBe('done');
  });

  it('keeps the booting map page and sends the latest diagram once it is ready', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await openArchitectureMap(host);

    expect(fake.html).toHaveLength(1);
    expect(fake.posted.some(message => (message as { type?: string }).type === 'show')).toBe(false);

    fake.send({ type: 'ready' });

    const shown = fake.posted.find(message => (message as { type?: string }).type === 'show');
    expect(shown).toMatchObject({ type: 'show', yaml: expect.stringContaining('Checkout API') });
  });

  it('marks the open map busy before it reads the next diagram', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    fake.send({ type: 'ready' });
    fake.posted.length = 0;
    fake.calls.length = 0;

    await openArchitectureMap(host);

    const types = fake.posted.map(message => (message as { type?: string }).type);
    expect(fake.posted[0]).toEqual({ type: 'busy', busy: true });
    expect(types).toContain('show');
  });

  it('refreshes the diagram when the save path uses backslashes', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save(
      '\\repo\\.archlens\\blueprints\\context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.lastShow()?.yaml).toContain('Payments');
  });

  it('keeps the diagram when a save is no longer a blueprint', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const before = fake.html.length;

    fake.save('/repo/.archlens/blueprints/context.yaml', 'title: notes\n');

    expect(fake.html).toHaveLength(before);
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('refreshes the diagram when the blueprint is saved', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save(
      '/repo/.archlens/blueprints/context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.lastShow()?.yaml).toContain('Payments');
    expect(fake.lastShow()?.yaml).not.toContain('name: Billing');
  });

  it('keeps the canvas page and posts the next diagram once the map is ready', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    const pages = fake.html.length;

    fake.save(
      '/repo/.archlens/blueprints/context.yaml',
      checkout.replace('name: Billing', 'name: Payments')
    );

    expect(fake.html).toHaveLength(pages);
    expect(fake.posted.at(-1)).toMatchObject({ type: 'show', hotspots: false });
    expect(JSON.stringify(fake.posted.at(-1))).toContain('name: Payments');
  });

  it('publishes the open canvas and the selected node for the systems tree', async () => {
    const scopes: { path?: string; entityRef?: string }[] = [];
    const stop = subscribeMapScope(scope => {
      scopes.push(scope);
    });
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/context.yaml' });

    await fake.send({ type: 'selection', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({
      path: '/repo/.archlens/blueprints/context.yaml',
      entityRef: 'checkout/api',
    });

    await fake.send({ type: 'selection' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/context.yaml' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });
    expect(scopes.at(-1)).toEqual({ path: '/repo/.archlens/blueprints/api.yaml' });
    stop();
  });

  it('opens a new diagram from the workspace file', async () => {
    const fake = editor({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);

    await newDiagram(host);

    expect(fake.html.at(-1)).toContain('/repo/.archlens/blueprints/orders/context.yaml');
    expect(fake.html.at(-1)).toContain('data-authoring="on"');
  });

  it('opens an existing architecture map for editing', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.html.at(-1)).toContain('Checkout API');
    expect(fake.html.at(-1)).toContain('data-authoring="on"');
  });

  it('titles the map with the in-scope system name and system logo', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.panelTitle()).toBe('Checkout');
    expect(fake.panelIcon()).toBe('layers');
  });

  it('retitles the map with the container name and container logo after drill', async () => {
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/.archlens/blueprints/api.yaml', content: container },
      ],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await fake.send({ type: 'drill', entityRef: 'checkout/api' });

    expect(fake.panelTitle()).toBe('Checkout API');
    expect(fake.panelIcon()).toBe('server');
  });

  it('retitles the map when a diagram edit changes the in-scope name', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    fake.api.extensionUri = { fsPath: '/ext', toString: () => '/ext' };
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await fake.send({
      type: 'sync',
      yaml: checkout.replace('name: Checkout', 'name: Payments'),
    });

    expect(fake.panelTitle()).toBe('Payments');
    expect(fake.panelIcon()).toBe('layers');
  });

  it('does not repaint the map when a canvas sync saves the open blueprint', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });
    fake.posted.length = 0;

    await fake.send({
      type: 'sync',
      yaml: checkout.replace('name: Checkout', 'name: Payments'),
      path: '/repo/.archlens/blueprints/context.yaml',
    });

    expect(fake.posted.filter(message => (message as { type?: string }).type === 'show')).toEqual(
      []
    );
  });
});
