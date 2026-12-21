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

  it('clears timeout handle on completion and terminates hung worker on timeout', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const terminateSpy = vi.fn();
    let respondOnMessage: ((event: MessageEvent) => void) | null = null;
    vi.stubGlobal(
      'Worker',
      class {
        onmessage: ((event: MessageEvent) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;
        postMessage = vi.fn((req: { requestId: number }) => {
          if (req.requestId === 1) {
            respondOnMessage = this.onmessage;
            // Complete immediately on first request
            queueMicrotask(() => {
              respondOnMessage?.({
                data: {
                  requestId: req.requestId,
                  positions: nodes.map((n, i) => [n.id, { x: i * 10, y: i * 20 }]),
                },
              } as MessageEvent);
            });
          }
          // Second request hangs forever
        });
        terminate = terminateSpy;
      }
    );

    const { computeDagrePositionsOffThread: runWithFreshWorker } =
      await import('./dagreWorkerClient');
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const first = await runWithFreshWorker(nodes, edges);
    expect(first.get('a')).toEqual({ x: 0, y: 0 });
    expect(clearTimeoutSpy).toHaveBeenCalled();

    const secondPromise = runWithFreshWorker(nodes, edges);
    await vi.advanceTimersByTimeAsync(30_000);
    const second = await secondPromise;
    expect(terminateSpy).toHaveBeenCalledTimes(1);
    expect(second.size).toBe(3);
    vi.useRealTimers();
  });
});
