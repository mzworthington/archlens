import { describe, expect, it } from 'vitest';
import { NO_ACTIVE_FILE_COPY, NO_NODE_FOR_FILE_COPY, OUTSIDE_WORKSPACE_COPY } from '../domain';
import { checkout, host } from '../testHost';
import { followActiveFile, revealNodeInMap } from './handler';

describe('reveal node in ArchLens', () => {
  it('opens the diagram containing the matching node and passes focusEntityRef', async () => {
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
    const focused: { sourcePath: string; focusEntityRef?: string }[] = [];
    const editor = host({
      trusted: true,
      selectedPath: '/repo/src/handler.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });
    const baseShowDiagram = editor.showDiagram;
    editor.showDiagram = async (diagram, options) => {
      focused.push({ sourcePath: diagram.sourcePath, focusEntityRef: options?.focusEntityRef });
      await baseShowDiagram(diagram, options);
    };

    await revealNodeInMap(editor);

    expect(focused).toEqual([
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
    const focused: { sourcePath: string; focusEntityRef?: string; preserveFocus?: boolean }[] = [];
    const editor = host({
      trusted: true,
      map: true,
      selectedPath: '/repo/src/handler.ts',
      files: [{ path: '/repo/blueprints/api.yaml', content: componentBlueprint }],
    });
    const baseShowDiagram = editor.showDiagram;
    editor.showDiagram = async (diagram, options) => {
      focused.push({
        sourcePath: diagram.sourcePath,
        focusEntityRef: options?.focusEntityRef,
        preserveFocus: options?.preserveFocus,
      });
      await baseShowDiagram(diagram, options);
    };

    await followActiveFile(editor);

    expect(focused).toEqual([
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
