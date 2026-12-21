import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseArchlensArgv } from './parseArchlensArgv';
import { executeEnrichRun } from './enrichRun';
import { executeForensicsEnrichRun } from './enrichForensicsRun';

describe('executeEnrichRun', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enriches .archlens/blueprints when the output directory is omitted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

    await executeEnrichRun(parseArchlensArgv(['enrich']));

    expect(warn.mock.calls.some(call => String(call[0]).includes('.archlens/blueprints'))).toBe(
      true
    );
  });
});

describe('executeForensicsEnrichRun', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads .archlens/blueprints when the output directory is omitted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`exit ${code ?? 0}`);
    }) as never);

    await expect(executeForensicsEnrichRun(parseArchlensArgv(['enrich', '--git']))).rejects.toThrow(
      /exit 1/
    );

    expect(warn.mock.calls.some(call => String(call[0]).includes('.archlens/blueprints'))).toBe(
      true
    );
  });
});
