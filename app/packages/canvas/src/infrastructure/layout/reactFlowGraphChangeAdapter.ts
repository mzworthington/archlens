import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import type { Node, Edge, NodeChange, EdgeChange } from '@xyflow/react';
import type { GraphChangePort, CanvasNodeChange, CanvasEdgeChange } from '../../core';

/**
 * React Flow adapter for applying canvas change lists.
 * Application code depends on GraphChangePort only.
 * React Flow 13 applies changes through a changeset, not applyNodeChanges.
 */
export const reactFlowGraphChangeAdapter: GraphChangePort = {
  applyNodeChanges<TNode>(changes: CanvasNodeChange[], nodes: TNode[]): TNode[] {
    return new NodeChangeset(changes as NodeChange[]).applyTo(nodes as Node[]) as TNode[];
  },
  applyEdgeChanges<TEdge>(changes: CanvasEdgeChange[], edges: TEdge[]): TEdge[] {
    return new EdgeChangeset(changes as EdgeChange[]).applyTo(edges as Edge[]) as TEdge[];
  },
};
