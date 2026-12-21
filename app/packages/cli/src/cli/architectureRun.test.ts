import { describe, expect, it } from 'vitest';
import { parseArchlensArgv } from './parseArchlensArgv';
import { resolveArchitectureState } from './architectureRun';

describe('resolveArchitectureState', () => {
  it('defaults the scan output directory to .archlens/blueprints', async () => {
    const plan = parseArchlensArgv(['scan']);
    const state = await resolveArchitectureState(plan, { interactive: false });
    expect(state.outputDir).toBe('.archlens/blueprints');
  });
});
