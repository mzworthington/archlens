import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Router } from 'wouter';
import { buildWorkspaceCatalog, parseSchemaFromYaml } from '@archlens/core';
import {
  getCollabPrefillDisplayName,
  setCollabDisplayName,
} from '../application/collab/collabDisplayName';
import { workspaceEntityRefFromPath } from '../application/navigation/workspaceUrl';
import { useBlueprintStore } from '../application/store/store';
import { TraceLensSidePanelContent } from '../ui/features/tracelens/TraceLensSidePanelContent';
import { ExtensionPreviewProvider } from '../ui/features/workspace/extensionPreview';
import { WorkspacePage } from '../ui/features/workspace/WorkspacePage';

type PreviewBlueprint = { name: string; content: string };

type WebviewHost = {
  postMessage: (message: unknown) => void;
};

function isTrustedWebviewOrigin(origin: string): boolean {
  if (origin === window.location.origin || origin === '' || origin === 'null') return true;
  if (origin.startsWith('vscode-')) return true;
  try {
    return new URL(origin).hostname.endsWith('.vscode-cdn.net');
  } catch {
    return false;
  }
}

type DisplayFlags = {
  showTests: boolean;
  showUpstreamExternals: boolean;
  showDownstreamExternals: boolean;
  dependencyViewMode: 'full' | 'focus' | 'focus-externals';
  showHotspotHeatmap: boolean;
  showCoupling: boolean;
  showCouplingSchemaDeps: boolean;
};

function displayFlags(state: ReturnType<typeof useBlueprintStore.getState>): DisplayFlags {
  return {
    showTests: state.showTests,
    showUpstreamExternals: state.showUpstreamExternals,
    showDownstreamExternals: state.showDownstreamExternals,
    dependencyViewMode: state.dependencyViewMode,
    showHotspotHeatmap: state.showHotspotHeatmap,
    showCoupling: state.showCoupling,
    showCouplingSchemaDeps: state.showCouplingSchemaDeps,
  };
}

function sameDisplay(left: DisplayFlags, right: DisplayFlags): boolean {
  return (
    left.showTests === right.showTests &&
    left.showUpstreamExternals === right.showUpstreamExternals &&
    left.showDownstreamExternals === right.showDownstreamExternals &&
    left.dependencyViewMode === right.dependencyViewMode &&
    left.showHotspotHeatmap === right.showHotspotHeatmap &&
    left.showCoupling === right.showCoupling &&
    left.showCouplingSchemaDeps === right.showCouplingSchemaDeps
  );
}

function isDependencyViewMode(value: unknown): value is DisplayFlags['dependencyViewMode'] {
  return value === 'full' || value === 'focus' || value === 'focus-externals';
}

function applyPreviewTheme(theme: string): void {
  const mode =
    theme === 'dark' || theme === 'blueprint' ? 'dark' : theme === 'system' ? 'system' : 'light';
  const host = window as Window & { archlensThemeMode?: string };
  host.archlensThemeMode = mode;
  const followsSystem =
    mode === 'system' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = mode === 'dark' || followsSystem ? 'blueprint' : 'light';
}

type ParsedCatalogEntry = {
  path: string;
  name: string;
  schema: ReturnType<typeof parseSchemaFromYaml>;
  content: string;
};

function matchCatalogEntry(
  schema: ReturnType<typeof parseSchemaFromYaml>,
  yaml: string,
  catalogSources: readonly ParsedCatalogEntry[]
): ParsedCatalogEntry | undefined {
  const matches = catalogSources.filter(
    file => file.schema.entityRef === schema.entityRef && file.schema.level === schema.level
  );
  const sameContent = matches.find(file => file.content === yaml);
  if (sameContent) return sameContent;
  const nested = matches.find(file => file.path.includes('/'));
  return nested ?? matches[0];
}

const PREVIEW_AUTHOR_STORAGE_KEY = 'archlens.preview.authorKey';
let fallbackPreviewAuthorKey: string | undefined;

function createPreviewNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function getPreviewAuthorKey(): string {
  const createKey = () => createPreviewNonce();
  try {
    const existing = window.localStorage.getItem(PREVIEW_AUTHOR_STORAGE_KEY);
    if (existing) return existing;
    const created = createKey();
    window.localStorage.setItem(PREVIEW_AUTHOR_STORAGE_KEY, created);
    return created;
  } catch {
    fallbackPreviewAuthorKey ??= createKey();
    return fallbackPreviewAuthorKey;
  }
}

function normalizePreviewPath(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}

function extensionHost(): WebviewHost | undefined {
  const host = window as Window & {
    acquireVsCodeApi?: () => WebviewHost;
    archlensVscode?: WebviewHost;
  };
  if (!host.archlensVscode && host.acquireVsCodeApi) {
    host.archlensVscode = host.acquireVsCodeApi();
  }
  return host.archlensVscode;
}

/** Double-click in the panel asks the extension to open that diagram. */
function previewNavigate(path: string): void {
  const entityRef = workspaceEntityRefFromPath(path);
  if (!entityRef) return;
  extensionHost()?.postMessage({ type: 'drill', entityRef });
}

/** Stay off `/workspace` so the site's demo bootstrap leaves this blueprint in place. */
function previewLocation(): [string, (path: string) => void] {
  return ['/preview', previewNavigate];
}

const BUSY_CURSOR_STYLE_ID = 'archlens-busy-cursor';

