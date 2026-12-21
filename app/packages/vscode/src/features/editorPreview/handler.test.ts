import { describe, expect, it } from 'vitest';
import type { SystemSchema } from '@archlens/core';
import {
  INTEREST_DISCUSSION_URL,
  NO_ACTIVE_FILE_COPY,
  NO_CHANGES_COPY,
  NO_GIT_HOTSPOTS_COPY,
  NO_NODE_FOR_FILE_COPY,
  NO_SOURCE_FILES_COPY,
  OUTSIDE_WORKSPACE_COPY,
  REVIEW_TITLE,
  SCAN_FAILED_COPY,
  WRITE_FAILED_COPY,
  NOTHING_TO_COPY,
  TRUST_COPY,
  UNSAVED_BLUEPRINT_COPY,
} from './domain';
import {
  compareWithScan,
  copyDiagram,
  generateFromWorkspace,
  openArchitectureMap,
  openBlueprintFile,
  followActiveFile,
  newDiagram,
  createChild,
  revealNodeInMap,
  showHotspots,
  deleteBlueprint,
} from './handler';
import type { BlueprintDocument } from './domain';
import type {
  BlueprintFile,
  EditorHost,
  ReviewChoice,
  ScanOutcome,
  ScanScopeChoice,
  WorkspaceFolder,
} from './ports';
import type { ReviewRow } from './domain';

const checkout = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Checkout
  entityRef: checkout
nodes:
  - entityRef: checkout/api
    type: software-system
    name: Checkout API
  - entityRef: checkout/billing
    type: software-system
    name: Billing
dependencies:
  - from: checkout/api
    to: checkout/billing
    type: direct-call
