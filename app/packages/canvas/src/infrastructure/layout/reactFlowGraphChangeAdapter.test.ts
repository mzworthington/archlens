import { describe, expect, it } from 'vitest';
import { reactFlowGraphChangeAdapter } from './reactFlowGraphChangeAdapter';

describe('reactFlowGraphChangeAdapter', () => {
  it('applies React Flow 13 node and edge change lists without the removed helpers', () => {
    const nodes = [{ id: 'a', position: { x: 0, y: 0 }, data: {} }];
    const edges = [{ id: 'e1', source: 'a', target: 'b' }];

    const nextNodes = reactFlowGraphChangeAdapter.applyNodeChanges(
      [{ id: 'a', type: 'position', position: { x: 10, y: 20 }, dragging: false }],
      nodes
    );
    const nextEdges = reactFlowGraphChangeAdapter.applyEdgeChanges(
      [{ id: 'e1', type: 'select', selected: true }],
      edges
    );

    expect(nextNodes[0]).toMatchObject({ position: { x: 10, y: 20 } });
    expect(nextEdges[0]).toMatchObject({ selected: true });
  });
});