function ensureBusyCursorStyle(): void {
  if (document.getElementById(BUSY_CURSOR_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = BUSY_CURSOR_STYLE_ID;
  // `progress` draws as the normal arrow on macOS. `wait` is the spinning cursor,
  // and it has to beat per-control `cursor: pointer` rules.
  style.textContent = 'html.archlens-busy, html.archlens-busy * { cursor: wait !important; }';
  document.head.appendChild(style);
}

function useMapBusyCursor(hostBusy: boolean): void {
  const isLoading = useBlueprintStore(s => Boolean(s.isLoading));
  useEffect(() => {
    const root = document.documentElement;
    const busy = isLoading || hostBusy;
    ensureBusyCursorStyle();
    root.classList.toggle('archlens-busy', busy);
    if (busy) root.style.setProperty('cursor', 'wait', 'important');
    else root.style.removeProperty('cursor');
    return () => {
      root.classList.remove('archlens-busy');
      root.style.removeProperty('cursor');
    };
  }, [hostBusy, isLoading]);
}

/** The architecture map is the workspace page, loaded from one blueprint. */
export function CanvasPreview({
  yaml: initialYaml,
  hotspots: initialHotspots = false,
  blueprints: initialBlueprints = [],
  surface = 'map',
  authoring: initialAuthoring = false,
  authorName,
}: {
  yaml: string;
  hotspots?: boolean;
  blueprints?: readonly PreviewBlueprint[];
  surface?: 'map' | 'tracelens' | 'display';
  authoring?: boolean;
  authorName?: string;
}) {
  const [authoring, setAuthoring] = useState(initialAuthoring);
  const [hostBusy, setHostBusy] = useState(false);
  useMapBusyCursor(hostBusy);
  useEffect(() => {
    if (surface === 'map') return;
    document.documentElement.dataset.theme = 'ide';
  }, [surface]);
  const [yaml, setYaml] = useState(initialYaml);
  const [hotspots, setHotspots] = useState(initialHotspots);
  const [blueprints, setBlueprints] = useState<readonly PreviewBlueprint[]>(initialBlueprints);
  const pendingOpenSource = useRef(new Map<string, (opened: boolean) => void>());
  const pendingFocusEntityRef = useRef<string | null>(null);
  const seenRef = useRef<string | null>(null);
  const blueprintsRef = useRef<readonly PreviewBlueprint[]>(initialBlueprints);
  const writtenFilesRef = useRef(new Map<string, string>());
  blueprintsRef.current = blueprints;

  useEffect(() => {
    useBlueprintStore.setState({
      showCoupling: true,
      showCouplingSchemaDeps: true,
    });
  }, []);

  const catalogSources = useMemo<ParsedCatalogEntry[]>(
    () =>
      blueprints.flatMap(file => {
        try {
          const schema = parseSchemaFromYaml(file.content);
          return [
            {
              path: file.name,
              name: schema.name || file.name,
              schema,
              content: file.content,
            },
          ];
        } catch {
          return [];
        }
      }),
    [blueprints]
  );

  useEffect(() => {
    let activeSchema: ReturnType<typeof parseSchemaFromYaml> | undefined;
    let matchedEntry: ParsedCatalogEntry | undefined;
    try {
      activeSchema = parseSchemaFromYaml(yaml);
      matchedEntry = matchCatalogEntry(activeSchema, yaml, catalogSources);
    } catch {
      activeSchema = undefined;
    }
    const openPath = authoring ? matchedEntry?.path : undefined;

    const active = matchedEntry
      ? [matchedEntry]
      : activeSchema
        ? [{ path: 'active.yaml', name: activeSchema.name || 'active', schema: activeSchema }]
        : [];
    const catalogFiles =
      active[0] &&
      !catalogSources.some(
        file =>
          file.schema.entityRef === active[0]?.schema.entityRef &&
          file.schema.level === active[0]?.schema.level
      )
        ? [...catalogSources, active[0]]
        : catalogSources;

    useBlueprintStore.setState({
      loadedSystems: authoring
        ? catalogFiles.map(file => ({
            path: file.path,
            name: file.name,
            schema: file.schema,
          }))
        : active.map(file => ({
            path: file.path,
            name: file.name,
            schema: file.schema,
          })),
      workspaceCatalog: buildWorkspaceCatalog(
        catalogFiles.map(file => ({ path: file.path, schema: file.schema }))
      ),
      currentFilePath: openPath ?? '',
    });

    if (seenRef.current !== yaml) {
      const firstAuthoringPaint = seenRef.current === null;
      seenRef.current = yaml;
      useBlueprintStore.setState({
        isStartupOpen: false,
        isWorkspaceOpen: true,
        lastError: null,
        currentFilePath: openPath ?? '',
        ...(authoring && firstAuthoringPaint
          ? {
              leftCollapsed: false,
              activeLeftPanel: 'codeViewer' as const,
              rightCollapsed: false,
              rightPanelTab: 'catalog' as const,
            }
          : {}),
      });
      if (activeSchema) {
        useBlueprintStore.getState().initSchema(activeSchema);
      } else {
        useBlueprintStore.getState().importYaml(yaml);
      }
      if (pendingFocusEntityRef.current) {
        const target = pendingFocusEntityRef.current;
        pendingFocusEntityRef.current = null;
        useBlueprintStore.getState().selectNode(target);
        useBlueprintStore.getState().requestFocusNode(target);
      }
    }
  }, [yaml, catalogSources, authoring]);

  useEffect(() => {
    if (!authoring || !authorName) return;
    if (!getCollabPrefillDisplayName()) {
      setCollabDisplayName(authorName);
    }
  }, [authoring, authorName]);

  useEffect(() => {
    if (!authoring) return;
    const previousWorkspace = useBlueprintStore.getState().workspacePort;
    const previousCollab = useBlueprintStore.getState().collabSessionPort;
    const needsAuthorKey = previousCollab.localAuthorKey() === null;
    useBlueprintStore.setState({
      workspacePort: {
        ...previousWorkspace,
        readFile: async filePath => {
          const normalized = normalizePreviewPath(filePath);
          const written = writtenFilesRef.current.get(normalized);
          if (written !== undefined) return written;
          const match = blueprintsRef.current.find(
            file => normalizePreviewPath(file.name) === normalized
          );
          if (match) return match.content;
          throw new Error(`File not found: ${filePath}`);
        },
        writeFile: async (filePath, content) => {
          writtenFilesRef.current.set(normalizePreviewPath(filePath), content);
          extensionHost()?.postMessage({ type: 'writeBlueprint', path: filePath, yaml: content });
          return true;
        },
      },
      ...(needsAuthorKey
        ? {
            collabSessionPort: {
              ...previousCollab,
              localAuthorKey: getPreviewAuthorKey,
            },
          }
        : {}),
    });
    return () => {
      useBlueprintStore.setState({
        workspacePort: previousWorkspace,
        ...(needsAuthorKey ? { collabSessionPort: previousCollab } : {}),
      });
    };
  }, [authoring]);

  useEffect(() => {
    if (!authoring || !authorName) return;
    if (!getCollabPrefillDisplayName()) {
      setCollabDisplayName(authorName);
    }
  }, [authoring, authorName]);

  useEffect(() => {
    if (!authoring) return;
    let openPath: string | undefined;
    try {
      const activeSchema = parseSchemaFromYaml(yaml);
      openPath = matchCatalogEntry(activeSchema, yaml, catalogSources)?.path;
    } catch {
      openPath = undefined;
    }
    if (!openPath) return;
    void useBlueprintStore.getState().loadPersistedComments(openPath);
  }, [yaml, catalogSources, blueprints, authoring]);

  useEffect(() => {
    if (!authoring || surface !== 'map') return;
    let previous = useBlueprintStore.getState().yamlCode;
    return useBlueprintStore.subscribe(state => {
      if (state.yamlCode === previous) return;
      previous = state.yamlCode;
      if (state.yamlCode.trim().length === 0) return;
      extensionHost()?.postMessage({
        type: 'sync',
        yaml: state.yamlCode,
        ...(state.currentFilePath ? { path: state.currentFilePath } : {}),
      });
    });
  }, [authoring, surface]);

  const openWorkspaceSource = useCallback((filepath: string): Promise<boolean> => {
    const host = extensionHost();
    if (!host) return Promise.resolve(false);
    const requestId = createPreviewNonce();
    return new Promise(resolve => {
      const timer = window.setTimeout(() => {
        pendingOpenSource.current.delete(requestId);
        resolve(false);
      }, 600);
      pendingOpenSource.current.set(requestId, opened => {
        window.clearTimeout(timer);
        resolve(opened);
      });
      host.postMessage({ type: 'openSource', requestId, filepath });
    });
  }, []);

  useEffect(() => {
    if (surface !== 'display') return;
    let previous = displayFlags(useBlueprintStore.getState());
    return useBlueprintStore.subscribe(state => {
      const next = displayFlags(state);
      if (sameDisplay(next, previous)) return;
      previous = next;
      extensionHost()?.postMessage({ type: 'display', ...next });
    });
  }, [surface]);

  useEffect(() => {
    if (surface !== 'map') return;
    let previous = useBlueprintStore.getState().selectedNodeId;
    return useBlueprintStore.subscribe(state => {
      if (state.selectedNodeId === previous) return;
      previous = state.selectedNodeId;
      if (!state.selectedNodeId) {
        extensionHost()?.postMessage({ type: 'selection' });
        return;
      }
      const node = state.nodes.find(item => item.id === state.selectedNodeId);
      const entityRef = node?.data?.entityRef;
      if (typeof entityRef !== 'string' || entityRef.length === 0) return;
      extensionHost()?.postMessage({ type: 'selection', entityRef });
    });
  }, [surface]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => {
      const host = window as Window & { archlensThemeMode?: string };
      if (host.archlensThemeMode === 'system') applyPreviewTheme('system');
    };
    scheme.addEventListener('change', onScheme);
    return () => scheme.removeEventListener('change', onScheme);
  }, []);

  useEffect(() => {
    const pending = pendingOpenSource.current;
    extensionHost()?.postMessage({ type: 'ready' });
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedWebviewOrigin(event.origin)) return;
      const data = event.data as {
        type?: unknown;
        busy?: unknown;
        yaml?: unknown;
        hotspots?: unknown;
        blueprints?: unknown;
        focusEntityRef?: unknown;
        entityRef?: unknown;
        requestId?: unknown;
        opened?: unknown;
        theme?: unknown;
      } | null;
      if (!data) return;
      if (data.type === 'busy') {
        setHostBusy(data.busy === true);
        return;
      }
      if (data.type === 'theme' && typeof data.theme === 'string') {
        if (surface !== 'map') return;
        applyPreviewTheme(data.theme);
        return;
      }
      if (data.type === 'display') {
        const flags = data as {
          showTests?: unknown;
          showUpstreamExternals?: unknown;
          showDownstreamExternals?: unknown;
          dependencyViewMode?: unknown;
          showHotspotHeatmap?: unknown;
          showCoupling?: unknown;
          showCouplingSchemaDeps?: unknown;
        };
        const next: Partial<DisplayFlags> = {};
        if (typeof flags.showTests === 'boolean') next.showTests = flags.showTests;
        if (typeof flags.showUpstreamExternals === 'boolean') {
          next.showUpstreamExternals = flags.showUpstreamExternals;
        }
        if (typeof flags.showDownstreamExternals === 'boolean') {
          next.showDownstreamExternals = flags.showDownstreamExternals;
        }
        if (isDependencyViewMode(flags.dependencyViewMode)) {
          next.dependencyViewMode = flags.dependencyViewMode;
        }
        if (typeof flags.showHotspotHeatmap === 'boolean') {
          next.showHotspotHeatmap = flags.showHotspotHeatmap;
        }
        if (typeof flags.showCoupling === 'boolean') next.showCoupling = flags.showCoupling;
        if (typeof flags.showCouplingSchemaDeps === 'boolean') {
          next.showCouplingSchemaDeps = flags.showCouplingSchemaDeps;
        }
        useBlueprintStore.setState(next);
        return;
      }
      if (data.type === 'focusNode' && typeof data.entityRef === 'string' && data.entityRef) {
        const store = useBlueprintStore.getState();
        store.selectNode(data.entityRef);
        store.requestFocusNode(data.entityRef);
        store.requestFitView();
        return;
      }
      if (data.type === 'openSourceResult' && typeof data.requestId === 'string') {
        if (!pending.has(data.requestId)) return;
        const resolve = pending.get(data.requestId);
        pending.delete(data.requestId);
        if (typeof resolve === 'function') {
          resolve(data.opened === true);
        }
        return;
      }
      if (data.type !== 'show' || typeof data.yaml !== 'string') return;
      setHostBusy(false);
      const focusRef =
        typeof data.focusEntityRef === 'string' && data.focusEntityRef.length > 0
          ? data.focusEntityRef
          : null;
      if (focusRef) {
        if (seenRef.current === data.yaml) {
          const store = useBlueprintStore.getState();
          store.selectNode(focusRef);
          store.requestFocusNode(focusRef);
          store.requestFitView();
        } else {
          pendingFocusEntityRef.current = focusRef;
        }
      }
      setYaml(data.yaml);
      if (typeof data.hotspots === 'boolean') setHotspots(data.hotspots);
      if (Array.isArray(data.blueprints)) {
        const nextBlueprints = data.blueprints.filter(
          (item): item is PreviewBlueprint =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as { name?: unknown }).name === 'string' &&
            typeof (item as { content?: unknown }).content === 'string'
        );
        setBlueprints(nextBlueprints);
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      for (const resolve of pending.values()) resolve(false);
      pending.clear();
    };
  }, [surface]);
  const seenHotspots = useRef<boolean | null>(null);
  useEffect(() => {
    if (seenHotspots.current === null) {
      seenHotspots.current = hotspots;
      return;
    }
    if (seenHotspots.current === hotspots) return;
    seenHotspots.current = hotspots;
    useBlueprintStore.setState({ showHotspotHeatmap: hotspots });
  }, [hotspots]);
  return (
    <div className="h-screen w-screen">
      <Router hook={previewLocation}>
        <ExtensionPreviewProvider
          onOpenSource={openWorkspaceSource}
          onEditSchema={() => {
            setAuthoring(true);
            extensionHost()?.postMessage({ type: 'editSchema' });
            useBlueprintStore.setState({
              rightCollapsed: false,
              rightPanelTab: 'catalog',
            });
          }}
        >
          {previewSurface(surface)}
        </ExtensionPreviewProvider>
      </Router>
    </div>
  );
}

function previewSurface(surface: 'map' | 'tracelens' | 'display'): ReactNode {
  switch (surface) {
    case 'map':
      return <WorkspacePage />;
    case 'tracelens':
    case 'display':
      return (
        <div className="h-full overflow-auto bg-slate-950 text-slate-100">
          <TraceLensSidePanelContent panel={surface === 'display' ? 'display' : 'metrics'} />
        </div>
      );
    default: {
      const unknown: never = surface;
      return unknown;
    }
  }
}
