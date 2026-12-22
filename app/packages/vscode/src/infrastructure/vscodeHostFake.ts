import { LOOKBACK_PROMPT } from '../features/editorPreview/copyConstants';
import { resetDiagramSession } from './diagramSession';
import { forgetBlueprintCatalog } from './architectureMap';
import { resetMapScope } from './mapScope';
import { createEditorHost, type VsCodeLike } from './vscodeHost';
import type { FileUri } from './vscodeTypes';

export const checkout = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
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

export const container = `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  name: Checkout API
  entityRef: checkout/api
nodes:
  - entityRef: checkout/api/handler
    type: component
    name: Handler
dependencies: []
`;

export async function fakeHost(input: Parameters<typeof editor>[0], resource?: FileUri) {
  const fake = editor(input);
  const host = await createEditorHost(fake.api, resource);
  return { fake, host };
}

export function editor(input: {
  trusted: boolean;
  choice?: string;
  files?: { path: string; content: string }[];
  leaked?: { path: string; content: string }[];
  enabled?: boolean;
  directory?: string;
  activePath?: string;
  git?: boolean;
  scope?: 'workspace';
  cancelScan?: boolean;
  writeBlueprint?: boolean;
  deleteBlueprint?: boolean;
  failWrite?: boolean;
  dirtyBlueprint?: boolean;
  dirtyText?: string;
  diagramName?: string;
  lookbackDays?: string | null;
  sinceDays?: number;
  forensicsEnabled?: boolean;
  findFilesDelayMs?: number;
  extensionUri?: string;
}) {
  const calls: string[] = [];
  const html: string[] = [];
  const posted: unknown[] = [];
  const opened: string[] = [];
  const copied: string[] = [];
  const patterns: { base: string; pattern: string }[] = [];
  const panels: {
    onMessage?: (message: unknown) => void;
    onDispose?: () => void;
    disposed?: boolean;
    title: string;
    iconPath?: { fsPath: string } | { id: string };
  }[] = [];
  let onSave: ((document: { uri: { fsPath: string }; getText(): string }) => void) | undefined;
  resetDiagramSession();
  forgetBlueprintCatalog();
  resetMapScope();
  const files = input.files ?? [];
  const api: VsCodeLike = {
    ...(input.extensionUri
      ? { extensionUri: { fsPath: input.extensionUri, toString: () => input.extensionUri ?? '' } }
      : {}),
    FileType: { File: 1, Directory: 2 },
    ViewColumn: { Active: 1, Beside: 2, One: 3 },
    Uri: {
      file: filePath => ({ fsPath: filePath, toString: () => filePath }),
      parse: value => ({ fsPath: value, toString: () => value }),
    },
    workspace: {
      isTrusted: input.trusted,
      workspaceFolders: [{ name: 'repo', uri: { fsPath: '/repo', toString: () => '/repo' } }],
      getConfiguration: () => ({
        get: <T>(_key: string, defaultValue: T) => {
          if (_key === 'generateFromWorkspace.enabled') return (input.enabled ?? false) as T;
          if (_key === 'forensics.sinceDays' && input.sinceDays !== undefined) {
            return input.sinceDays as T;
          }
          if (_key === 'forensics.enabled' && input.forensicsEnabled !== undefined) {
            return input.forensicsEnabled as T;
          }
          return defaultValue;
        },
      }),
      findFiles: async pattern => {
        calls.push('findFiles');
        patterns.push(pattern);
        if (input.findFilesDelayMs) {
          await new Promise(resolve => setTimeout(resolve, input.findFilesDelayMs));
        }
        const matched = files.filter(file => matchesBlueprintSearch(file.path, pattern));
        return [...matched, ...(input.leaked ?? [])].map(file => ({
          fsPath: file.path,
          toString: () => file.path,
        }));
      },
      fs: {
        stat: async uri => {
          calls.push('stat');
          if (input.git && uri.fsPath === '/repo/.git') return { type: 2 };
          if (input.directory === uri.fsPath) return { type: 2 };
          if (files.some(file => file.path === uri.fsPath)) return { type: 1 };
          throw new Error(`missing ${uri.fsPath}`);
        },
        readFile: async uri => {
          calls.push(`read:${uri.fsPath}`);
          const file = files.find(candidate => candidate.path === uri.fsPath);
          if (!file) throw new Error(`missing ${uri.fsPath}`);
          return new TextEncoder().encode(file.content);
        },
        readDirectory: async uri => {
          calls.push(`readdir:${uri.fsPath}`);
          return directoryEntries(uri.fsPath, files);
        },
        writeFile: async (uri, content) => {
          calls.push(`blueprint:${uri.fsPath}`);
          if (input.failWrite) throw new Error('disk');
          const text = new TextDecoder().decode(content);
          const found = files.find(file => file.path === uri.fsPath);
          if (found) found.content = text;
          else files.push({ path: uri.fsPath, content: text });
        },
        delete: async uri => {
          calls.push(`delete:${uri.fsPath}`);
          const index = files.findIndex(file => file.path === uri.fsPath);
          if (index >= 0) files.splice(index, 1);
        },
        createDirectory: async uri => {
          calls.push(`mkdir:${uri.fsPath}`);
        },
      },
      openTextDocument: async uri => ({
        uri,
        isDirty: false,
        getText: () => files.find(file => file.path === uri.fsPath)?.content ?? '',
      }),
      onDidSaveTextDocument: listener => {
        onSave = listener;
        return { dispose: () => undefined };
      },
      applyTextDocument: async (uri, content) => {
        calls.push(`edit:${uri.fsPath}`);
        const found = files.find(file => file.path === uri.fsPath);
        if (found) found.content = content;
        else files.push({ path: uri.fsPath, content });
      },
      saveTextDocument: async uri => {
        calls.push(`save:${uri.fsPath}`);
        const content = files.find(file => file.path === uri.fsPath)?.content ?? '';
        onSave?.({ uri, getText: () => content });
        return true;
      },
      textDocuments: input.dirtyBlueprint
        ? [
            {
              uri: {
                fsPath: '/repo/.archlens/blueprints/context.yaml',
                toString: () => '/repo/.archlens/blueprints/context.yaml',
              },
              isDirty: true,
              getText: () => input.dirtyText ?? checkout,
            },
          ]
        : [],
    },
    window: {
      activeTextEditor: input.activePath
        ? {
            document: {
              uri: { fsPath: input.activePath, toString: () => input.activePath ?? '' },
              getText: () => '',
            },
          }
        : undefined,
      showInformationMessage: async (message, options, ...items) => {
        calls.push(`message:${message}`);
        if (options.detail) calls.push(`detail:${options.detail}`);
        if (message === 'Review blueprint changes') {
          return input.writeBlueprint ? items[1] : items[0];
        }
        if (message === 'Delete diagram?') {
          return input.deleteBlueprint ? items[0] : undefined;
        }
        if (input.choice === 'escape') return undefined;
        return input.choice ?? items[1];
      },
      showQuickPick: async (items, options) => {
        if (input.scope === 'workspace') return items.find(item => item.path === 'workspace');
        if (options.title === 'New diagram') {
          return items.find(item => item.description?.includes('(selected)')) ?? items[0];
        }
        return undefined;
      },
      showInputBox: async options => {
        calls.push(`input:${options.value}`);
        if (options.prompt === LOOKBACK_PROMPT) {
          if (input.lookbackDays === null) return undefined;
          return input.lookbackDays ?? options.value;
        }
        return input.diagramName;
      },
      withProgress: async (_options, task) =>
        task({ isCancellationRequested: input.cancelScan ?? false }),
      showTextDocument: async (document, column) => {
        calls.push(`text:${column}`);
        calls.push(`show:${document.uri.fsPath}`);
      },
      createWebviewPanel: (_viewType, title, column, options) => {
        calls.push(`panel:${column}`);
        calls.push(`scripts:${options.enableScripts}`);
        const panel: {
          onMessage?: (message: unknown) => void;
          onDispose?: () => void;
          disposed?: boolean;
          title: string;
          iconPath?: { fsPath: string } | { id: string };
        } = { title };
        panels.push(panel);
        const assertLive = () => {
          if (panel.disposed) throw new Error('Webview is disposed');
        };
        const webview = {
          set html(value: string) {
            assertLive();
            html.push(value);
          },
          get html() {
            return html[html.length - 1] ?? '';
          },
          onDidReceiveMessage: (listener: (message: unknown) => void) => {
            panel.onMessage = message => listener(message);
            return { dispose: () => undefined };
          },
          postMessage: (message: unknown) => {
            assertLive();
            posted.push(message);
          },
        };
        return {
          get webview() {
            assertLive();
            return webview;
          },
          get title() {
            return panel.title;
          },
          set title(value: string) {
            panel.title = value;
          },
          get iconPath() {
            return panel.iconPath;
          },
          set iconPath(value: { fsPath: string } | { id: string } | undefined) {
            panel.iconPath = value;
          },
          onDidDispose: (listener: () => void) => {
            panel.onDispose = listener;
          },
          dispose: () => {
            if (panel.disposed) return;
            panel.disposed = true;
            calls.push('dispose-panel');
            panel.onDispose?.();
          },
          reveal: (viewColumn?: number) => {
            assertLive();
            calls.push(`reveal:${viewColumn ?? 'stay'}`);
          },
        };
      },
    },
    env: {
      openExternal: async uri => {
        opened.push(uri.toString());
        return true;
      },
      clipboard: {
        writeText: async value => {
          copied.push(value);
        },
      },
    },
  };

  return {
    api,
    calls,
    html,
    posted,
    files,
    opened,
    copied,
    patterns,
    send: (message: unknown) => panels.at(-1)?.onMessage?.(message),
    disposeOpenPanel: () => {
      for (const panel of panels) {
        panel.disposed = true;
        panel.onDispose?.();
      }
    },
    lastShow: () =>
      [...posted]
        .reverse()
        .find(
          (message): message is { type: 'show'; yaml: string; hotspots: boolean } =>
            (message as { type?: string }).type === 'show'
        ),
    panelTitle: () => panels.at(-1)?.title,
    panelIcon: () => {
      const icon = panels.at(-1)?.iconPath;
      if (!icon) return undefined;
      return 'id' in icon ? icon.id : icon.fsPath;
    },
    save: (filePath: string, content: string) => {
      onSave?.({ uri: { fsPath: filePath }, getText: () => content });
    },
  };
}