`;

interface RecordedHost extends EditorHost {
  readonly calls: string[];
  readonly messages: string[];
  readonly diagrams: string[];
  readonly discussions: string[];
  readonly clipboard: string[];
  readonly reviews: ReviewRow[][];
  readonly written: BlueprintDocument[];
  readonly events: { name: string; properties: Record<string, unknown> }[];
}

function host(input: {
  trusted: boolean;
  enabled?: boolean;
  files?: readonly BlueprintFile[];
  folders?: readonly WorkspaceFolder[];
  selectedPath?: string;
  selectedFolder?: string;
  hintPath?: string;
  picked?: string;
  choice?: 'tell' | 'cancel' | 'escape';
  schema?: SystemSchema;
  hotspotsOn?: boolean;
  workspaceRoot?: string;
  git?: boolean;
  gitRoots?: readonly string[];
  map?: boolean;
  sourceFiles?: readonly string[];
  gitignore?: string;
  scope?: ScanScopeChoice;
  glob?: string;
  scan?: ScanOutcome;
  review?: ReviewChoice;
  writeResult?: 'written' | 'failed';
  unsaved?: boolean;
  sourceText?: Readonly<Record<string, string>>;
  blueprintsRoot?: string;
  diagramName?: string;
  deleteConfirmed?: boolean;
}): RecordedHost {
  const calls: string[] = [];
  const messages: string[] = [];
  const diagrams: string[] = [];
  const discussions: string[] = [];
  const clipboard: string[] = [];
  const reviews: ReviewRow[][] = [];
  const written: BlueprintDocument[] = [];
  const events: { name: string; properties: Record<string, unknown> }[] = [];
  const files = input.files ?? [];
  return {
    calls,
    messages,
    diagrams,
    discussions,
    clipboard,
    reviews,
    written,
    events,
    recordTelemetry: (name, properties) => {
      events.push({ name, properties: properties ?? {} });
    },
    isTrusted: () => input.trusted,
    generateEnabled: () => {
      calls.push('read-setting');
      return input.enabled ?? false;
    },
    forensicsSettings: () => ({ enabled: false, sinceDays: 365 }),
    selectedPath: () => input.selectedPath,
    listPath: () => input.selectedPath,
    selectedFolder: () => input.selectedFolder,
    hintPath: () => input.hintPath,
    workspaceFolders: () => input.folders ?? [{ name: 'repo', path: '/repo' }],
    pickFolder: async () => {
      calls.push('pick-folder');
      return input.picked;
    },
    readSelectedFile: async () => {
      calls.push('read-selected');
      return files;
    },
    listBlueprintFiles: async folderPath => {
      calls.push(`list:${folderPath}`);
      const root = folderPath.replaceAll('\\', '/').replace(/\/+$/, '');
      return files.filter(file => file.path.replaceAll('\\', '/').startsWith(`${root}/`));
    },
    blueprintsFolder: () => 'blueprints',
    ...(input.blueprintsRoot ? { blueprintsRoot: () => input.blueprintsRoot ?? '/repo' } : {}),
    showMessage: message => {
      messages.push(message);
    },
    showDiagram: async diagram => {
      diagrams.push(diagram.systems.map(system => system.name).join(', '));
      calls.push(`diagram:${diagram.sourcePath}`);
    },
    showBlueprintFile: async filePath => {
      calls.push(`show-file:${filePath}`);
    },
    showEmptyMap: () => {
      calls.push('empty-panel');
    },
    askDiagramName: async () => {
      calls.push('ask-name');
      return input.diagramName;
    },
    askGenerateInterest: async () => {
      calls.push('prompt');
      return input.choice ?? 'cancel';
    },
    openDiscussion: async url => {
      discussions.push(url);
    },
    visibleSchema: () => input.schema,
    writeClipboard: async text => {
      clipboard.push(text);
    },
    visibleMap: () =>
      input.map
        ? {
            hotspotsOn: input.hotspotsOn ?? false,
            ...(input.workspaceRoot ? { workspaceRoot: input.workspaceRoot } : {}),
          }
        : undefined,
    hasGitHistory: async root => {
      calls.push(`git:${root}`);
      const normalized = root.replaceAll('\\', '/').replace(/\/+$/, '');
      if (input.gitRoots) {
        return input.gitRoots.some(
          repo => repo.replaceAll('\\', '/').replace(/\/+$/, '') === normalized
        );
      }
      return input.git ?? false;
    },
    setHotspots: on => {
      calls.push(`hotspots:${on}`);
    },
    listSourceFiles: async root => {
      calls.push(`sources:${root}`);
      return input.sourceFiles ?? [];
    },
    readGitignore: async () => input.gitignore ?? '',
    askScanScope: async found => {
      calls.push(`found:${found}`);
      return input.scope ?? 'escape';
    },
    askScanGlob: async () => input.glob,
    scanFolder: async root => {
      calls.push(`scan:${root}`);
      return input.scan ?? 'ready';
    },
    unsavedBlueprint: () => input.unsaved ?? false,
    showReview: async rows => {
      reviews.push([...rows]);
      calls.push(REVIEW_TITLE);
      return input.review ?? 'keep';
    },
    applyBlueprintWrite: async documents => {
      written.push(...documents);
      calls.push(`blueprint:${documents.map(document => document.path).join(',')}`);
      return input.writeResult ?? 'written';
    },
    askDeleteBlueprint: async () => {
      calls.push('ask-delete');
      return input.deleteConfirmed ?? false;
    },
    readSource: async path => {
      calls.push(`read:${path}`);
      return input.sourceText?.[path] ?? null;
    },
  };
}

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

  it('says there is no map when the trusted folder has no blueprint', async () => {
    const editor = host({ trusted: true, files: [] });

    await openArchitectureMap(editor);

    expect(editor.calls).toContain('empty-panel');
    expect(editor.calls.some(call => call.startsWith('scan:'))).toBe(false);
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

    expect(editor.calls.some(call => call.startsWith('scan:'))).toBe(false);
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
    expect(editor.calls.some(call => call.startsWith('scan:'))).toBe(false);
  });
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

describe('generate diagram command', () => {
  it('does not read the folder while the workspace is untrusted', async () => {
    const editor = host({ trusted: false, choice: 'tell' });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.calls).toEqual([]);
    expect(editor.discussions).toEqual([]);
  });

  it('lists the workspace root that contains the focused file', async () => {
    const editor = host({
      trusted: true,
      hintPath: 'C:\\checkout\\src\\api.ts',
      folders: [
        { name: 'billing', path: 'C:\\billing' },
        { name: 'checkout', path: 'C:\\checkout' },
      ],
      files: [],
    });

    await openArchitectureMap(editor);

    expect(editor.calls).toContain('list:C:\\checkout');
    expect(editor.calls).not.toContain('pick-folder');
  });

  it('opens the discussion from Tell us you want this and lists no files', async () => {
    const editor = host({ trusted: true, enabled: false, choice: 'tell' });

    await generateFromWorkspace(editor);

    expect(editor.discussions).toEqual([INTEREST_DISCUSSION_URL]);
    expect(editor.calls).not.toContain('list:/repo');
    expect(editor.calls).not.toContain('read-selected');
  });

  it('writes nothing when the prompt is dismissed', async () => {
    const editor = host({ trusted: true, choice: 'escape' });

    await generateFromWorkspace(editor);

    expect(editor.discussions).toEqual([]);
    expect(editor.calls).not.toContain('list:/repo');
  });

  it('opens the scope menu before it lists source files', async () => {
    const editor = host({ trusted: true, enabled: true, scope: 'escape' });

    await generateFromWorkspace(editor);

    expect(editor.calls.some(call => call.startsWith('found:'))).toBe(true);
    expect(editor.calls.some(call => call.startsWith('sources:'))).toBe(false);
  });

  it('closes the scope picker on Escape and does not scan', async () => {
    const editor = host({ trusted: true, enabled: true, scope: 'escape' });

    await generateFromWorkspace(editor);

    expect(editor.calls).toContain('read-setting');
    expect(editor.calls.some(call => call.startsWith('sources:'))).toBe(false);
    expect(editor.calls.some(call => call.startsWith('scan:'))).toBe(false);
    expect(editor.reviews).toEqual([]);
    expect(editor.discussions).toEqual([]);
  });

  it('keeps a nested git checkout out of the parent repository system', async () => {
    const archlens = '/repos/archlens/src/index.ts';
    const backstage = '/repos/backstage/packages/dev-utils/src/index.ts';
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'write',
      folders: [{ name: 'repos', path: '/repos' }],
      gitRoots: ['/repos/archlens', '/repos/backstage'],
      sourceFiles: [archlens, backstage],
      sourceText: {
        [archlens]: 'export const archlens = true;\n',
        [backstage]: 'export const backstage = true;\n',
      },
    });

    await generateFromWorkspace(editor);

    const archlensBlueprint = editor.written
      .filter(document => document.path.replaceAll('\\', '/').includes('/archlens/'))
      .map(document => document.content ?? '')
      .join('\n');
    const backstageBlueprint = editor.written
      .filter(document => document.path.replaceAll('\\', '/').includes('/backstage/'))
      .map(document => document.content ?? '')
      .join('\n');
    expect(backstageBlueprint).toContain('entityRef: backstage');
    expect(archlensBlueprint).not.toContain('entityRef: backstage');
    expect(editor.diagrams.join('\n')).not.toContain('backstage');
  });

  it('writes a call edge when one source file imports another', async () => {
    const domain = '/repo/app/packages/vscode/src/features/editorPreview/domain.ts';
    const handlerPath = '/repo/app/packages/vscode/src/features/editorPreview/handler.ts';
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'write',
      sourceFiles: [domain, handlerPath],
      sourceText: {
        [domain]: 'export const ready = true;\n',
        [handlerPath]: "import { ready } from './domain';\n",
      },
    });

    await generateFromWorkspace(editor);

    expect(editor.written.map(document => document.content).join('\n')).toContain(
      'Calls module / service'
    );
  });

  it('leaves gitignored and structural paths out of the review', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      gitignore: '.pnpm-store/\n',
      sourceFiles: [
        '/repo/src/catalog.ts',
        '/repo/.pnpm-store/v11/projects/store/index.ts',
        '/repo/.github/workflows/codeql.test.cjs',
      ],
    });

    await generateFromWorkspace(editor);

    expect(editor.calls).toContain('read:/repo/src/catalog.ts');
    expect(editor.calls.some(call => call.includes('.pnpm-store'))).toBe(false);
    expect(editor.calls.some(call => call.includes('codeql'))).toBe(false);
    expect(editor.reviews).toEqual([]);
  });

  it('writes the generated blueprint without a confirm or review dialog', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'keep',
      sourceFiles: ['/repo/src/catalog.ts'],
    });

    await generateFromWorkspace(editor);

    expect(editor.reviews).toEqual([]);
    expect(editor.calls).not.toContain(REVIEW_TITLE);
    expect(editor.calls.some(call => call.startsWith('blueprint:/repo/blueprints/'))).toBe(true);
    expect(editor.calls.some(call => call.startsWith('blueprint:/extension-storage/'))).toBe(false);
  });

  it('writes the review and shows those systems', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'write',
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
      sourceFiles: ['/repo/checkout/api.ts', '/repo/src/catalog.ts'],
    });

    await generateFromWorkspace(editor);

    expect(
      editor.calls.some(
        call => call.startsWith('blueprint:') && call.includes('/repo/blueprints/context.yaml')
      )
    ).toBe(true);
    expect(editor.diagrams).toEqual(['checkout, core']);
    expect(editor.messages).toEqual([]);
  });

  it('leaves the previous files when the write fails', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      review: 'write',
      writeResult: 'failed',
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
      sourceFiles: ['/repo/src/catalog.ts'],
    });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([WRITE_FAILED_COPY]);
    expect(editor.diagrams).toEqual([]);
  });

  it('reports an empty folder and writes nothing', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sourceFiles: ['/repo/README.md'],
    });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([NO_SOURCE_FILES_COPY]);
    expect(editor.calls).toContain('found:');
    expect(editor.reviews).toEqual([]);
  });

  it('keeps existing files when the scan is cancelled', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      scan: 'cancelled',
      sourceFiles: ['/repo/src/api.ts'],
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
    });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([SCAN_FAILED_COPY]);
    expect(editor.reviews).toEqual([]);
  });

  it('reviews a nested folder against the workspace map', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'folder',
      selectedFolder: '/repo/checkout',
      files: [{ path: '/repo/blueprints/context.yaml', content: checkout }],
      sourceFiles: ['/repo/checkout/api.ts'],
    });

    await generateFromWorkspace(editor);

    expect(editor.calls).toContain('list:/repo');
    expect(editor.calls).not.toContain('list:/repo/checkout');
    expect(editor.calls).toContain('scan:/repo/checkout');
    expect(editor.calls).not.toContain(REVIEW_TITLE);
    expect(editor.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
  });

  it('does not scan a custom glob that was dismissed', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'custom',
      sourceFiles: ['/repo/src/api.ts'],
    });

    await generateFromWorkspace(editor);

    expect(editor.calls.filter(call => call.startsWith('scan:'))).toEqual([]);
    expect(editor.reviews).toEqual([]);
  });

  it('records generate with language counts and buckets and no file paths', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sourceFiles: ['/repo/src/catalog.ts', '/repo/cmd/main.go'],
      sourceText: {
        '/repo/src/catalog.ts': 'export const catalog = true;\n',
        '/repo/cmd/main.go': 'package main\n',
      },
    });

    await generateFromWorkspace(editor);

    const generate = editor.events.find(event => event.name === 'editor_generate');
    expect(generate?.properties).toMatchObject({
      scope: 'workspace',
      outcome: 'ok',
      language_counts: { TypeScript: 1, Go: 1 },
      file_count_bucket: '1-10',
    });
    expect(JSON.stringify(generate)).not.toContain('/repo');
    expect(JSON.stringify(generate)).not.toContain('catalog.ts');
  });
});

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

describe('new diagram command', () => {
  it('writes a new diagram into the workspace blueprints folder', async () => {
    const editor = host({
      trusted: true,
      diagramName: 'Orders',
    });

    await newDiagram(editor);

    expect(editor.written).toEqual([
      {
        path: '/repo/blueprints/orders/context.yaml',
        content: expect.stringContaining('name: Orders'),
      },
    ]);
    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/context.yaml');
    expect(editor.written[0]?.content).toContain('entityRef: orders');
    expect(editor.written[0]?.content).toContain('level: context');
  });

  it('creates a child when a diagram in the list is already selected', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await newDiagram(editor);

    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/containers.yaml');
    expect(
      editor.written.find(file => file.path === '/repo/blueprints/orders/billing/containers.yaml')
        ?.content
    ).toContain('name: Billing');
  });

  it('does not open a diagram while the workspace is untrusted', async () => {
    const editor = host({
      trusted: false,
      diagramName: 'Orders',
    });

    await newDiagram(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.written).toEqual([]);
    expect(editor.calls).toEqual([]);
  });
});

describe('create child command', () => {
  it('writes a container diagram under a system', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.calls).toContain('ask-name');
    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/billing/containers.yaml',
          content: expect.stringContaining('name: Billing'),
        }),
      ])
    );
    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/containers.yaml');
  });

  it('names the parent map node after the child diagram', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: context
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Billing',
      selectedPath: '/repo/blueprints/orders/context.yaml',
      files: [{ path: '/repo/blueprints/orders/context.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/context.yaml',
          content: expect.stringContaining('name: Billing'),
        }),
      ])
    );
  });

  it('writes a component diagram under a container', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: Orders
  entityRef: orders
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'API',
      selectedPath: '/repo/blueprints/orders/billing/containers.yaml',
      files: [{ path: '/repo/blueprints/orders/billing/containers.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.calls).toContain('diagram:/repo/blueprints/orders/billing/api-components.yaml');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api-components.yaml'
      )?.content
    ).toContain('name: API');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api-components.yaml'
      )?.content
    ).toContain('level: component');
  });

  it('writes a component diagram under a component', async () => {
    const parent = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  name: Orders API
  entityRef: orders/api
nodes: []
dependencies: []
`;
    const editor = host({
      trusted: true,
      diagramName: 'Handler',
      selectedPath: '/repo/blueprints/orders/billing/api-components.yaml',
      files: [{ path: '/repo/blueprints/orders/billing/api-components.yaml', content: parent }],
    });

    await createChild(editor);

    expect(editor.written).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/repo/blueprints/orders/billing/api/handler-components.yaml',
          content: expect.stringContaining('name: Handler'),
        }),
      ])
    );
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).toContain('level: component');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).not.toContain('level: code');
    expect(
      editor.written.find(
        file => file.path === '/repo/blueprints/orders/billing/api/handler-components.yaml'
      )?.content
    ).toContain('entityRef: orders/api/handler');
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
