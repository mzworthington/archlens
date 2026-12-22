import type { C4Level, SystemSchema } from '@archlens/core';

export interface BlueprintDocument {
  readonly path: string;
  /** Absent when the blueprint file should be removed. */
  readonly content?: string;
}

export interface ReviewRow {
  readonly status: 'Added' | 'Changed' | 'Removed';
  readonly name: string;
}

export interface BlueprintFile {
  readonly path: string;
  readonly content: string;
}

export interface DiagramSystem {
  readonly name: string;
  readonly entityRef: string;
  readonly sourceFile?: string;
  readonly hotspotCount?: number;
  readonly type?: string;
  readonly external?: boolean;
  readonly position?: { readonly x: number; readonly y: number };
}

export interface DiagramLink {
  readonly fromName: string;
  readonly toName: string;
  readonly fromRef?: string;
  readonly toRef?: string;
}

export interface DiagramCrumb {
  readonly name: string;
  readonly sourcePath: string;
}

export interface DiagramView {
  readonly sourcePath: string;
  readonly level: 'context' | 'container' | 'component' | 'code';
  readonly systems: readonly DiagramSystem[];
  readonly links: readonly DiagramLink[];
  readonly breadcrumb?: readonly DiagramCrumb[];
}

export interface WorkspaceFolder {
  readonly name: string;
  readonly path: string;
}

export type GenerateChoice = 'tell' | 'cancel' | 'escape';
export type ScanScopeChoice = 'workspace' | 'folder' | 'custom' | 'escape';
export type ReviewChoice = 'keep' | 'write' | 'escape';

export interface DiagramParentOption {
  readonly path: string;
  readonly name: string;
  readonly level: C4Level;
  readonly depth?: number;
}

export interface ForensicsHostSettings {
  readonly enabled: boolean;
  readonly sinceDays: number;
}

export interface EditorHost {
  isTrusted(): boolean;
  generateEnabled(): boolean;
  /** Git hotspot forensics during generate. On by default. */
  forensicsSettings(): ForensicsHostSettings;
  selectedPath(): string | undefined;
  listPath(): string | undefined;
  selectedFolder(): string | undefined;
  /** Path of the focused editor when the command was not aimed at a file or folder. */
  hintPath(): string | undefined;
  workspaceFolders(): readonly WorkspaceFolder[];
  pickFolder(folders: readonly WorkspaceFolder[]): Promise<string | undefined>;
  readSelectedFile(): Promise<readonly BlueprintFile[]>;
  listBlueprintFiles(folderPath: string): Promise<readonly BlueprintFile[]>;
  blueprintsFolder(): string;
  /** Optional root directory for generated blueprints (defaults to workspaceRoot). */
  blueprintsRoot?(workspaceRoot: string): string;
  showMessage(message: string): void;
  showDiagram(
    diagram: DiagramView,
    options?: { focusEntityRef?: string; preserveFocus?: boolean }
  ): Promise<void>;
  showBlueprintFile(path: string): Promise<void>;
  showEmptyMap(): void;
  askDiagramName(): Promise<string | undefined>;
  pickDiagramParent?(options: {
    parents: readonly DiagramParentOption[];
    selectedPath?: string;
  }): Promise<string | 'none' | undefined>;
  pickDiagramLevel?(defaultLevel: C4Level): Promise<C4Level | undefined>;
  askGenerateInterest(): Promise<GenerateChoice>;
  openDiscussion(url: string): Promise<void>;
  visibleSchema(): SystemSchema | undefined;
  writeClipboard(text: string): Promise<void>;
  visibleMap(): { readonly hotspotsOn: boolean; readonly workspaceRoot?: string } | undefined;
  hasGitHistory(root: string): Promise<boolean>;
  setHotspots(on: boolean): void;
  listSourceFiles(root: string, glob: string): Promise<readonly string[]>;
  readSource(path: string): Promise<string | null>;
  readGitignore(root: string): Promise<string>;
  askScanScope(found: string): Promise<ScanScopeChoice>;
  askScanGlob(): Promise<string | undefined>;
  /** Ask for the git lookback in days. Undefined cancels generate. */
  askForensicsLookback?(defaultDays: number): Promise<number | undefined>;
  unsavedBlueprint(): boolean;
  showReview(rows: readonly ReviewRow[]): Promise<ReviewChoice>;
  withProgress?<T>(
    title: string,
    task: (token: { readonly isCancellationRequested: boolean }) => Promise<T>
  ): Promise<T>;
  applyBlueprintWrite(documents: readonly BlueprintDocument[]): Promise<'written' | 'failed'>;
  askDeleteBlueprint(): Promise<boolean>;
  recordTelemetry?(name: string, properties?: Record<string, unknown>): void;
}
