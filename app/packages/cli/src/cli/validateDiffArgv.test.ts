import { describe, expect, it } from 'vitest';
import {
  parseDiffArgv,
  parsePublishArgv,
  parseValidateArgv,
  parseArchlensCommand,
} from './parseArchlensArgv';

describe('parseValidateArgv', () => {
  it('defaults to .archlens/blueprints with health-only mode', () => {
    const plan = parseValidateArgv(['validate']);
    expect(plan.targetPath).toBe('.archlens/blueprints');
    expect(plan.includeContract).toBe(false);
    expect(plan.sinceCommit).toBeUndefined();
  });

  it('accepts positional path and json format', () => {
    const plan = parseValidateArgv(['validate', 'custom/', '--format=json']);
    expect(plan.targetPath).toBe('custom/');
    expect(plan.format).toBe('json');
  });

  it('enables contract mode and commit baseline flags', () => {
    const plan = parseValidateArgv([
      'validate',
      'blueprints/',
      '--contract',
      '--since-commit=abc123',
      '--baseline=old/',
    ]);
    expect(plan.includeContract).toBe(true);
    expect(plan.sinceCommit).toBe('abc123');
    expect(plan.baselinePath).toBe('old/');
  });

  it('defaults bare --since-commit to HEAD~1', () => {
    expect(parseValidateArgv(['validate', '--since-commit']).sinceCommit).toBe('HEAD~1');
  });
});

describe('parseDiffArgv', () => {
  it('defaults baseline and current to .archlens/blueprints when omitted', () => {
    const plan = parseDiffArgv(['diff']);
    expect(plan.baselinePath).toBe('.archlens/blueprints');
    expect(plan.currentPath).toBe('.archlens/blueprints');
  });

  it('accepts positional baseline and current paths', () => {
    const plan = parseDiffArgv(['diff', 'base/', 'head/']);
    expect(plan.baselinePath).toBe('base/');
    expect(plan.currentPath).toBe('head/');
  });

  it('accepts flag overrides', () => {
    const plan = parseDiffArgv(['diff', '--baseline=old', '--current=new']);
    expect(plan.baselinePath).toBe('old');
    expect(plan.currentPath).toBe('new');
  });

  it('parses markdown format flags', () => {
    expect(parseDiffArgv(['diff', '--format=markdown']).format).toBe('markdown');
    expect(parseDiffArgv(['diff', '--markdown']).format).toBe('markdown');
  });
});

describe('parseArchlensCommand', () => {
  it('routes validate and diff subcommands', () => {
    expect(parseArchlensCommand(['validate']).kind).toBe('validate');
    expect(parseArchlensCommand(['diff']).kind).toBe('diff');
    expect(parseArchlensCommand(['scan']).kind).toBe('architecture');
  });

  it('routes publish subcommand', () => {
    expect(parseArchlensCommand(['publish']).kind).toBe('publish');
  });
});

describe('parsePublishArgv', () => {
  it('defaults to .archlens/blueprints with dry run enabled and validation skipped', () => {
    const plan = parsePublishArgv(['publish']);
    expect(plan.targetPath).toBe('.archlens/blueprints');
    expect(plan.dryRun).toBe(true);
    expect(plan.skipValidation).toBe(true);
    expect(plan.format).toBe('text');
  });

  it('accepts workspace name and disables dry run', () => {
    const plan = parsePublishArgv([
      'publish',
      'out/',
      '--workspace-name=acme',
      '--no-dry-run',
      '--format=json',
    ]);
    expect(plan.targetPath).toBe('out/');
    expect(plan.workspaceName).toBe('acme');
    expect(plan.dryRun).toBe(false);
    expect(plan.format).toBe('json');
  });

  it('keeps --skip-validation as an explicit allow even with --validate', () => {
    const plan = parsePublishArgv(['publish', 'samples/', '--skip-validation', '--validate']);
    expect(plan.skipValidation).toBe(true);
  });

  it('opts into a hard validation gate with --validate', () => {
    const plan = parsePublishArgv(['publish', 'blueprints/', '--validate']);
    expect(plan.skipValidation).toBe(false);
  });
});
