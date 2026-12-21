import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WasmSimulationRequest } from '@archlens/core/resilience';

const sampleRequest: WasmSimulationRequest = {
  nodes: [],
  edges: [],
  seed: 1,
  iterations: 10,
  failedNodeIds: [],
} as unknown as WasmSimulationRequest;

describe('wasmClient', () => {
  beforeEach(() => {
    vi.resetModules();
    document.head.innerHTML = '';
    delete window.Go;
    delete window.chaosLensSimulate;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.head.innerHTML = '';
    delete window.Go;
    delete window.chaosLensSimulate;
  });

  it('removes failed script tag on error and resets wasmReady so a retry can succeed', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal('fetch', fetchMock);

    const { runResilienceWasmSimulation } = await import('./wasmClient');

    const firstAttempt = runResilienceWasmSimulation(sampleRequest);
    await vi.waitFor(() => {
      expect(
        document.head.querySelector('script[src="/resilience-engine/wasm_exec.js"]')
      ).not.toBeNull();
    });
    const firstScript = document.head.querySelector(
      'script[src="/resilience-engine/wasm_exec.js"]'
    ) as HTMLScriptElement;
    firstScript.onerror?.(new Event('error'));

    await expect(firstAttempt).resolves.toBeNull();
    expect(document.head.querySelector('script[src="/resilience-engine/wasm_exec.js"]')).toBeNull();

    vi.spyOn(WebAssembly, 'instantiateStreaming').mockResolvedValue({
      instance: {} as WebAssembly.Instance,
      module: {} as WebAssembly.Module,
    });
    window.Go = class {
      importObject = {};
      async run() {}
    };

    const secondAttempt = runResilienceWasmSimulation(sampleRequest);
    await vi.waitFor(() => {
      expect(
        document.head.querySelector('script[src="/resilience-engine/wasm_exec.js"]')
      ).not.toBeNull();
    });
    const secondScript = document.head.querySelector(
      'script[src="/resilience-engine/wasm_exec.js"]'
    ) as HTMLScriptElement;
    window.chaosLensSimulate = () => JSON.stringify({ results: [] });
    secondScript.onload?.(new Event('load'));

    await expect(secondAttempt).resolves.toEqual({ results: [] });
  });

  it('removes timed-out script tag and resets wasmReady', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal('fetch', fetchMock);

    const { runResilienceWasmSimulation } = await import('./wasmClient');

    const attempt = runResilienceWasmSimulation(sampleRequest);
    await vi.waitFor(() => {
      expect(
        document.head.querySelector('script[src="/resilience-engine/wasm_exec.js"]')
      ).not.toBeNull();
    });

    await vi.advanceTimersByTimeAsync(5_000);
    await expect(attempt).resolves.toBeNull();
    expect(document.head.querySelector('script[src="/resilience-engine/wasm_exec.js"]')).toBeNull();
  });
});
