import type { SystemNode } from '../models/schema';
import {
  getNodePosition,
  hasFinitePosition,
  withNodePosition,
  withoutNodePosition,
} from '../lib/nodePosition';

export { hasFinitePosition };

export function nodesNeedingLayout(nodes: SystemNode[]): SystemNode[] {
  return nodes.filter(n => !hasFinitePosition(n));
}

/** Top-level nodes inside this box are an unplaced stack, not a ranked layout. */
export const STACKED_LAYOUT_SPREAD = 48;

/**
 * True when two or more top-level nodes sit in a box smaller than a card gap.
 * Missing coordinates are not stacked — those are an incomplete layout.
 */
export function positionsAreStacked(nodes: SystemNode[]): boolean {
  const refs = new Set(nodes.map(node => node.entityRef).filter(Boolean));
  const points: { x: number; y: number }[] = [];
  for (const node of nodes) {
    if (node.parentEntityRef && refs.has(node.parentEntityRef)) continue;
    const pos = getNodePosition(node);
    if (!pos) return false;
    points.push(pos);
  }
  if (points.length < 2) return false;
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  return width < STACKED_LAYOUT_SPREAD && height < STACKED_LAYOUT_SPREAD;
}

/** True when every node has saved coordinates (intentional persisted layout). */
export function hasCompleteSavedLayout(nodes: SystemNode[]): boolean {
  if (nodes.length === 0 || nodesNeedingLayout(nodes).length > 0) return false;
  // Several top-level nodes stacked at the origin are an unlaid-out graph.
  const refs = new Set(nodes.map(n => n.entityRef).filter(Boolean));
  const seenCoords = new Set<string>();
  for (const node of nodes) {
    if (node.parentEntityRef && refs.has(node.parentEntityRef)) continue;
    const pos = getNodePosition(node);
    if (!pos) continue;
    const key = `${pos.x},${pos.y}`;
    if (seenCoords.has(key) && pos.x === 0 && pos.y === 0) return false;
    seenCoords.add(key);
  }
  return true;
}

/**
 * Copy finite positions from previous nodes onto matching next entityRefs.
 * Nodes without a prior position are left without coordinates (layout gap).
 */
export function seedPreservedPositions(previous: SystemNode[], next: SystemNode[]): SystemNode[] {
  const previousByRef = new Map(previous.map(n => [n.entityRef, n]));
  return next.map(n => {
    const prev = previousByRef.get(n.entityRef);
    const prevPos = prev ? getNodePosition(prev) : undefined;
    if (prevPos) {
      return withNodePosition(n, prevPos);
    }
    return withoutNodePosition(n);
  });
}
