import type { SystemSchema } from '@archlens/core';
import type { BlueprintFile, DiagramCrumb, DiagramView } from '../ports';

export type MapPanelAction =
  | { type: 'drill'; entityRef: string }
  | { type: 'back' }
  | { type: 'breadcrumb'; sourcePath: string }
  | { type: 'sync'; yaml: string; path?: string }
  | { type: 'saveBlueprint'; files: readonly { path: string; yaml: string }[] }
  | { type: 'writeBlueprint'; path: string; yaml: string }
  | { type: 'editSchema' }
  | { type: 'openSource'; requestId: string; filepath: string };

export interface MapSessionView {
  readonly diagram: DiagramView;
  readonly schema?: SystemSchema;
  readonly workspaceRoot?: string;
}

export interface MapSessionHost {
  readView(): MapSessionView | undefined;
  listBlueprintFiles(folderPath: string): Promise<readonly BlueprintFile[]>;
  showMessage(message: string): void;
  showInSession(
    diagram: DiagramView,
    schema: SystemSchema,
    breadcrumb: readonly DiagramCrumb[]
  ): void;
  setShownPath(path: string): void;
  clearSynced(): void;
  paint(): void;
  writeSynced(yaml: string, path?: string): Promise<void>;
  writeReviewed(files: readonly { path: string; yaml: string }[]): Promise<boolean>;
  writeWorkspace(path: string, yaml: string): Promise<boolean>;
  refreshAuthoringMap(): Promise<void>;
  openBlueprintEditor(): Promise<void>;
  openWorkspaceSource(workspaceRoot: string | undefined, filepath: string): Promise<boolean>;
  postOpenSourceResult(requestId: string, opened: boolean): void;
  applyMapChrome(): void;
}
