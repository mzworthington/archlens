import type {
  SystemSchema,
  SystemNode,
  SystemDependency,
  NodeType,
  DependencyType,
  PropertyMap,
  C4Level,
  NodeForensics,
  NodeResilience,
  SourceProvenance,
} from '@archlens/core';
import { withNodePosition } from '@archlens/core';
import type { NodeSafeguards } from '@archlens/core/resilience';
import { fitGroupBounds, resolveGroupContentLayout } from '@archlens/core/layout';
import { getNodePosition } from '@archlens/core';
import { NODE_SIZE } from '../../layout/constants';
import { dependencyArrowMarker } from './edgeAnimation';
import type { CanvasEdgeMarker } from './edgeAnimation';

export function getAbsoluteNodePosition(
  node: BlueprintRFNode,
  nodeById: Map<string, BlueprintRFNode>
): { x: number; y: number } {
  let x = node.position.x;
  let y = node.position.y;
  let parentId = typeof node.parentId === 'string' ? node.parentId : undefined;
  while (parentId) {
    const parent = nodeById.get(parentId);
    if (!parent) break;
    x += parent.position.x;
    y += parent.position.y;
    parentId = typeof parent.parentId === 'string' ? parent.parentId : undefined;
  }
  return { x, y };
}

export type ComponentNodeData = {
  [key: string]: unknown;
  id: string;
  type: NodeType;
  name: string;
  external?: boolean;
  isTest?: boolean;
  properties: PropertyMap;
  entityRef?: string;
  /** Domain parent - may be diagram membership, not an on-canvas React Flow parent. */
  parentEntityRef?: string;
  forensics?: NodeForensics;
  resilience?: NodeResilience;
  /** Transient ChaosLens safeguard toggles for canvas badges (display-only). */
  resilienceSafeguards?: NodeSafeguards;
  couplingHighlight?: boolean;
  /** Transient dependency trace role when focus mode is active (display-only). */
  dependencyRole?: 'selected' | 'upstream' | 'downstream';
  /** Ephemeral coupling peer not yet on the diagram (display-only). */
  couplingGhost?: boolean;
  couplingGhostPosition?: { x: number; y: number };
  /** Ephemeral stand-in for a hidden cross-diagram external (display-only). */
  hiddenExternalGhost?: boolean;
  hiddenExternalGhostPosition?: { x: number; y: number };
  hiddenExternalSourceId?: string;
  refactorBoundaryHighlight?: boolean;
  hotspotHeat?: number;
  blastHeat?: number;
  integrityHeat?: number;
  isResilienceSpof?: boolean;
  isResilienceFaultTarget?: boolean;
  /** True while the blast-radius ripple wave is active on this node. */
  blastRipple?: boolean;
  /** True when outside the active ChaosLens simulation scope (display-only). */
  resilienceOutOfScope?: boolean;
  /** Ephemeral grouped external boundary (display-only). */
  externalSummaryHub?: boolean;
  externalSummaryBand?: 'callers' | 'targets';
  externalSummaryCount?: number;
};

/** Canvas node DTO - structurally compatible with React Flow Node. */
export type BlueprintRFNode = {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: ComponentNodeData;
  measured?: { width?: number; height?: number };
  selected?: boolean;
  dragging?: boolean;
  [key: string]: unknown;
};

export type ComponentEdgeData = {
  [key: string]: unknown;
  type: DependencyType;
  description: string;
  hiddenExternalGhost?: boolean;
};

/** Canvas edge DTO - structurally compatible with React Flow Edge. */
export type BlueprintRFEdge = {
  id: string;
  source: string;
  target: string;
  type?: string;
  animated?: boolean;
  markerEnd?: CanvasEdgeMarker | string;
  data?: ComponentEdgeData;
  label?: string;
  style?: Record<string, unknown>;
  labelStyle?: Record<string, unknown>;
  labelBgStyle?: Record<string, unknown>;
  labelBgPadding?: [number, number];
  labelBgBorderRadius?: number;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  [key: string]: unknown;
};

function parentDepth(node: SystemNode, nodes: SystemNode[]): number {
  let depth = 0;
  let current = node.parentEntityRef;
  const refs = new Set(nodes.map(n => n.entityRef));
  while (current && refs.has(current)) {
    depth += 1;
    const parent = nodes.find(n => n.entityRef === current);
    current = parent?.parentEntityRef;
  }
  return depth;
}

function buildComponentNodeData(n: SystemNode, ref: string): ComponentNodeData {
  return {
    id: ref,
    type: n.type,
    name: n.name,
    external: n.external,
    isTest: n.isTest,
    properties: n.properties || {},
    entityRef: ref,
    forensics: n.forensics,
    resilience: n.resilience,
    // Keep domain parent for YAML round-trip even when it is not an on-canvas group.
    ...(n.parentEntityRef ? { parentEntityRef: n.parentEntityRef } : {}),
  };
}

