import { describe, expect, it } from 'vitest';
import {
  ARCHLENS_DIR,
  DEFAULT_BLUEPRINTS_DIR,
  isInsideBlueprintsDir,
  safeBlueprintsFolder,
} from './archlensHome';

describe('ArchLens home', () => {
  it('defaults BlueprintSpec YAML to .archlens/blueprints', () => {
    expect(ARCHLENS_DIR).toBe('.archlens');
    expect(DEFAULT_BLUEPRINTS_DIR).toBe('.archlens/blueprints');
  });

  it('accepts the nested default blueprints folder', () => {
    expect(safeBlueprintsFolder('.archlens/blueprints')).toBe('.archlens/blueprints');
  });

  it('falls back to the default when the folder escapes with ..', () => {
    expect(safeBlueprintsFolder('../secrets')).toBe('.archlens/blueprints');
    expect(safeBlueprintsFolder('.archlens/../blueprints')).toBe('.archlens/blueprints');
  });

  it('falls back to the default when the folder is absolute', () => {
    expect(safeBlueprintsFolder('/tmp/blueprints')).toBe('.archlens/blueprints');
    expect(safeBlueprintsFolder('C:\\blueprints')).toBe('.archlens/blueprints');
  });

  it('treats a file as inside the configured nested blueprints directory', () => {
    expect(
      isInsideBlueprintsDir(
        '/repo/.archlens/blueprints/archlens/context.yaml',
        '.archlens/blueprints'
      )
    ).toBe(true);
    expect(
      isInsideBlueprintsDir('/repo/blueprints/archlens/context.yaml', '.archlens/blueprints')
    ).toBe(false);
  });
});
