import type {
  LayoutEdgeInput,
  LayoutEngineId,
  LayoutNodeInput,
  LayoutPosition,
  LayoutRegistryPort,
} from '../../core';
import { NODE_SIZE } from './constants';
import { layoutAsGrid, shouldUseGrid } from './gridFallback';

export type ClientLayoutNode = {
  id: string;
  measured?: { width?: number; height?: number };
  width?: number;
  height?: number;
};

export type ClientLayoutEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
};

export type ClientLayoutOptions = {
  /** Positions already on the diagram. Kept when the engine fails and they are spread out. */
  keep?: ReadonlyMap<string, LayoutPosition>;
  /** Run the selected engine even on sparse graphs (e.g. explicit toolbar layout switch). */
  forceEngine?: boolean;
};

const KEPT_LAYOUT_SPREAD = 48;

function keptSpread(
  nodes: LayoutNodeInput[],
  keep: ReadonlyMap<string, LayoutPosition> | undefined
) {
  if (!keep || nodes.length === 0) return undefined;
  const points: LayoutPosition[] = [];
  for (const node of nodes) {
    const pos = keep.get(node.id);
    if (!pos) return undefined;
    points.push(pos);
  }
  if (points.length < 2) return keep;
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  if (width < KEPT_LAYOUT_SPREAD && height < KEPT_LAYOUT_SPREAD) return undefined;
  return keep;
}

/**
 * Application use-case: normalize sizes, apply sparse-graph grid policy, then
 * delegate to the selected layout engine port. No library imports.
 */
export async function computeClientLayout(
  engine: LayoutEngineId,
  nodes: ClientLayoutNode[],
  edges: ClientLayoutEdge[],
  registry: LayoutRegistryPort,
  options: ClientLayoutOptions = {}
): Promise<ReadonlyMap<string, LayoutPosition>> {
  const layoutNodes: LayoutNodeInput[] = nodes.map(n => ({
    id: n.id,
    width: n.measured?.width ?? n.width ?? NODE_SIZE.width,
    height: n.measured?.height ?? n.height ?? NODE_SIZE.height,
  }));

  const layoutEdges: LayoutEdgeInput[] = edges.map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    ...(e.label ? { label: e.label } : {}),
  }));

  const nodeIds = new Set(layoutNodes.map(n => n.id));
  const usableEdges = layoutEdges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target));

  const keep = keptSpread(layoutNodes, options.keep);

  if (!options.forceEngine && shouldUseGrid(layoutNodes.length, usableEdges.length)) {
    return keep ?? layoutAsGrid(layoutNodes);
  }

  const port = registry.get(engine);
  if (!port) {
    return keep ?? layoutAsGrid(layoutNodes);
  }

  try {
    return await port.computeLayout(layoutNodes, usableEdges);
  } catch {
    return keep ?? layoutAsGrid(layoutNodes);
  }
}