export function getNodeDimensions(node: BlueprintRFNode): { width: number; height: number } {
  const style = node.style as { width?: number; height?: number } | undefined;
  return {
    width: node.measured?.width ?? style?.width ?? NODE_SIZE.width,
    height: node.measured?.height ?? style?.height ?? NODE_SIZE.height,
  };
}

export function sortNodesForReactFlow(nodes: BlueprintRFNode[]): BlueprintRFNode[] {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const depth = (node: BlueprintRFNode): number => {
    let d = 0;
    let parentId = typeof node.parentId === 'string' ? node.parentId : undefined;
    while (parentId && byId.has(parentId)) {
      d += 1;
      const parent = byId.get(parentId)!;
      parentId = typeof parent.parentId === 'string' ? parent.parentId : undefined;
    }
    return d;
  };
  return [...nodes].sort((a, b) => depth(a) - depth(b) || a.id.localeCompare(b.id));
}

export const mapDomainNodesToRFNodes = (nodes: SystemNode[]): BlueprintRFNode[] => {
  const dedupedNodes: SystemNode[] = [];
  const seenRefs = new Set<string>();
  for (const node of nodes) {
    if (node.entityRef) {
      if (seenRefs.has(node.entityRef)) continue;
      seenRefs.add(node.entityRef);
    }
    dedupedNodes.push(node);
  }

  const onDiagramRefs = new Set(dedupedNodes.map(n => n.entityRef).filter(Boolean));
  const childrenByParent = new Map<string, SystemNode[]>();
  for (const node of dedupedNodes) {
    // Only treat parentEntityRef as a React Flow group when the parent is on this diagram.
    // IaC writers also stamp diagram membership (e.g. parentEntityRef: archlens/cloudflare)
    // which must not become parentId - that triggers xyflow "Parent node not found" warnings.
    if (!node.parentEntityRef || !onDiagramRefs.has(node.parentEntityRef)) continue;
    const list = childrenByParent.get(node.parentEntityRef) ?? [];
    list.push(node);
    childrenByParent.set(node.parentEntityRef, list);
  }

  const groupLayouts = new Map<string, ReturnType<typeof resolveGroupContentLayout>>();
  for (const [parentRef, children] of childrenByParent) {
    groupLayouts.set(parentRef, resolveGroupContentLayout(children));
  }

  const sorted = [...dedupedNodes].sort(
    (a, b) => parentDepth(a, dedupedNodes) - parentDepth(b, dedupedNodes)
  );
  const rfNodes: BlueprintRFNode[] = [];

  for (const node of sorted) {
    const ref = node.entityRef || `node-${crypto.randomUUID()}`;

    if (node.type === 'group') {
      const layout = groupLayouts.get(ref);
      const bounds = layout?.bounds ?? {
        width: fitGroupBounds([]).width,
        height: fitGroupBounds([]).height,
      };
      const nodePos = getNodePosition(node);
      rfNodes.push({
        id: ref,
        type: 'blueprintGroup',
        position: { x: nodePos?.x ?? 0, y: nodePos?.y ?? 0 },
        style: { width: bounds.width, height: bounds.height },
        width: bounds.width,
        height: bounds.height,
        zIndex: -1,
        data: buildComponentNodeData(node, ref),
      });
      continue;
    }

    const parentOnDiagram =
      node.parentEntityRef && onDiagramRefs.has(node.parentEntityRef)
        ? node.parentEntityRef
        : undefined;
    const parentLayout = parentOnDiagram ? groupLayouts.get(parentOnDiagram) : undefined;
    const childPos = parentLayout?.positionsByRef.get(ref);

    const nodePos = getNodePosition(node);
    rfNodes.push({
      id: ref,
      type: 'blueprintNode',
      position: childPos ?? { x: nodePos?.x ?? 0, y: nodePos?.y ?? 0 },
      initialWidth: NODE_SIZE.width,
      initialHeight: NODE_SIZE.height,
      ...(parentOnDiagram ? { parentId: parentOnDiagram } : {}),
      data: buildComponentNodeData(node, ref),
    });
  }

  return rfNodes;
};

export const mapDomainNodeToRFNode = (n: SystemNode): BlueprintRFNode => {
  const mapped = mapDomainNodesToRFNodes([n]);
  return mapped[0]!;
};

