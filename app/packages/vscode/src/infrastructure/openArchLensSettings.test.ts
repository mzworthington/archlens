import { describe, expect, it } from 'vitest';
import { openArchLensSettings } from './openArchLensSettings';

describe('openArchLensSettings', () => {
  it('opens Settings filtered to the ArchLens extension', async () => {
    const calls: { command: string; query: string }[] = [];

    await openArchLensSettings((command, query) => {
      calls.push({ command, query });
      return Promise.resolve();
    });

    expect(calls).toEqual([
      {
        command: 'workbench.action.openSettings',
        query: '@ext:mzworthington.archlens-ide-companion',
      },
    ]);
  });
});
