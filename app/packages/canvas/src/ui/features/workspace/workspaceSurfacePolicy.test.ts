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
    });
  });

  it('keeps the extension map editable and hides the read-only banner', () => {
    expect(getWorkspaceSurfacePolicy('extension')).toMatchObject({
      host: 'extension',
      readOnly: false,
      showPropertiesPanel: true,
      showDiagramEditing: true,
      showCreateZoom: true,
      showLocalFileActions: true,
    });
  });

  it('shows Schema authoring in the extension with the properties panel and keeps ChaosLens hidden', () => {
    expect(getWorkspaceSurfacePolicy('extension')).toMatchObject({
      host: 'extension',
      readOnly: false,
      showFullExplorer: false,
      showLocalFileActions: true,
      showChaosLens: false,
      showCollabFeatures: false,
      showPropertiesPanel: true,
      showDiagramEditing: true,
      showCreateZoom: true,
      showTraceLensPanel: false,
      nodesDraggable: true,
    });
  });
});
