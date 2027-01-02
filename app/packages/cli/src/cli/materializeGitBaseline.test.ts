import { describe, expect, it } from 'vitest';
import { materializeGitBaselineBlueprints } from './materializeGitBaseline';

describe('materializeGitBaselineBlueprints', () => {
  it('rejects a commit ref that starts with a dash so git cannot treat it as an option', async () => {
    const result = await materializeGitBaselineBlueprints('/tmp', '-P', '.archlens/blueprints');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/not an allowed SHA, tag, or branch/);
    }
  });
});