/** Relationship captions follow the active map tokens, same surface and ink as the cards. */
export const relationshipLabelChrome = {
  labelStyle: { fill: 'var(--color-ink)', fontSize: 10, fontWeight: 500 },
  labelBgStyle: {
    fill: 'var(--color-surface)',
    fillOpacity: 1,
    stroke: 'color-mix(in srgb, var(--color-ink) 14%, transparent)',
    strokeWidth: 1,
  },
  labelBgPadding: [6, 4] as [number, number],
  labelBgBorderRadius: 6,
};

export const mapDomainDepToRFEdge = (d: SystemDependency): BlueprintRFEdge => ({
  id: `edge-${d.from}-${d.to}`,
  source: d.from,
  target: d.to,
  type: 'default',
  animated: d.type === 'publish-subscribe',
  markerEnd: dependencyArrowMarker(),
  data: { type: d.type, description: d.description || '' },
  label: d.description || undefined,
  style: {
    strokeWidth: 2,
  },
  ...relationshipLabelChrome,
});

/** Map deps to RF edges, dropping duplicate from→to pairs (same React key). */
export const mapDomainDepsToRFEdges = (deps: SystemDependency[]): BlueprintRFEdge[] => {
  const seen = new Set<string>();
  const edges: BlueprintRFEdge[] = [];
  for (const dep of deps) {
    const edge = mapDomainDepToRFEdge(dep);
    if (seen.has(edge.id)) continue;
    seen.add(edge.id);
    edges.push(edge);
  }
  return edges;
};

export type LayoutDirection = 'TB' | 'LR';

/** Default dependency edge routing: top-to-bottom (caller below callee connects downward). */
const DEFAULT_LAYOUT_DIRECTION: LayoutDirection = 'TB';

export const getClosestHandles = (
  sourceNode: BlueprintRFNode,
  targetNode: BlueprintRFNode,
  allNodes?: BlueprintRFNode[],
  direction: LayoutDirection = DEFAULT_LAYOUT_DIRECTION
): { sourceHandle: string; targetHandle: string } => {
  const nodeById = new Map((allNodes ?? [sourceNode, targetNode]).map(n => [n.id, n]));
  const sourcePos = getAbsoluteNodePosition(sourceNode, nodeById);
  const targetPos = getAbsoluteNodePosition(targetNode, nodeById);

  const aw = getNodeDimensions(sourceNode).width;
  const ah = getNodeDimensions(sourceNode).height;
  const ax = sourcePos.x;
  const ay = sourcePos.y;

  const bw = getNodeDimensions(targetNode).width;
  const bh = getNodeDimensions(targetNode).height;
  const bx = targetPos.x;
  const by = targetPos.y;

  const cxA = ax + aw / 2;
  const cyA = ay + ah / 2;
  const cxB = bx + bw / 2;
  const cyB = by + bh / 2;

  const dx = cxB - cxA;
  const dy = cyB - cyA;

  if (direction === 'TB') {
    if (dy >= 0) {
      return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
    }
    return { sourceHandle: 'top-source', targetHandle: 'bottom-target' };
  }

  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0) {
      return { sourceHandle: 'right-source', targetHandle: 'left-target' };
    }
    return { sourceHandle: 'left-source', targetHandle: 'right-target' };
  }

  if (dy > 0) {
    return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
  }
  return { sourceHandle: 'top-source', targetHandle: 'bottom-target' };
};

export const rebuildSchemaFromCanvas = (
  name: string,
  version: string,
  level: C4Level,
  rfNodes: BlueprintRFNode[],
  rfEdges: BlueprintRFEdge[],
  entityRef?: string,
  source?: SourceProvenance,
  persistLayoutCoordinates = true
): SystemSchema => {
  const nodes: SystemNode[] = rfNodes.map(rn => {
    const isGroup = rn.type === 'blueprintGroup';
    const parentId = typeof rn.parentId === 'string' ? rn.parentId : undefined;
    const dataParent =
      typeof rn.data.parentEntityRef === 'string' ? rn.data.parentEntityRef : undefined;
    const parentEntityRef = parentId || dataParent;
    const node: SystemNode = {
      type: isGroup ? 'group' : rn.data.type,
      name: rn.data.name,
      external: rn.data.external,
      isTest: rn.data.isTest,
      properties: rn.data.properties,
      forensics: rn.data.forensics,
      resilience: rn.data.resilience,
      entityRef: rn.data.entityRef || rn.id || '',
      ...(parentEntityRef ? { parentEntityRef } : {}),
    };
    if (persistLayoutCoordinates) {
      return withNodePosition(node, rn.position);
    }
    return node;
  });

  const dependencies: SystemDependency[] = rfEdges.map(re => ({
    from: re.source,
    to: re.target,
    type: re.data?.type || 'direct-call',
    description: re.data?.description || '',
  }));

  return {
    name,
    version,
    level,
    nodes,
    dependencies,
    entityRef,
    ...(source ? { source } : {}),
  };
};
