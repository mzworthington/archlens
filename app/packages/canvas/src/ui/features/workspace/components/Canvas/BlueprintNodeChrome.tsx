/* eslint-disable react-refresh/only-export-components */
import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Code, GitBranch, ZoomIn } from 'lucide-react';
import {
  externalNodeBadgeLabel,
  type ExternalNodeKind,
  type SourceProvenance,
} from '@archlens/core';
import { GoToEntityButton } from '../GoToEntityButton';
import { ViewChildExternalsButton } from '../ViewChildExternalsButton';
import { useWorkspaceSurfacePolicy } from '../../extensionPreview';
import type { BlueprintNodeTypeConfig } from './blueprintNodeTypeConfigs';

/** Keeps edge endpoints mounted. The dot and drag target appear only while editing. */
export function useConnectionPortProps(): { className: string; isConnectable: boolean } {
  const { showDiagramEditing } = useWorkspaceSurfacePolicy();
  return {
    className: showDiagramEditing ? 'blueprint-port' : 'pointer-events-none',
    isConnectable: showDiagramEditing,
  };
}

export const BlueprintNodeHandles: React.FC = () => {
  const port = useConnectionPortProps();
  return (
    <>
      {/* Always mount every handle - edges keep layout handle ids; unmounting orphans paths. */}
      <Handle type="target" position={Position.Left} id="left-target" {...port} />
      <Handle type="source" position={Position.Right} id="right-source" {...port} />
      <Handle type="target" position={Position.Top} id="top-target" {...port} />
      <Handle type="source" position={Position.Top} id="top-source" {...port} />
      <Handle type="target" position={Position.Bottom} id="bottom-target" {...port} />
      <Handle type="source" position={Position.Bottom} id="bottom-source" {...port} />
      <Handle type="source" position={Position.Left} id="left-source" {...port} />
      <Handle type="target" position={Position.Right} id="right-target" {...port} />
    </>
  );
};

function zoomActionClass(liteCanvas: boolean): string {
  return liteCanvas
    ? 'flex items-center gap-1 bg-brand-500/10 border border-brand-500/30 hover:bg-brand-500/20 active:bg-brand-500/30 text-brand-400 p-1 rounded transition cursor-pointer z-10'
    : 'flex items-center gap-1 bg-brand-500/10 border border-brand-500/30 hover:bg-brand-500/20 active:bg-brand-500/30 text-brand-400 px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider uppercase transition cursor-pointer z-10 shrink-0';
}

type ZoomButtonProps = {
  name: string;
  liteCanvas: boolean;
  onZoom: (e: React.MouseEvent) => void;
};

export const BlueprintNodeZoomButton: React.FC<ZoomButtonProps> = ({
  name,
  liteCanvas,
  onZoom,
}) => {
  return (
    <button
      type="button"
      onClick={onZoom}
      className={zoomActionClass(liteCanvas)}
      title="Click to zoom inside"
      aria-label={`Zoom into ${name}`}
      data-testid="zoom-in-button"
    >
      <ZoomIn className="w-2.5 h-2.5" />
      {!liteCanvas ? <span>Zoom</span> : null}
    </button>
  );
};

type CreateZoomButtonProps = {
  name: string;
  liteCanvas: boolean;
  onCreateZoom: (e: React.MouseEvent) => void;
};

export const BlueprintNodeCreateZoomButton: React.FC<CreateZoomButtonProps> = ({
  name,
  liteCanvas,
  onCreateZoom,
}) => {
  return (
    <button
      type="button"
      onClick={onCreateZoom}
      className={zoomActionClass(liteCanvas)}
      title="Create a child diagram and open it"
      aria-label={`Create zoom into ${name}`}
      data-testid="create-zoom-button"
    >
      <ZoomIn className="w-2.5 h-2.5" />
      {!liteCanvas ? <span>Create zoom</span> : null}
    </button>
  );
};

