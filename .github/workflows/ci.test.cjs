#!/usr/bin/env node
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WORKFLOW_DIR = __dirname;
const ACTION_REF = './.github/actions/setup-archlens-node';
const TOOLCHAIN_JOBS = [
  'quality',
  'unit-tests',
  'e2e',
  'build',
  'publish-docs-media',
  'deploy-cloudflare',
  'deploy-collab',
  'smoke',
];

function read(rel) {
  return fs.readFileSync(path.join(WORKFLOW_DIR, rel), 'utf8');
}

function escapeRegExpLiteral(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function jobBody(yaml, jobName) {
  const start = yaml.search(new RegExp(`^  ${jobName}:`, 'm'));
  assert.ok(start >= 0, `ci.yml must define job ${jobName}`);
  const fromJob = yaml.slice(start);
  const nextJob = fromJob.search(/\n  [A-Za-z][A-Za-z0-9_-]*:/);
  return nextJob === -1 ? fromJob : fromJob.slice(0, nextJob);
}

describe('ArchLens CI toolchain', () => {
  it('escapes backslashes and dots so an action ref is a regex literal', () => {
    const pattern = new RegExp(escapeRegExpLiteral('a\\.b'));
    assert.equal('a\\.b'.match(pattern)?.[0], 'a\\.b');
    assert.equal('aXb'.match(pattern), null);
  });

  it('uses one composite action for Node and pnpm in quality, unit tests, e2e, build, docs media, deploys, and smoke', () => {
    const ci = read('ci.yml');
    const action = fs.readFileSync(
      path.join(WORKFLOW_DIR, '..', 'actions', 'setup-archlens-node', 'action.yml'),
      'utf8',
    );
    assert.match(action, /pnpm\/action-setup@v6/);
    assert.match(action, /version:\s*11\.10\.0/);
    assert.match(action, /actions\/setup-node@v7/);
    assert.match(action, /node-version:\s*24/);

    for (const jobName of TOOLCHAIN_JOBS) {
      const body = jobBody(ci, jobName);
      assert.match(body, new RegExp(`uses:\\s+${escapeRegExpLiteral(ACTION_REF)}`), `${jobName} must use ${ACTION_REF}`);
      assert.doesNotMatch(body, /pnpm\/action-setup@/, `${jobName} must not pin pnpm inline`);
      assert.doesNotMatch(body, /actions\/setup-node@/, `${jobName} must not pin Node inline`);
    }

    const docsMedia = read('refresh-docs-media.yml');
    assert.match(docsMedia, new RegExp(`uses:\\s+${escapeRegExpLiteral(ACTION_REF)}`));
    assert.doesNotMatch(docsMedia, /pnpm\/action-setup@/);
    assert.doesNotMatch(docsMedia, /actions\/setup-node@/);
  });

  it('computes is_main_deploy once so merge-gate and the production jobs share that decision', () => {
    const ci = read('ci.yml');
    const context = jobBody(ci, 'deploy-context');
    assert.match(context, /is_main_deploy/);
    const gate = jobBody(ci, 'merge-gate');
    assert.match(gate, /deploy-context/);
    assert.match(gate, /needs\.deploy-context\.outputs\.is_main_deploy/);
    for (const jobName of ['publish-docs-media', 'deploy-cloudflare', 'deploy-collab', 'smoke']) {
      const body = jobBody(ci, jobName);
      assert.match(body, /deploy-context/, `${jobName} must depend on deploy-context`);
      assert.match(
        body,
        /needs\.deploy-context\.outputs\.is_main_deploy == 'true'/,
        `${jobName} must use the shared is_main_deploy output`,
      );
    }
    assert.match(ci, /^  deploy-cloudflare:/m);
    assert.match(ci, /^  deploy-collab:/m);
    assert.match(ci, /^  smoke:/m);
  });

  it('fails merge-gate when verify fails on a PR, requires smoke on a main deploy, and allows skipped smoke on a PR', () => {
    const script = path.join(WORKFLOW_DIR, '..', '..', 'bin', 'ci-merge-gate.sh');
    const verifyOk = {
      QUALITY: 'success',
      UNIT: 'success',
      E2E: 'success',
      BUILD: 'success',
    };

    function runGate(env) {
      return spawnSync('bash', [script], {
        encoding: 'utf8',
        env: { ...process.env, ...env },
      }).status;
    }

    assert.equal(
      runGate({ ...verifyOk, SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }),
      0,
      'PR with skipped smoke must pass when verify passed',
    );
    assert.equal(
      runGate({ ...verifyOk, QUALITY: 'failure', SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }),
      1,
      'PR must fail when verify fails',
    );
    assert.equal(
      runGate({ ...verifyOk, SMOKE: 'failure', IS_MAIN_DEPLOY: 'true' }),
      1,
      'main deploy must fail when smoke fails',
    );
    assert.equal(
      runGate({ ...verifyOk, SMOKE: 'success', IS_MAIN_DEPLOY: 'true' }),
      0,
      'main deploy must pass when verify and smoke succeed',
    );

    const gate = jobBody(read('ci.yml'), 'merge-gate');
    assert.match(gate, /bin\/ci-merge-gate\.sh/);
  });
});
