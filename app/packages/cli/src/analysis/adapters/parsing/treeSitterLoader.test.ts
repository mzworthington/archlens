import { describe, expect, it, vi, beforeEach } from 'vitest';
import Parser from 'web-tree-sitter';
import { TreeSitterWasmLoader } from './treeSitterLoader';

vi.mock('web-tree-sitter', () => ({
  default: {
    init: vi.fn(),
    Language: {
      load: vi.fn(),
    },
  },
}));

describe('TreeSitterWasmLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (TreeSitterWasmLoader as unknown as { initPromise: Promise<void> | null }).initPromise = null;
  });

  it('resets initPromise when Parser.init rejects so subsequent calls can retry', async () => {
    const initMock = vi.mocked(Parser.init);
    initMock.mockRejectedValueOnce(new Error('wasm load failed')).mockResolvedValueOnce(undefined);

    await expect(TreeSitterWasmLoader.ensureInitialized()).rejects.toThrow('wasm load failed');
    await expect(TreeSitterWasmLoader.ensureInitialized()).resolves.toBeUndefined();
    expect(initMock).toHaveBeenCalledTimes(2);
  });
});
