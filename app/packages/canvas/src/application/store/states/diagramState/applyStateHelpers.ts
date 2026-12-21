import type {
  C4Level,
  SystemDependency,
  SystemNode,
  SystemSchema,
  ValidationResult,
} from '@archlens/core';
import { SELF_LOOP_EDGE_TYPE } from '../../layout/selfLoopEdge';
import {
  DEPENDENCY_EDGE_STROKE,
  dependencyArrowMarker,
  getClosestHandles,
  relationshipLabelChrome,
} from '../../layoutUtils';
import type { BlueprintRFNode, BlueprintRFEdge } from '../../layoutUtils';

export function attachClosestHandles(
  nextNodes: BlueprintRFNode[],
  nextEdges: BlueprintRFEdge[]
): BlueprintRFEdge[] {
  return nextEdges.map(edge => {
    const sourceNode = nextNodes.find(n => n.id === edge.source);
    const targetNode = nextNodes.find(n => n.id === edge.target);
    if (!sourceNode || !targetNode) return edge;
    if (edge.source === edge.target) {
      return {
        ...edge,
        type: SELF_LOOP_EDGE_TYPE,
        sourceHandle: 'right-source',
        targetHandle: 'bottom-target',
      };
    }
    const { sourceHandle, targetHandle } = getClosestHandles(sourceNode, targetNode, nextNodes);
    return {
      ...edge,
      sourceHandle,
      targetHandle,
    };
  });
}

export function resolveWorkspaceName(
  get: () => {
    workspaceName: string;
    isWorkspaceOpen: boolean;
    schema: SystemSchema;
  },
  name: string,
  level: C4Level
): string {
  let workspaceName = get().workspaceName;
  const nameChanged = name !== get().schema.name;
  if (!get().isWorkspaceOpen && nameChanged && (level === 'container' || level === 'context')) {
    workspaceName = name;
  } else if (!workspaceName && (level === 'container' || level === 'context')) {
    workspaceName = name;
  }
  return workspaceName;
}

function toFqn(ref: string, fileRefMap: Record<string, string>, systemId: string): string {
  return ref.includes('/') ? ref : fileRefMap[ref] || `${systemId}/${ref}`;
}

export function mapSchemaToFqns(
  nextSchema: SystemSchema,
  fileRefMap: Record<string, string>,
  systemId: string
): SystemSchema {
  return {
    ...nextSchema,
    nodes: nextSchema.nodes.map((node: SystemNode) => ({
      ...node,
      entityRef: toFqn(node.entityRef || '', fileRefMap, systemId),
    })),
    dependencies: nextSchema.dependencies.map((dep: SystemDependency) => ({
      ...dep,
      from: toFqn(dep.from, fileRefMap, systemId),
      to: toFqn(dep.to, fileRefMap, systemId),
    })),
  };
}

export function highlightEdgesForValidation(
  edgesWithHandles: BlueprintRFEdge[],
  validationResult: ValidationResult,
  fileRefMap: Record<string, string>,
  systemId: string
): BlueprintRFEdge[] {
  const cycleNodes = new Set(
    validationResult.issues
      .filter(issue => issue.type === 'cycle' && issue.path)
      .flatMap(issue => issue.path || [])
  );

  return edgesWithHandles.map(edge => {
    const sourceRef = fileRefMap[edge.source] || toFqn(edge.source, fileRefMap, systemId);
    const targetRef = fileRefMap[edge.target] || toFqn(edge.target, fileRefMap, systemId);
    const isCycleEdge = cycleNodes.has(sourceRef) && cycleNodes.has(targetRef);
    const stroke = isCycleEdge
      ? '#ef4444'
      : edge.data?.type === 'publish-subscribe'
        ? '#c084fc'
        : DEPENDENCY_EDGE_STROKE;
    return {
      ...edge,
      animated: edge.animated || isCycleEdge,
      markerEnd: dependencyArrowMarker(stroke),
      label: edge.data?.description || undefined,
      ...relationshipLabelChrome,
      style: {
        ...edge.style,
        stroke,
        strokeWidth: isCycleEdge ? 3.5 : 2,
      },
    };
  });
}

export function resolveCanvasNodeEntityRefs(
  nextNodes: BlueprintRFNode[],
  fileRefMap: Record<string, string>,
  systemId: string
): BlueprintRFNode[] {
  return nextNodes.map(node => {
    const resolvedEntityRef =
      node.data.entityRef && node.data.entityRef.includes('/')
        ? node.data.entityRef
        : fileRefMap[node.id] || fileRefMap[node.data.entityRef || ''] || `${systemId}/${node.id}`;
    return {
      ...node,
      data: {
        ...node.data,
        entityRef: resolvedEntityRef,
      },
    };
  });
}