type HeaderChromeProps = {
  config: BlueprintNodeTypeConfig;
  name: string;
  entityRef?: string;
  canZoom: boolean;
  canCreateZoom: boolean;
  childExternalsCount: number;
  showSourceCodeButton: boolean;
  sourceFilepath?: string;
  diagramSource?: SourceProvenance;
  isExternal?: boolean;
  isCouplingGhost?: boolean;
  hiddenExternalGhost?: boolean;
  isDependencyFocused?: boolean;
  couplingGhostPosition?: { x: number; y: number };
  onViewSource: (filepath: string, source?: SourceProvenance) => void;
  onToggleDependencies: (e: React.MouseEvent) => void;
  onMaterializeGhost?: (args: {
    entityRef?: string;
    filepath: string;
    position: { x: number; y: number };
  }) => void;
  onZoom: (e: React.MouseEvent) => void;
  onCreateZoom: (e: React.MouseEvent) => void;
};

/** Icon + action buttons row (hidden in lite canvas mode). */
export const BlueprintNodeHeaderChrome: React.FC<HeaderChromeProps> = ({
  config,
  name,
  entityRef,
  canZoom,
  canCreateZoom,
  childExternalsCount,
  showSourceCodeButton,
  sourceFilepath,
  diagramSource,
  isExternal,
  isCouplingGhost,
  hiddenExternalGhost,
  isDependencyFocused = false,
  couplingGhostPosition,
  onViewSource,
  onToggleDependencies,
  onMaterializeGhost,
  onZoom,
  onCreateZoom,
}) => {
  const Icon = config.icon;
  const zoomButton = canZoom ? (
    <BlueprintNodeZoomButton name={name} liteCanvas={false} onZoom={onZoom} />
  ) : canCreateZoom ? (
    <BlueprintNodeCreateZoomButton name={name} liteCanvas={false} onCreateZoom={onCreateZoom} />
  ) : null;
  const addGhostButton =
    isCouplingGhost && sourceFilepath && onMaterializeGhost ? (
      <button
        type="button"
        onClick={event => {
          event.stopPropagation();
          onMaterializeGhost({
            entityRef,
            filepath: sourceFilepath,
            position: couplingGhostPosition ?? { x: 0, y: 0 },
          });
        }}
        className="flex items-center gap-1 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider uppercase transition cursor-pointer z-10 shrink-0"
        title="Add this coupled file to the diagram"
        aria-label={`Add ${name} to diagram`}
        data-testid="add-coupling-ghost-button"
      >
        Add
      </button>
    ) : null;

  return (
    <div className="flex items-start justify-between gap-2">
      <div
        className="flex items-center justify-center p-2 rounded-lg border shrink-0"
        style={{
          color: config.color,
          backgroundColor: config.bg,
          borderColor: config.border,
        }}
      >
        <Icon className="w-5 h-5" />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1 min-w-0">
        {showSourceCodeButton && sourceFilepath ? (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              onViewSource(sourceFilepath, diagramSource);
            }}
            className="flex items-center gap-1 bg-accent/10 border border-accent/30 hover:bg-accent/20 active:bg-accent/30 text-accent px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider uppercase transition cursor-pointer z-10 shrink-0"
            title="View source code"
            aria-label="View source code"
            data-testid="view-source-button"
          >
            <Code className="w-2.5 h-2.5" />
            <span>Code</span>
          </button>
        ) : null}

        {isExternal && entityRef ? <GoToEntityButton entityRef={entityRef} /> : null}

        {canZoom && entityRef && childExternalsCount > 0 ? (
          <ViewChildExternalsButton
            parentEntityRef={entityRef}
            externalsCount={childExternalsCount}
            className="flex items-center gap-1 bg-cyan-500/10 border border-cyan-500/30 hover:bg-cyan-500/20 active:bg-cyan-500/30 text-cyan-300 px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider uppercase transition cursor-pointer z-10 shrink-0"
          />
        ) : null}

        {!isCouplingGhost && !hiddenExternalGhost ? (
          <button
            type="button"
            onClick={onToggleDependencies}
            aria-pressed={isDependencyFocused}
            className={`flex items-center gap-1 border px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wider uppercase transition cursor-pointer z-10 shrink-0 ${
              isDependencyFocused
                ? 'bg-brand-500/25 border-brand-400/70 hover:bg-brand-500/35 active:bg-brand-500/40 text-brand-200'
                : 'bg-brand-500/10 border-brand-500/30 hover:bg-brand-500/20 active:bg-brand-500/30 text-brand-400'
            }`}
            title={
              isDependencyFocused
                ? 'Show all dependencies on the canvas'
                : 'Show only dependencies for this node'
            }
            aria-label={
              isDependencyFocused
                ? `Show all dependencies from ${name}`
                : `Show only dependencies for ${name}`
            }
            data-testid="toggle-node-dependencies-button"
          >
            <GitBranch className="w-2.5 h-2.5" />
            <span>{isDependencyFocused ? 'All deps' : 'Deps'}</span>
          </button>
        ) : null}

        {zoomButton}
        {addGhostButton}
      </div>
    </div>
  );
};

