/**
 * Driving/Driven Ports for the ArchLens application core.
 * Interfaces defined here separate pure domain/application logic
 * from concrete external adapters (like DOM elements or local filesystem IO).
 */

import type { LoggerPort } from '@archlens/core/logging';
export type { LoggerPort } from '@archlens/core/logging';
export { noopLogger } from '@archlens/core/logging';

/**
 * Driven Outbound Port for local file operations.
 */
/** Bytes written by saveSchema (re-read after File System Access, or the download payload). */
export type SavedSchemaFile = {
  fileName: string;
  content: string;
};

export interface FileSystemPort {
  saveSchema(yamlContent: string, fileName: string): Promise<SavedSchemaFile | null>;
  loadSchema(): Promise<string | null>;
}

/**
 * Driven Outbound Port for multi-file workspace operations.
 */
export interface WorkspacePort {
  selectDirectory(): Promise<boolean>;
  readFile(relativePath: string): Promise<string>;
  writeFile(relativePath: string, content: string): Promise<boolean>;
  getDirectoryName(): string;
  hasPermission(): Promise<boolean>;
  readDirectoryFiles(): Promise<Array<{ name: string; content: string }>>;
}

/**
 * Safe default noop filesystem implementation.
 */
export const noopFileSystem: FileSystemPort = {
  saveSchema: async () => null,
  loadSchema: async () => null,
};

/**
 * Safe default noop workspace implementation.
 */
export const noopWorkspace: WorkspacePort = {
  selectDirectory: async () => false,
  readFile: async () => '',
  writeFile: async () => false,
  getDirectoryName: () => '',
  hasPermission: async () => false,
  readDirectoryFiles: async () => [],
};

/** Engine ids selectable in ArchLens Canvas layout prototype. */
export type LayoutEngineId = 'dagre' | 'elk' | 'd3-hierarchy';

export type LayoutPosition = { x: number; y: number };

export type LayoutNodeInput = {
  id: string;
  width: number;
  height: number;
};

export type LayoutEdgeInput = {
  id: string;
  source: string;
  target: string;
  /** Optional edge caption; dagre uses estimated size to separate parallel edges. */
  label?: string;
};

/**
 * Driven outbound port for a single graph layout algorithm.
 * Adapters wrap dagre / ELK / d3-hierarchy (or fakes in tests).
 */
export interface LayoutEnginePort {
  computeLayout(
    nodes: LayoutNodeInput[],
    edges: LayoutEdgeInput[]
  ): Promise<Map<string, LayoutPosition>>;
}

/**
 * Registry of layout engines available to the application use-case.
 */
export interface LayoutRegistryPort {
  get(engine: LayoutEngineId): LayoutEnginePort | undefined;
}

export const noopLayoutRegistry: LayoutRegistryPort = {
  get: () => undefined,
};

/**
 * Driven outbound port for runtime network connectivity belief
 * (`navigator.onLine` / online-offline events in the browser).
 * Not a guarantee of reachability - only what the host reports.
 */
export interface NetworkStatusPort {
  isOnline(): boolean;
  /** Subscribe to connectivity changes; returns unsubscribe. */
  subscribe(listener: (online: boolean) => void): () => void;
}

/** Safe default: always online, no subscriptions (tests / SSR). */
export const alwaysOnlineNetworkStatus: NetworkStatusPort = {
  isOnline: () => true,
  subscribe: () => () => {},
};

/** Persisted draft node row (working / baseline IndexedDB shape). */
export type WorkingCopyNode = import('@archlens/core').SchemaDiffNode & {
  id: string;
  systemId: string;
  containerId?: string;
};

export type WorkingCopyDependency = import('@archlens/core').SchemaDiffDependency;

export type SchemaDiff = {
  nodes: {
    added: WorkingCopyNode[];
    modified: { original: WorkingCopyNode; current: WorkingCopyNode }[];
    deleted: WorkingCopyNode[];
  };
  dependencies: {
    added: WorkingCopyDependency[];
    deleted: WorkingCopyDependency[];
  };
  sourceChanged?: boolean;
};

