import { describe, expect, it } from 'vitest';
import {
  NO_ACTIVE_FILE_COPY,
  NO_GIT_HOTSPOTS_COPY,
  NO_NODE_FOR_FILE_COPY,
  NOTHING_TO_COPY,
  OUTSIDE_WORKSPACE_COPY,
  TRUST_COPY,
} from './domain';
import {
  copyDiagram,
  deleteBlueprint,
  followActiveFile,
  revealNodeInMap,
  showHotspots,
} from './mapCommands';
import { blueprintYaml, checkout, host } from './testHost';

const componentBlueprint = blueprintYaml({
  level: 'component',
  entityRef: 'checkout/api',
  name: 'API',
  nodes: `  - entityRef: checkout/api/handler
    type: component
    name: Handler
    properties:
      filepath: src/handler.ts`,
});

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

describe('delete blueprint command', () => {
  it('deletes the selected blueprint file when confirmed', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
      deleteConfirmed: true,
    });

    await deleteBlueprint(editor);

    expect(editor.written).toEqual([{ path: '/repo/blueprints/checkout.yaml' }]);
  });
});

describe('show hotspots command', () => {
  it('does not look for git history while the workspace is untrusted', async () => {
    const editor = host({ trusted: false, map: true, workspaceRoot: '/repo', git: true });

    await showHotspots(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.calls).not.toContain('git:/repo');
    expect(editor.calls).not.toContain('hotspots:true');
  });

  it('leaves the diagram alone when the folder has no git history', async () => {
    const editor = host({ trusted: true, map: true, workspaceRoot: '/repo', git: false });

    await showHotspots(editor);

    expect(editor.messages).toEqual([NO_GIT_HOTSPOTS_COPY]);
    expect(editor.calls).toContain('git:/repo');
    expect(editor.calls).not.toContain('hotspots:true');
  });

  it('turns hotspot marks on when the folder has git history', async () => {
    const editor = host({ trusted: true, map: true, workspaceRoot: '/repo', git: true });

    await showHotspots(editor);

    expect(editor.messages).toEqual([]);
    expect(editor.calls).toContain('hotspots:true');
  });

  it('turns hotspot marks off without reading git again', async () => {
    const editor = host({
      trusted: true,
      map: true,
      workspaceRoot: '/repo',
      git: true,
      hotspotsOn: true,
    });

    await showHotspots(editor);

    expect(editor.calls).toContain('hotspots:false');
    expect(editor.calls).not.toContain('git:/repo');
  });
});

describe('reveal node in ArchLens', () => {
  it('opens the diagram containing the matching node and passes focusEntityRef', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/src/handler.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });

    await revealNodeInMap(editor);

    expect(editor.shownDiagrams).toEqual([
      { sourcePath: '/repo/blueprints/api.yaml', focusEntityRef: 'checkout/api/handler' },
    ]);
    expect(editor.messages).toEqual([]);
  });

  it('reports when there is no active file or it is outside the workspace', async () => {
    const noFile = host({ trusted: true });
    await revealNodeInMap(noFile);
    expect(noFile.messages).toEqual([NO_ACTIVE_FILE_COPY]);

    const outside = host({ trusted: true, selectedPath: '/elsewhere/file.ts' });
    await revealNodeInMap(outside);
    expect(outside.messages).toEqual([OUTSIDE_WORKSPACE_COPY]);
  });

  it('reports when no node in workspace blueprints matches the file', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/src/unknown.ts',
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });

    await revealNodeInMap(editor);

    expect(editor.messages).toEqual([NO_NODE_FOR_FILE_COPY]);
  });
});

describe('follow the active editor', () => {
  it('focuses the matching node on the open map and stays quiet otherwise', async () => {
    const editor = host({
      trusted: true,
      map: true,
      selectedPath: '/repo/src/handler.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });

    await followActiveFile(editor);

    expect(editor.shownDiagrams).toEqual([
      {
        sourcePath: '/repo/blueprints/api.yaml',
        focusEntityRef: 'checkout/api/handler',
        preserveFocus: true,
      },
    ]);
    expect(editor.messages).toEqual([]);

    const closed = host({
      trusted: true,
      selectedPath: '/repo/src/handler.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });
    await followActiveFile(closed);
    expect(closed.diagrams).toEqual([]);

    const unmatched = host({
      trusted: true,
      map: true,
      selectedPath: '/repo/src/unknown.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });
    await followActiveFile(unmatched);
    expect(unmatched.diagrams).toEqual([]);
    expect(unmatched.messages).toEqual([]);
  });
});