type TitleProps = {
  name: string;
  id: string;
  entityRef?: string;
  liteCanvas: boolean;
  hiddenExternalGhost?: boolean;
  couplingGhost?: boolean;
  externalKind: ExternalNodeKind | null;
};

export const BlueprintNodeTitle: React.FC<TitleProps> = ({
  name,
  id,
  entityRef,
  liteCanvas,
  hiddenExternalGhost,
  couplingGhost,
  externalKind,
}) => (
  <div className={`${liteCanvas ? '' : 'mt-3'} min-w-0 overflow-hidden`}>
    <h4 className="font-semibold text-slate-100 truncate text-base leading-tight" title={name}>
      {name}
      {hiddenExternalGhost ? (
        <span className="text-[10px] text-cyan-300/90 font-normal ml-1.5">(Hidden)</span>
      ) : couplingGhost ? (
        <span className="text-[10px] text-amber-300/90 font-normal ml-1.5">(Coupled)</span>
      ) : externalKind ? (
        <span
          className={
            externalKind === 'third-party'
              ? 'text-[10px] text-amber-400/90 font-normal ml-1.5'
              : 'text-[10px] text-cyan-400/90 font-normal ml-1.5'
          }
        >
          {externalNodeBadgeLabel(externalKind)}
        </span>
      ) : null}
    </h4>
    <p
      className="text-xs text-slate-200 font-mono mt-1 truncate select-all"
      title={entityRef || id}
    >
      <span dir="rtl" className="block truncate">
        <bdi>{entityRef || id}</bdi>
      </span>
    </p>
  </div>
);

type ExternalSummaryHubProps = {
  band: 'callers' | 'targets';
  count: number;
  onClick: (e: React.MouseEvent) => void;
};

export const BlueprintNodeExternalSummaryHub: React.FC<ExternalSummaryHubProps> = ({
  band,
  count,
  onClick,
}) => {
  const port = useConnectionPortProps();
  const bandLabel = band === 'callers' ? 'External callers' : 'External targets';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={bandLabel}
      data-testid={`external-summary-hub-${band}`}
      className={`relative w-72 rounded-xl border border-dashed p-4 cursor-pointer transition-colors ${
        band === 'callers'
          ? 'border-sky-500/60 bg-sky-950/40 hover:border-sky-400'
          : 'border-cyan-500/60 bg-cyan-950/40 hover:border-cyan-400'
      }`}
    >
      <Handle type="target" position={Position.Top} id="top-target" {...port} />
      <Handle type="source" position={Position.Bottom} id="bottom-source" {...port} />
      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{bandLabel}</p>
      <h4 className="mt-1 text-2xl font-bold text-slate-100 tabular-nums">{count}</h4>
      <p className="mt-2 text-xs text-slate-400">Click to expand cross-diagram dependencies</p>
    </button>
  );
};
