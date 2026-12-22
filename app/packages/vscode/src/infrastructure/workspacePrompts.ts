import path from 'node:path';
import type { C4Level } from '@archlens/core';
import {
  CANCEL_COPY,
  CUSTOM_FILES_COPY,
  CUSTOM_GLOB_HINT,
  DEFAULT_SOURCE_GLOB,
  GENERATE_OFF_COPY,
  GENERATE_TITLE,
  KEEP_FILES_COPY,
  LOOKBACK_INVALID_COPY,
  LOOKBACK_PROMPT,
  NEW_DIAGRAM_PROMPT,
  NEW_DIAGRAM_TITLE,
  REVIEW_NOTE,
  REVIEW_TITLE,
  TELL_US_COPY,
  THIS_FOLDER_COPY,
  WHOLE_WORKSPACE_COPY,
  WRITE_BLUEPRINT_COPY,
  normalizeEditorPath,
  sameEditorPath,
} from '../features/editorPreview/copyConstants';
import { parseLookbackDays } from '../features/editorPreview/workspaceForensics';
import type {
  DiagramParentOption,
  GenerateChoice,
  ReviewChoice,
  ReviewRow,
  ScanScopeChoice,
} from '../features/editorPreview/ports';
import { reviewSummary } from '../features/editorPreview/workspaceScan';
import type { FileUri, VsCodeHostLike as VsCodeLike } from './vscodeTypes';

export async function hasGitHistory<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  root: string
): Promise<boolean> {
  const folder = normalizeEditorPath(root);
  try {
    await api.workspace.fs.stat(api.Uri.file(`${folder}/.git`));
    return true;
  } catch {
    return false;
  }
}

export async function ensureParentDirectory<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string
): Promise<void> {
  const parent = filePath.replace(/[/\\][^/\\]+$/, '');
  if (!parent || parent === filePath) return;
  try {
    const stat = await api.workspace.fs.stat(api.Uri.file(parent));
    if ((stat.type & api.FileType.Directory) !== 0) return;
  } catch {
    await api.workspace.fs.createDirectory(api.Uri.file(parent));
  }
}

export async function readOptionalText<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  filePath: string
): Promise<string | undefined> {
  try {
    const bytes = await api.workspace.fs.readFile(api.Uri.file(filePath));
    return new TextDecoder().decode(bytes);
  } catch {
    return undefined;
  }
}

export async function readGitignore<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  root: string
): Promise<string> {
  return (await readOptionalText(api, path.join(root, '.gitignore'))) ?? '';
}

export async function listSourceFiles<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  root: string,
  glob: string
): Promise<string[]> {
  const patterns =
    glob === DEFAULT_SOURCE_GLOB ? [glob, '**/*.tf.json', '**/Pulumi*.{yaml,yml}'] : [glob];
  const paths: string[] = [];
  for (const pattern of patterns) {
    const uris = await api.workspace.findFiles({ base: root, pattern });
    for (const uri of uris) paths.push(uri.fsPath);
  }
  return [...new Set(paths)];
}

export async function askScanScope<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  found: string
): Promise<ScanScopeChoice> {
  const picked = await api.window.showQuickPick(
    [
      { label: WHOLE_WORKSPACE_COPY, description: found, path: 'workspace' },
      { label: THIS_FOLDER_COPY, description: found, path: 'folder' },
      { label: CUSTOM_FILES_COPY, description: found, path: 'custom' },
    ],
    { title: GENERATE_TITLE, placeHolder: found }
  );
  if (picked?.path === 'workspace' || picked?.path === 'folder' || picked?.path === 'custom') {
    return picked.path;
  }
  return 'escape';
}

export async function askForensicsLookback<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  defaultDays: number
): Promise<number | undefined> {
  const raw = await api.window.showInputBox({
    title: GENERATE_TITLE,
    prompt: LOOKBACK_PROMPT,
    value: String(defaultDays),
    validateInput: value =>
      parseLookbackDays(value) === undefined ? LOOKBACK_INVALID_COPY : undefined,
  });
  if (raw === undefined) return undefined;
  return parseLookbackDays(raw);
}

