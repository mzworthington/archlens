import { describe, expect, it } from 'vitest';
import {
  EMPTY_MAP_COPY,
  NO_CHANGES_COPY,
  NO_GIT_HOTSPOTS_COPY,
  REVIEW_NOTE,
  TRUST_COPY,
  UNSAVED_BLUEPRINT_COPY,
} from '../features/editorPreview/domain';
import {
  copyDiagram,
  compareWithScan,
  generateFromWorkspace,
  openArchitectureMap,
  openBlueprintFile,
  followActiveFile,
  newDiagram,
  createChild,
  revealNodeInMap,
  showHotspots,
  deleteBlueprint,
} from '../features/editorPreview';
import { createEditorHost } from './vscodeHost';
import { checkout, editor } from './vscodeHostFake';

describe('editor host', () => {
  it('does not read the folder when Open architecture map runs untrusted', async () => {
    const fake = editor({
      trusted: false,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);

    await openArchitectureMap(host);

    expect(fake.calls).toEqual([`message:${TRUST_COPY}`]);
    expect(fake.html).toEqual([]);
  });

  it('opens the selected YAML for editing', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/context.yaml',
      toString: () => '/repo/.archlens/blueprints/context.yaml',
    });

    await openBlueprintFile(host);

    expect(fake.calls).toContain('show:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html.at(-1)).toContain('Checkout API');
  });

  it('focuses a node on the open diagram without reading the blueprints again', async () => {
    const component = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
    properties:
      filepath: src/handler.ts
dependencies: []
`;
    const fake = editor({
      trusted: true,
      activePath: '/repo/.archlens/blueprints/api.yaml',
      files: [
        { path: '/repo/.archlens/blueprints/api.yaml', content: component },
        { path: '/repo/src/handler.ts', content: 'export {}' },
      ],
    });
    const opener = await createEditorHost(fake.api);
    await openArchitectureMap(opener);
    fake.send({ type: 'ready' });
    const readsBefore = fake.calls.filter(
      call => call === 'findFiles' || call.startsWith('read:')
    ).length;

    const follower = await createEditorHost(fake.api, {
      fsPath: '/repo/src/handler.ts',
      toString: () => '/repo/src/handler.ts',
    });
    await followActiveFile(follower);

    const readsAfter = fake.calls.filter(
      call => call === 'findFiles' || call.startsWith('read:')
    ).length;
    expect(readsAfter).toBe(readsBefore);
    expect(fake.posted.at(-1)).toEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });
  });

  it('copies the open diagram as Mermaid without writing the YAML', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);

    await copyDiagram(host);

    expect(fake.copied).toHaveLength(1);
    expect(fake.copied[0]).toContain('graph TD');
    expect(fake.copied[0]).toContain('Checkout API');
    expect(fake.copied[0]).toContain('Billing');
    expect(fake.calls.some(call => call.startsWith('write'))).toBe(false);
  });

  it('marks a recorded hotspot when the folder has git history', async () => {
    const withHotspot = checkout.replace(
      '    name: Checkout API',
      `    name: Checkout API
    forensics:
      classifications:
        - hotspot
      churn: 12
      churnByWeek:
        - 2
        - 6`
    );
    const fake = editor({
      trusted: true,
      git: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: withHotspot }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await showHotspots(host);

    expect(fake.lastShow()).toMatchObject({ hotspots: true });
    expect(fake.lastShow()?.yaml).toContain('hotspot');
    expect(fake.html[0]).not.toContain('data-hotspots="on"');
  });

  it('marks hotspots again after a broken blueprint save is fixed', async () => {
    const withHotspot = checkout.replace(
      '    name: Checkout API',
      `    name: Checkout API
    forensics:
      classifications:
        - hotspot
      churn: 12
      churnByWeek:
        - 2
        - 6`
    );
    const fake = editor({
      trusted: true,
      git: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: withHotspot }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    fake.save('/repo/.archlens/blueprints/context.yaml', 'notes: not a blueprint');
    expect(fake.html.at(-1)).toContain('Checkout API');
    expect(fake.html.at(-1)).not.toContain(EMPTY_MAP_COPY);

    fake.save('/repo/.archlens/blueprints/context.yaml', withHotspot);
    expect(fake.lastShow()?.yaml).toContain('Checkout API');

    await showHotspots(host);

    expect(fake.lastShow()).toMatchObject({ hotspots: true });
    expect(fake.lastShow()?.yaml).toContain('hotspot');
  });

  it('leaves the diagram unchanged when the folder has no git history', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    const before = fake.html.at(-1);

    await showHotspots(host);

    expect(fake.calls).toContain(`message:${NO_GIT_HOTSPOTS_COPY}`);
    expect(fake.html.at(-1)).toBe(before);
    expect(fake.html.at(-1)).not.toContain('Hotspot');
  });

  it('generates without a review dialog when the old generate setting would say off', async () => {
    const fake = editor({
      trusted: true,
      enabled: false,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
    expect(fake.opened).toEqual([]);
  });

  it('asks for the git lookback with the settings default when generate runs', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      lookbackDays: '90',
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toContain('input:90');
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
  });

  it('does not ask for a git lookback when forensics is off', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      forensicsEnabled: false,
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('input:'))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
  });

  it('uses the lookback days the user typed', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      lookbackDays: '14',
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await expect(host.askForensicsLookback?.(90)).resolves.toBe(14);
  });

  it('prefills the git lookback from archlens.forensics.sinceDays', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sinceDays: 45,
      lookbackDays: '45',
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toContain('input:45');
  });

  it('writes source files when generation is on without a review dialog', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    expect(fake.calls.some(call => call.includes(REVIEW_NOTE))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
  });

  it('writes the blueprint when the review is accepted and shows the new systems', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toContain('blueprint:/repo/.archlens/blueprints/context.yaml');
    expect(fake.html.at(-1)).toContain('name: core');
    expect(fake.html.at(-1)).not.toContain('Billing');
  });

  it('sends the regenerated blueprints to a map that was already open', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);
    await openArchitectureMap(host);
    await fake.send({ type: 'ready' });

    await generateFromWorkspace(host);

    const sent = (fake.lastShow() as { blueprints?: { content: string }[] } | undefined)
      ?.blueprints;
    expect(sent?.some(file => file.content.includes('name: core'))).toBe(true);
  });

  it('restores the previous blueprint when the write fails', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      writeBlueprint: true,
      failWrite: true,
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('message:Could not write'))).toBe(true);
    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')?.content
    ).toBe(checkout);
    expect(fake.html).toEqual([]);
  });

  it('compares with a fresh scan when a generate setting would say off', async () => {
    const fake = editor({ trusted: true, enabled: false, choice: 'escape', scope: 'workspace' });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain('findFiles');
    expect(fake.calls).not.toContain('message:Generate diagram from workspace');
  });

  it('does not scan a compare while the open blueprint is unsaved', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      dirtyBlueprint: true,
      files: [{ path: '/repo/src/catalog.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${UNSAVED_BLUEPRINT_COPY}`);
    expect(fake.calls).not.toContain('findFiles');
  });

  it('does not scan a compare while a blueprints file is half edited', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      dirtyBlueprint: true,
      dirtyText: 'name: Checkout\n',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: checkout },
        { path: '/repo/src/catalog.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${UNSAVED_BLUEPRINT_COPY}`);
    expect(fake.calls).not.toContain('findFiles');
    expect(fake.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
  });

  it('says there are no changes when the compare matches the blueprint', async () => {
    const matching = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Checkout
  entityRef: checkout
nodes:
  - entityRef: repo/checkout
    type: software-system
    name: checkout
dependencies: []
`;
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [
        { path: '/repo/.archlens/blueprints/context.yaml', content: matching },
        { path: '/repo/checkout/api.ts', content: 'export {}' },
      ],
    });
    const host = await createEditorHost(fake.api);

    await compareWithScan(host);

    expect(fake.calls).toContain(`message:${NO_CHANGES_COPY}`);
    expect(fake.calls.some(call => call.startsWith('message:Review'))).toBe(false);
  });

  it('includes Terraform JSON in a default workspace scan', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      files: [{ path: '/repo/infra/stack.tf.json', content: '{}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.patterns).toContainEqual({ base: '/repo', pattern: '**/*.tf.json' });
    expect(fake.calls).toContain('read:/repo/infra/stack.tf.json');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });

  it('does not scan when the scope picker is dismissed', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      files: [{ path: '/repo/src/api.ts', content: 'export {}' }],
    });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls.some(call => call.startsWith('message:Scanning'))).toBe(false);
    expect(fake.calls.some(call => call.startsWith('message:Review'))).toBe(false);
  });

  it('does not open the interest discussion when generating', async () => {
    const fake = editor({ trusted: true, choice: 'Tell us you want this', scope: 'workspace' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.opened).toEqual([]);
    expect(fake.calls).toContain('findFiles');
  });

  it('does not open the interest discussion when the scope picker is dismissed', async () => {
    const fake = editor({ trusted: true, choice: 'escape' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.opened).toEqual([]);
    expect(fake.calls).not.toContain('findFiles');
  });

  it('does not read the folder when Generate runs untrusted', async () => {
    const fake = editor({ trusted: false, choice: 'Tell us you want this' });
    const host = await createEditorHost(fake.api);

    await generateFromWorkspace(host);

    expect(fake.calls).toEqual([`message:${TRUST_COPY}`]);
    expect(fake.opened).toEqual([]);
  });

  it('writes generated blueprints into the workspace blueprints folder', async () => {
    const fake = editor({
      trusted: true,
      enabled: true,
      files: [{ path: '/repo/src/orders/handler.ts', content: 'export const ok = true;' }],
      scope: 'workspace',
      writeBlueprint: true,
    });
    let refreshedCount = 0;
    const apiWithStorage = {
      ...fake.api,
      storageUri: { fsPath: '/ext-storage' },
    };
    const host = await createEditorHost(apiWithStorage, undefined, {
      onBlueprintsChanged: () => {
        refreshedCount += 1;
      },
    });

    await generateFromWorkspace(host);

    expect(fake.calls).not.toContain('message:Generate diagram');
    expect(fake.calls).not.toContain('message:Review blueprint changes');
    const writtenCalls = fake.calls.filter(call => call.startsWith('blueprint:'));
    expect(
      writtenCalls.some(call => call.startsWith('blueprint:/repo/.archlens/blueprints/'))
    ).toBe(true);
    expect(writtenCalls.some(call => call.startsWith('blueprint:/ext-storage/'))).toBe(false);
    expect(refreshedCount).toBe(1);
  });

  it('reveals a matching node in an open or newly opened architecture map panel', async () => {
    const componentBlueprint = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
    properties:
      filepath: src/handler.ts
dependencies: []
`;
    const fake = editor({
      trusted: true,
      files: [
        { path: '/repo/.archlens/blueprints/api.yaml', content: componentBlueprint },
        { path: '/repo/src/handler.ts', content: 'export const ok = true;' },
      ],
    });
    const host = await createEditorHost(fake.api, { fsPath: '/repo/src/handler.ts' });

    await revealNodeInMap(host);

    await fake.send({ type: 'ready' });
    expect(fake.posted).toContainEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });

    const pages = fake.html.length;
    await revealNodeInMap(host);
    expect(fake.html).toHaveLength(pages);
    expect(fake.posted.at(-1)).toEqual({
      type: 'focusNode',
      entityRef: 'checkout/api/handler',
    });
  });

  it('deletes the selected blueprint file from the workspace when confirmed', async () => {
    const fake = editor({
      trusted: true,
      files: [{ path: '/repo/.archlens/blueprints/context.yaml', content: checkout }],
      deleteBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/context.yaml',
    });

    await deleteBlueprint(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/context.yaml')
    ).toBeUndefined();
    expect(fake.calls).toContain('delete:/repo/.archlens/blueprints/context.yaml');
  });

  it('writes a container child under the selected system diagram', async () => {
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
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await createChild(host);

    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('name: Billing');
    expect(fake.html.at(-1)).toContain('/repo/.archlens/blueprints/orders/billing/containers.yaml');
  });

  it('reuses the open architecture map when a child diagram is created', async () => {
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
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await openArchitectureMap(host);
    await createChild(host);

    expect(fake.calls.filter(call => call.startsWith('panel:'))).toEqual(['panel:2']);
  });

  it('defaults the New diagram parent picker to the selected diagram', async () => {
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
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const picks: { placeHolder?: string; paths: string[] }[] = [];
    const host = await createEditorHost(
      {
        ...fake.api,
        window: {
          ...fake.api.window,
          showQuickPick: async (items, options) => {
            picks.push({
              placeHolder: options.placeHolder,
              paths: items.map(item => item.path),
            });
            return fake.api.window.showQuickPick(items, options);
          },
        },
      },
      { fsPath: '/repo/.archlens/blueprints/orders/context.yaml' }
    );

    await newDiagram(host);

    const parentPick = picks.find(pick => pick.placeHolder?.includes('parent diagram'));
    expect(parentPick?.paths[0]).toBe('/repo/.archlens/blueprints/orders/context.yaml');
  });

  it('defaults the New diagram pickers to the selected nested component', async () => {
    const context = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: scsdfcsdcdsc
  entityRef: scsdfcsdcdsc
nodes:
  - entityRef: scsdfcsdcdsc/sdcvdscds
    type: software-system
    name: sdcvdscds
dependencies: []
`;
    const containers = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: sdcvdscds
  entityRef: scsdfcsdcdsc/sdcvdscds
nodes: []
dependencies: []
`;
    const component = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: sdcsdc
  entityRef: scsdfcsdcdsc/sdcvdscds
nodes: []
dependencies: []
`;
    const componentPath =
      '/repo/.archlens/blueprints/scsdfcsdcdsc/sdcvdscds/sdcsdc-components.yaml';
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      files: [
        { path: '/repo/.archlens/blueprints/scsdfcsdcdsc/context.yaml', content: context },
        {
          path: '/repo/.archlens/blueprints/scsdfcsdcdsc/sdcvdscds/containers.yaml',
          content: containers,
        },
        { path: componentPath, content: component },
      ],
      writeBlueprint: true,
    });
    const picks: { placeHolder?: string; paths: string[] }[] = [];
    const host = await createEditorHost(
      {
        ...fake.api,
        window: {
          ...fake.api.window,
          showQuickPick: async (items, options) => {
            picks.push({
              placeHolder: options.placeHolder,
              paths: items.map(item => item.path),
            });
            return fake.api.window.showQuickPick(items, options);
          },
        },
      },
      { fsPath: componentPath }
    );

    await newDiagram(host);

    const levelPick = picks.find(pick => pick.placeHolder?.includes('C4 level'));
    const parentPick = picks.find(pick => pick.placeHolder?.includes('parent diagram'));
    expect(levelPick?.paths[0]).toBe('component');
    expect(parentPick?.paths[0]).toBe(componentPath);
  });

  it('defaults the New diagram parent picker to the owning context when the selected nested diagram cannot parent that C4 level', async () => {
    const context = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: scsdfcsdcdsc
  entityRef: scsdfcsdcdsc
nodes:
  - entityRef: scsdfcsdcdsc/sdcvdscds
    type: software-system
    name: sdcvdscds
dependencies: []
`;
    const containers = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: sdcvdscds
  entityRef: scsdfcsdcdsc/sdcvdscds
nodes: []
dependencies: []
`;
    const component = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: sdcsdc
  entityRef: scsdfcsdcdsc/sdcvdscds
nodes: []
dependencies: []
`;
    const contextPath = '/repo/.archlens/blueprints/scsdfcsdcdsc/context.yaml';
    const componentPath =
      '/repo/.archlens/blueprints/scsdfcsdcdsc/sdcvdscds/sdcsdc-components.yaml';
    const fake = editor({
      trusted: true,
      diagramName: 'Billing',
      files: [
        { path: contextPath, content: context },
        {
          path: '/repo/.archlens/blueprints/scsdfcsdcdsc/sdcvdscds/containers.yaml',
          content: containers,
        },
        { path: componentPath, content: component },
        {
          path: '/repo/.archlens/blueprints/sdfsdf/context.yaml',
          content: `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: sdfsdf
  entityRef: sdfsdf
nodes: []
dependencies: []
`,
        },
      ],
      writeBlueprint: true,
    });
    const picks: { placeHolder?: string; paths: string[] }[] = [];
    const host = await createEditorHost(
      {
        ...fake.api,
        window: {
          ...fake.api.window,
          showQuickPick: async (items, options) => {
            picks.push({
              placeHolder: options.placeHolder,
              paths: items.map(item => item.path),
            });
            if (options.placeHolder?.includes('C4 level')) {
              return items.find(item => item.path === 'container');
            }
            return fake.api.window.showQuickPick(items, options);
          },
        },
      },
      { fsPath: componentPath }
    );

    await newDiagram(host);

    const parentPick = picks.find(pick => pick.placeHolder?.includes('parent diagram'));
    expect(parentPick?.paths[0]).toBe(contextPath);
  });

  it('creates a child from the plus button when a list diagram is selected', async () => {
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
      files: [{ path: '/repo/.archlens/blueprints/orders/context.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api, {
      fsPath: '/repo/.archlens/blueprints/orders/context.yaml',
    });

    await newDiagram(host);

    expect(
      fake.files.find(
        file => file.path === '/repo/.archlens/blueprints/orders/billing/containers.yaml'
      )?.content
    ).toContain('level: container');
  });

  it('starts a new system from the plus button when the list has no selection', async () => {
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
      activePath: '/repo/.archlens/blueprints/orders.yaml',
      files: [{ path: '/repo/.archlens/blueprints/orders.yaml', content: parent }],
      writeBlueprint: true,
    });
    const host = await createEditorHost(fake.api);

    await newDiagram(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/billing/context.yaml')
        ?.content
    ).toContain('level: context');
  });

  it('writes a new diagram into the workspace blueprints folder', async () => {
    const fake = editor({
      trusted: true,
      diagramName: 'Orders',
      writeBlueprint: true,
    });
    const host = await createEditorHost({
      ...fake.api,
      storageUri: { fsPath: '/ext-storage', toString: () => '/ext-storage' },
    });

    await newDiagram(host);

    expect(
      fake.files.find(file => file.path === '/repo/.archlens/blueprints/orders/context.yaml')
        ?.content
    ).toContain('name: Orders');
    expect(fake.calls).toContain('blueprint:/repo/.archlens/blueprints/orders/context.yaml');
    expect(fake.calls.some(call => call.startsWith('blueprint:/ext-storage/'))).toBe(false);
    expect(fake.calls).not.toContain('message:Review blueprint changes');
  });
});
