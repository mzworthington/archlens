export type WorkspaceHostKind = 'app' | 'extension';

export interface WorkspaceSurfacePolicy {
  readonly host: WorkspaceHostKind;
  readonly readOnly: boolean;
  readonly showSiteHeader: boolean;
  readonly showPropertiesPanel: boolean;
  readonly showCollabFeatures: boolean;
  readonly showChaosLens: boolean;
  readonly showResilienceLens: boolean;
  readonly showDiagramEditing: boolean;
  readonly showCreateZoom: boolean;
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
    showPropertiesPanel: true,
    showCollabFeatures: true,
    showChaosLens: true,
    showResilienceLens: true,
    showDiagramEditing: true,
    showCreateZoom: true,
    nodesDraggable: true,
    showLocalFileActions: true,
    showFullExplorer: true,
    showTraceLensPanel: true,
    layoutEveryLoad: false,
  },
  extension: {
    host: 'extension',
    readOnly: false,
    showSiteHeader: false,
    showPropertiesPanel: true,
    showCollabFeatures: false,
    showChaosLens: false,
    showResilienceLens: false,
    showDiagramEditing: true,
    showCreateZoom: true,
    nodesDraggable: true,
    showLocalFileActions: true,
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
