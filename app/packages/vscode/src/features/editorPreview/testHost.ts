import type { C4Level, SystemSchema } from '@archlens/core';
import { normalizeEditorPath } from './copyConstants';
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
  diagramParent?: string | 'none' | null;
  diagramLevel?: C4Level | null;
  deleteConfirmed?: boolean;
  forensics?: { enabled: boolean; sinceDays: number };
  lookbackDays?: number | null;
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
    forensicsSettings: () => input.forensics ?? { enabled: false, sinceDays: 365 },
    askForensicsLookback: async defaultDays => {
      calls.push(`lookback:${defaultDays}`);
      if (input.lookbackDays === null) return undefined;
      return input.lookbackDays ?? defaultDays;
    },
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
      const root = normalizeEditorPath(folderPath);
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
    ...(input.diagramParent !== undefined
      ? {
          pickDiagramParent: async () => {
            calls.push('pick-parent');
            return input.diagramParent === null ? undefined : input.diagramParent;
          },
        }
      : {}),
    ...(input.diagramLevel !== undefined
      ? {
          pickDiagramLevel: async () => {
            calls.push('pick-level');
            return input.diagramLevel === null ? undefined : input.diagramLevel;
          },
        }
      : {}),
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
      const normalized = normalizeEditorPath(root);
      if (input.gitRoots) {
        return input.gitRoots.some(repo => normalizeEditorPath(repo) === normalized);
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