export async function askScanGlob<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): Promise<string | undefined> {
  const glob = await api.window.showInputBox({
    title: CUSTOM_FILES_COPY,
    prompt: CUSTOM_GLOB_HINT,
    value: DEFAULT_SOURCE_GLOB,
  });
  const trimmed = glob?.trim();
  return trimmed ? trimmed : undefined;
}

export async function showReview<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  rows: readonly ReviewRow[]
): Promise<ReviewChoice> {
  const lines = reviewSummary(rows);
  const choice = await api.window.showInformationMessage(
    REVIEW_TITLE,
    { modal: true, detail: `${lines}\n\n${REVIEW_NOTE}` },
    KEEP_FILES_COPY,
    ...(rows.length > 0 ? [WRITE_BLUEPRINT_COPY] : [])
  );
  if (choice === WRITE_BLUEPRINT_COPY) return 'write';
  if (choice === KEEP_FILES_COPY) return 'keep';
  return 'escape';
}

export async function askDiagramName<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): Promise<string | undefined> {
  return api.window.showInputBox({
    title: NEW_DIAGRAM_TITLE,
    prompt: NEW_DIAGRAM_PROMPT,
    value: '',
  });
}

const DIAGRAM_LEVEL_OPTIONS: readonly {
  readonly id: C4Level;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: 'context', label: 'Context', description: 'Top-level system context diagram' },
  { id: 'container', label: 'Container', description: 'Containers within a system' },
  { id: 'component', label: 'Component', description: 'Components within a container' },
];

const NONE_PARENT_PATH = '__none__';

export async function pickDiagramParent<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  options: { parents: readonly DiagramParentOption[]; selectedPath?: string }
): Promise<string | 'none' | undefined> {
  const parentItems = options.parents.map(parent => {
    const depth = parent.depth ?? 0;
    const prefix = depth > 0 ? `${'  '.repeat(depth)}↳ ` : '';
    const isSelected = Boolean(
      options.selectedPath && sameEditorPath(parent.path, options.selectedPath)
    );
    return {
      label: `${prefix}${parent.name}`,
      description: isSelected ? `${parent.level} (selected)` : parent.level,
      path: parent.path,
    };
  });
  const selectedItem = parentItems.find(item =>
    Boolean(options.selectedPath && sameEditorPath(item.path, options.selectedPath))
  );
  const noneItem = {
    label: 'None (new top-level system)',
    description: selectedItem
      ? 'Create a standalone system diagram'
      : 'Create a standalone system diagram (default)',
    path: NONE_PARENT_PATH,
  };
  const items = selectedItem
    ? [selectedItem, noneItem, ...parentItems.filter(item => item.path !== selectedItem.path)]
    : [noneItem, ...parentItems];
  const picked = await api.window.showQuickPick(items, {
    title: NEW_DIAGRAM_TITLE,
    placeHolder: 'Select parent diagram (or None for a new top-level system)',
  });
  if (!picked) return undefined;
  return picked.path === NONE_PARENT_PATH ? 'none' : picked.path;
}

export async function pickDiagramLevel<Uri extends FileUri>(
  api: VsCodeLike<Uri>,
  defaultLevel: C4Level
): Promise<C4Level | undefined> {
  const ordered = [
    ...DIAGRAM_LEVEL_OPTIONS.filter(opt => opt.id === defaultLevel),
    ...DIAGRAM_LEVEL_OPTIONS.filter(opt => opt.id !== defaultLevel),
  ];
  const picked = await api.window.showQuickPick(
    ordered.map(opt => ({
      label: opt.label,
      description: opt.id === defaultLevel ? `${opt.description} (default)` : opt.description,
      path: opt.id,
    })),
    {
      title: NEW_DIAGRAM_TITLE,
      placeHolder: 'Select C4 level',
    }
  );
  return picked ? (picked.path as C4Level) : undefined;
}

export async function askGenerateInterest<Uri extends FileUri>(
  api: VsCodeLike<Uri>
): Promise<GenerateChoice> {
  const choice = await api.window.showInformationMessage(
    GENERATE_TITLE,
    { modal: true, detail: GENERATE_OFF_COPY },
    TELL_US_COPY,
    CANCEL_COPY
  );
  if (choice === TELL_US_COPY) return 'tell';
  if (choice === CANCEL_COPY) return 'cancel';
  return 'escape';
}