function trimTrailingSlashes(value: string): string {
  const normalized = value.replaceAll('\\', '/');
  let end = normalized.length;
  while (end > 0 && normalized.charCodeAt(end - 1) === 47) end -= 1;
  return normalized.slice(0, end);
}

function directoryEntries(
  directory: string,
  files: readonly { path: string }[]
): [string, number][] {
  const root = trimTrailingSlashes(directory);
  const prefix = `${root}/`;
  const entries = new Map<string, number>();
  for (const file of files) {
    const filePath = file.path.replace(/\\/g, '/');
    if (!filePath.startsWith(prefix)) continue;
    const rest = filePath.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash === -1) entries.set(rest, 1);
    else entries.set(rest.slice(0, slash), 2);
  }
  if (entries.size === 0) throw new Error(`missing ${directory}`);
  return [...entries.entries()];
}

function matchesBlueprintSearch(
  filePath: string,
  search: { base: string; pattern: string }
): boolean {
  const base = trimTrailingSlashes(search.base);
  const file = filePath.replace(/\\/g, '/');
  const prefix = `${base}/`;
  if (!file.startsWith(prefix)) return false;
  const relative = file.slice(prefix.length);
  const suffix = '**/*.{yaml,yml}';
  if (relative.split('/').includes('node_modules')) return false;
  if (search.pattern === '**/*.tf.json') return relative.endsWith('.tf.json');
  if (search.pattern === '**/Pulumi*.{yaml,yml}') {
    const name = relative.split('/').pop() ?? '';
    return name === 'Pulumi.yaml' || name === 'Pulumi.yml' || /^Pulumi\..+\.ya?ml$/.test(name);
  }
  const extensions = /^\*\*\/\*\.\{([^}]+)\}$/.exec(search.pattern)?.[1];
  if (extensions) {
    return extensions.split(',').some(extension => relative.endsWith(`.${extension}`));
  }
  if (!search.pattern.endsWith(suffix)) return true;
  const folder = search.pattern.slice(0, -suffix.length).replace(/\/$/, '');
  if (folder.length > 0 && !relative.startsWith(`${folder}/`)) return false;
  return relative.endsWith('.yaml') || relative.endsWith('.yml');
}
