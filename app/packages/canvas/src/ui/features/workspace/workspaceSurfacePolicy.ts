export type WorkspaceHostKind = 'app' | 'extension';

export interface WorkspaceSurfacePolicy {
  readonly host: WorkspaceHostKind;
  readonly readOnly: boolean;
  readonly showSiteHeader: boolean;
  readonly showReadOnlyBanner: boolean;
  readonly showPropertiesPanel: boolean;
  readonly showCollabFeatures: boolean;
  readonly showChaosLens: boolean;
  readonly showResilienceLens: boolean;
  readonly showDiagramEditing: boolean;
  readonly nodesDraggable: boolean;
  readonly showLocalFileActions: boolean;
  readonly showFullExplorer: boolean;
  readonly showTraceLensPanel: boolean;
  readonly layoutEveryLoad: boolean;
}

const POLICIES: Record<WorkspaceHostKind, WorkspaceSurfacePolicy> = {
  app: {
    host: 'app',
    readOnly: false,
    showSiteHeader: true,
    showReadOnlyBanner: false,
    showPropertiesPanel: true,
    showCollabFeatures: true,
    showChaosLens: true,
    showResilienceLens: true,
    showDiagramEditing: true,
    nodesDraggable: true,
    showLocalFileActions: true,
    showFullExplorer: true,
    showTraceLensPanel: true,
    layoutEveryLoad: false,
  },
  extension: {
    host: 'extension',
    readOnly: true,
    showSiteHeader: false,
    showReadOnlyBanner: true,
    showPropertiesPanel: false,
    showCollabFeatures: false,
    showChaosLens: false,
    showResilienceLens: false,
    showDiagramEditing: false,
    nodesDraggable: true,
    showLocalFileActions: false,
    showFullExplorer: false,
    showTraceLensPanel: false,
    layoutEveryLoad: false,
  },
};

export function resolveWorkspaceHost(isExtensionPreview: boolean): WorkspaceHostKind {
  return isExtensionPreview ? 'extension' : 'app';
}

export function getWorkspaceSurfacePolicy(host: WorkspaceHostKind): WorkspaceSurfacePolicy {
  return POLICIES[host];
}