export type SaveWorkingCopyArgs = {
  filePath: string;
  schema: import('@archlens/core').SystemSchema;
  systemId: string;
  nodeRefMap: Record<string, string>;
};

export type LoadWorkingCopyArgs = {
  filePath: string;
  systemName?: string;
  systemVersion?: string;
  systemLevel?: string;
  systemEntityRef?: string;
};

/**
 * Driven outbound port for IndexedDB working-copy / baseline persistence and diffs.
 */
export interface WorkingCopyPort {
  saveBaselineSchema(args: SaveWorkingCopyArgs): Promise<void>;
  saveWorkingSchema(args: SaveWorkingCopyArgs): Promise<void>;
  computeSchemaDiff(filePath: string): Promise<SchemaDiff>;
  revertWorkingSchema(args: LoadWorkingCopyArgs): Promise<import('@archlens/core').SystemSchema>;
  pathHasStoredData(filePath: string): Promise<boolean>;
  loadWorkingSchema(
    args: LoadWorkingCopyArgs
  ): Promise<import('@archlens/core').SystemSchema | null>;
  /** Purge all IndexedDB working/baseline drafts (admin clear workspace). */
  clearAllDrafts(): Promise<void>;
}

export const noopWorkingCopy: WorkingCopyPort = {
  saveBaselineSchema: async () => {},
  saveWorkingSchema: async () => {},
  computeSchemaDiff: async () => ({
    nodes: { added: [], modified: [], deleted: [] },
    dependencies: { added: [], deleted: [] },
  }),
  revertWorkingSchema: async args => ({
    name: args.systemName || 'Restored Schema',
    version: args.systemVersion || '1.0.0',
    level: (args.systemLevel as import('@archlens/core').C4Level) || 'container',
    entityRef: args.systemEntityRef,
    nodes: [],
    dependencies: [],
  }),
  pathHasStoredData: async () => false,
  loadWorkingSchema: async () => null,
  clearAllDrafts: async () => {},
};

/** A named person in the room, including the local user. */
export type CollabParticipant = {
  clientId: number;
  name: string;
  color: string;
  isLocal: boolean;
  /** Present on the local participant. Stable across refresh. */
  authorKey?: string;
  /** Diagram path this person has open, when the room holds more than one file. */
  diagramPath?: string;
};

/** Remote pointer in flow coordinates. Local cursor is never included. */
export type CollabPeerCursor = {
  clientId: number;
  name: string;
  color: string;
  x: number;
  y: number;
};

/** Ephemeral room presence. `connectedCount` includes the local user. */
export type CollabPresence = {
  connectedCount: number;
  cursors: CollabPeerCursor[];
  participants: CollabParticipant[];
};

export type { NodeComment } from '@archlens/core';

export type AddCollabCommentInput = {
  nodeEntityRef: string;
  body: string;
};

export const EMPTY_COLLAB_PRESENCE: CollabPresence = {
  connectedCount: 0,
  cursors: [],
  participants: [],
};

export type CollabDiagramSeed = {
  path: string;
  schema: import('@archlens/core').SystemSchema;
};

/** Diagrams currently held in the room, independent of which one is on the canvas. */
export type CollabWorkspaceUpdate = {
  activePath: string | null;
  diagrams: CollabDiagramSeed[];
};

/**
 * Driven outbound port for an optional realtime collaboration session.
 * Implementations must not leak CRDT types into the application store.
 */
