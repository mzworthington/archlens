import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeDagrePositionsOffThread } from './dagreWorkerClient';

const nodes = ['a', 'b', 'c'].map(id => ({ id, width: 280, height: 120 }));
const edges = [
  { id: 'e0', source: 'a', target: 'b' },
  { id: 'e1', source: 'b', target: 'c' },
];

describe('computeDagrePositionsOffThread', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lays out on the main thread when the webview refuses to start a worker', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new DOMException('Worker blocked', 'SecurityError');
        }
      }
    );

    const positions = await computeDagrePositionsOffThread(nodes, edges);

    expect(positions.size).toBe(3);
    expect(positions.get('a')!.y).toBeLessThan(positions.get('c')!.y);
  });
});
