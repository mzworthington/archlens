import { describe, expect, it } from 'vitest';
import {
  INTEREST_DISCUSSION_URL,
  NO_SOURCE_FILES_COPY,
  NO_WORKSPACE_COPY,
  REVIEW_TITLE,
  SCAN_FAILED_COPY,
  TRUST_COPY,
  WRITE_FAILED_COPY,
} from '../domain';

import { checkout, host } from '../testHost';

import { openArchitectureMap } from '../openArchitectureMap/handler';
import { generateFromWorkspace } from './handler';

describe('generate diagram command', () => {
  it('does not read the folder while the workspace is untrusted', async () => {
    const editor = host({ trusted: false, choice: 'tell' });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.calls).toEqual([]);
    expect(editor.discussions).toEqual([]);
  });

  it('tells the user to open a folder when no workspace folder is open', async () => {
    const editor = host({ trusted: true, enabled: true, folders: [] });

    await generateFromWorkspace(editor);

    expect(editor.messages).toEqual([NO_WORKSPACE_COPY]);
    expect(editor.calls).toEqual(['read-setting']);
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
    expect(editor.calls.some(call => call.startsWith('progress:'))).toBe(false);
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
      review: 'write',
      cancelScan: true,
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
    expect(editor.calls).toContain('sources:/repo/checkout');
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

    expect(editor.calls.filter(call => call.startsWith('progress:'))).toEqual([]);
    expect(editor.reviews).toEqual([]);
  });

  it('asks for the git lookback when forensics is on, using the settings default', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sourceFiles: ['/repo/src/catalog.ts'],
      forensics: { enabled: true, sinceDays: 30 },
      lookbackDays: 30,
    });

    await generateFromWorkspace(editor);

    expect(editor.calls).toContain('lookback:30');
  });

  it('writes nothing when the git lookback prompt is dismissed', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sourceFiles: ['/repo/src/catalog.ts'],
      forensics: { enabled: true, sinceDays: 90 },
      lookbackDays: null,
    });

    await generateFromWorkspace(editor);

    expect(editor.calls).toContain('lookback:90');
    expect(editor.calls.some(call => call.startsWith('blueprint:'))).toBe(false);
    expect(editor.calls.some(call => call.startsWith('progress:'))).toBe(false);
  });

  it('does not ask for a git lookback when forensics is off', async () => {
    const editor = host({
      trusted: true,
      enabled: true,
      scope: 'workspace',
      sourceFiles: ['/repo/src/catalog.ts'],
      forensics: { enabled: false, sinceDays: 90 },
    });

    await generateFromWorkspace(editor);

    expect(editor.calls.some(call => call.startsWith('lookback:'))).toBe(false);
    expect(editor.calls.some(call => call.startsWith('blueprint:'))).toBe(true);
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