export interface CollabSessionPort {
  join(args: {
    roomId: string;
    seedSchema: import('@archlens/core').SystemSchema;
    /** Every diagram to publish. Omit for a single-diagram room (`seedSchema`). */
    seedDiagrams?: CollabDiagramSeed[];
    /** File the local user has open. */
    activePath?: string;
    displayName: string;
    onSchema: (schema: import('@archlens/core').SystemSchema) => void;
    /** Active diagram in a workspace room, including the path it belongs to. */
    onDiagram?: (path: string, schema: import('@archlens/core').SystemSchema) => void;
    onWorkspace?: (update: CollabWorkspaceUpdate) => void;
    onPresence: (presence: CollabPresence) => void;
    onComments?: (comments: import('@archlens/core').NodeComment[]) => void;
    /**
     * Comments already stored for the active diagram. Missing ids are inserted
     * into that diagram after remote state is known. Existing ids are left
     * alone, and ids deleted in this room are not inserted again.
     */
    seedComments?: import('@archlens/core').NodeComment[];
    credentials?: {
      hostToken?: string;
      secret?: string;
      claim?: {
        access: 'open' | 'secret';
        secret?: string;
        expiresAtMs?: number;
      };
    };
    onRoomControl?: (event: 'admitted' | 'need-secret' | 'denied' | 'ended' | 'unclaimed') => void;
  }): Promise<void>;
  /** Apply a local schema mutation to the open diagram. No-op when not in a room. */
  pushSchema(schema: import('@archlens/core').SystemSchema): void;
  /**
   * Show another diagram in this same room.
   * Returns false when the session cannot show that file.
   */
  focusDiagram(path: string, seedSchema?: import('@archlens/core').SystemSchema): boolean;
  /** Publish the local pointer in flow coordinates, or hide it. */
  setCursor(position: { x: number; y: number } | null): void;
  /** Update the local display name while a room is active. */
  setDisplayName(name: string): void;
  /** Host-only: revoke the live room. No-op when not the host. */
  endRoom(hostToken: string | null): void;
  /** Session-side node comment. No-op when not in a room. */
  addComment(input: AddCollabCommentInput): void;
  resolveComment(id: string): void;
  deleteComment(id: string): void;
  /**
   * Insert comments the open diagram does not already have.
   * No-op when the session is not active. Does not overwrite an existing id
   * or restore one this room has deleted.
   */
  seedComments(comments: readonly import('@archlens/core').NodeComment[]): void;
  leave(): void;
  isActive(): boolean;
  roomId(): string | null;
  /** Stable author key stored in localStorage; available even outside a room. */
  localAuthorKey(): string | null;
}

export const noopCollabSession: CollabSessionPort = {
  join: async () => {},
  pushSchema: () => {},
  focusDiagram: () => false,
  setCursor: () => {},
  setDisplayName: () => {},
  endRoom: () => {},
  addComment: () => {},
  resolveComment: () => {},
  deleteComment: () => {},
  seedComments: () => {},
  leave: () => {},
  isActive: () => false,
  roomId: () => null,
  localAuthorKey: () => null,
};

/** Opaque canvas graph change payloads (React Flow NodeChange / EdgeChange at the adapter). */
export type CanvasNodeChange = { type: string; id?: string; [key: string]: unknown };
export type CanvasEdgeChange = { type: string; id?: string; [key: string]: unknown };

export type CanvasConnection = {
  source: string | null;
  target: string | null;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

/**
 * Driven port for applying UI-framework graph change lists to canvas nodes/edges.
 * Keeps @xyflow/react out of the application store.
 */
export interface GraphChangePort {
  applyNodeChanges<TNode>(changes: CanvasNodeChange[], nodes: TNode[]): TNode[];
  applyEdgeChanges<TEdge>(changes: CanvasEdgeChange[], edges: TEdge[]): TEdge[];
}

export const noopGraphChange: GraphChangePort = {
  applyNodeChanges: (_changes, nodes) => nodes,
  applyEdgeChanges: (_changes, edges) => edges,
};

/** Driven port for ChaosLens WASM (or other) simulation engines. */
export type ResilienceEngineRequest = import('@archlens/core/resilience').WasmSimulationRequest;
export type ResilienceEngineResult = import('@archlens/core/resilience').WasmSimulationResult;

export interface ResilienceEnginePort {
  runSimulation(
    request: ResilienceEngineRequest,
    logger?: LoggerPort
  ): Promise<ResilienceEngineResult | null>;
}

export const noopResilienceEngine: ResilienceEnginePort = {
  runSimulation: async () => null,
};
