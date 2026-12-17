import { describe, expect, it } from 'vitest';
import { getWorkspaceSurfacePolicy, resolveWorkspaceHost } from './workspaceSurfacePolicy';

describe('workspaceSurfacePolicy', () => {
  it('resolves the workspace host from the extension preview flag', () => {
    expect(resolveWorkspaceHost(false)).toBe('app');
    expect(resolveWorkspaceHost(true)).toBe('extension');
  });

  it('enables full editing, collaboration, ChaosLens, and header in the web app', () => {
    expect(getWorkspaceSurfacePolicy('app')).toEqual({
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
    });
  });

  it('enforces read-only preview and hides editing, properties, collab, ChaosLens, Resilience, and file pickers in the extension', () => {
    expect(getWorkspaceSurfacePolicy('extension')).toEqual({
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
    });
  });
});
