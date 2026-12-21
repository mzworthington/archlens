import type { SystemSchema } from '@archlens/core';
import { REVIEW_TITLE } from './domain';
import type { BlueprintDocument } from './domain';
import type {
  BlueprintFile,
  EditorHost,
  ReviewChoice,
  ScanScopeChoice,
  WorkspaceFolder,
} from './ports';
import type { ReviewRow } from './domain';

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

export interface ShownDiagramRecord {
  sourcePath: string;
  focusEntityRef?: string;
  preserveFocus?: boolean;
}

export function blueprintYaml(input: {
  level: 'context' | 'container' | 'component';
  entityRef: string;
  name: string;
  nodes?: string;
}): string {
  return `version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: ${input.level}
metadata:
  name: ${input.name}
  entityRef: ${input.entityRef}
${input.nodes ? `nodes:\n${input.nodes}` : 'nodes: []'}
dependencies: []
`;
}

export interface RecordedHost extends EditorHost {
  readonly calls: string[];
  readonly messages: string[];
  readonly diagrams: string[];
  readonly shownDiagrams: ShownDiagramRecord[];
  readonly discussions: string[];
  readonly clipboard: string[];
  readonly reviews: ReviewRow[][];
  readonly written: BlueprintDocument[];
  readonly events: { name: string; properties: Record<string, unknown> }[];
}

export function host(input: {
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
  cancelScan?: boolean;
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
  const shownDiagrams: ShownDiagramRecord[] = [];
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
    shownDiagrams,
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
    showDiagram: async (diagram, options) => {
      diagrams.push(diagram.systems.map(system => system.name).join(', '));
      shownDiagrams.push({
        sourcePath: diagram.sourcePath,
        ...(options?.focusEntityRef ? { focusEntityRef: options.focusEntityRef } : {}),
        ...(options?.preserveFocus !== undefined ? { preserveFocus: options.preserveFocus } : {}),
      });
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
    withProgress: async (title, task) => {
      calls.push(`progress:${title}`);
      return task({ isCancellationRequested: input.cancelScan ?? false });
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
