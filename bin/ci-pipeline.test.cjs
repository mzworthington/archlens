'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
const action = fs.readFileSync(
  path.join(root, '.github/actions/setup-node-pnpm/action.yml'),
  'utf8'
);

const toolchainJobs = [
  'quality',
  'unit-tests',
  'e2e',
  'build',
  'publish-docs-media',
  'deploy-cloudflare',
  'deploy-collab',
  'smoke',
  'build-ts-cli-binaries',
];

function jobBodies(yaml) {
  const jobs = new Map();
  let inJobs = false;
  let current = null;
  let buf = [];
  const flush = () => {
    if (current) jobs.set(current, buf.join('\n'));
  };
  for (const line of yaml.split('\n')) {
    if (!inJobs) {
      if (line === 'jobs:') inJobs = true;
      continue;
    }
    const match = line.match(/^  ([a-z0-9-]+):$/);
    if (match) {
      flush();
      current = match[1];
      buf = [line];
      continue;
    }
    if (current) buf.push(line);
  }
  flush();
  return jobs;
}

function run(script, env) {
  return spawnSync('bash', [path.join(root, 'bin', script)], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env },
  });
}

const jobs = jobBodies(ci);

describe('CI toolchain pin', () => {
  it('keeps the Node and pnpm pins in the setup action', () => {
    assert.equal(action.match(/version: 11\.10\.0/g).length, 1);
    assert.equal(action.match(/node-version: 24/g).length, 1);
    assert.equal(ci.includes('11.10.0'), false);
    assert.equal(ci.includes('node-version:'), false);
    assert.equal(ci.includes('pnpm/action-setup'), false);
    assert.equal(ci.includes('actions/setup-node@'), false);
  });

  it('sends every CI job that installs the app through that action', () => {
    for (const id of toolchainJobs) {
      const body = jobs.get(id);
      assert.ok(body, `missing job ${id}`);
      assert.match(body, /uses: \.\/\.github\/actions\/setup-node-pnpm/);
    }
  });
});

describe('production deploy flag', () => {
  it('publishes one is_main_deploy output for the deploy jobs and the merge gate', () => {
    assert.equal(ci.match(/^ {6}is_main_deploy:/gm).length, 1);
    assert.equal(ci.match(/needs\.deploy-context\.outputs\.is_main_deploy/g).length, 5);
    for (const id of ['publish-docs-media', 'deploy-cloudflare', 'deploy-collab', 'smoke']) {
      assert.match(jobs.get(id), /needs: \[.*deploy-context/);
      assert.match(
        jobs.get(id),
        /if: needs\.deploy-context\.outputs\.is_main_deploy == 'true'/
      );
      assert.equal(jobs.get(id).includes('github.ref'), false);
    }
    assert.match(jobs.get('merge-gate'), /IS_MAIN_DEPLOY: \$\{\{ needs\.deploy-context\.outputs\.is_main_deploy \}\}/);
    assert.match(jobs.get('merge-gate'), /bash bin\/ci-merge-gate\.sh/);
    assert.equal(jobs.get('merge-gate').includes('github.ref'), false);
    assert.match(jobs.get('deploy-context'), /bash bin\/ci-is-main-deploy\.sh/);
  });

  it('keeps Pages deploy, collab deploy, and smoke as separate jobs', () => {
    assert.ok(jobs.has('deploy-cloudflare'));
    assert.ok(jobs.has('deploy-collab'));
    assert.ok(jobs.has('smoke'));
    assert.match(jobs.get('smoke'), /needs: \[deploy-cloudflare, deploy-collab, deploy-context\]/);
    assert.equal(jobs.get('deploy-cloudflare').includes('deploy-collab'), false);
    assert.equal(jobs.get('deploy-collab').includes('wrangler pages'), false);
  });
});

describe('ci-is-main-deploy', () => {
  const cases = [
    ['main push', { REF: 'refs/heads/main', EVENT: 'push', DEPLOY: '' }, 'true'],
    ['main push ignores a false dispatch input', { REF: 'refs/heads/main', EVENT: 'push', DEPLOY: 'false' }, 'true'],
    ['main dispatch with deploy', { REF: 'refs/heads/main', EVENT: 'workflow_dispatch', DEPLOY: 'true' }, 'true'],
    ['main dispatch without deploy', { REF: 'refs/heads/main', EVENT: 'workflow_dispatch', DEPLOY: 'false' }, 'false'],
    ['pull request', { REF: 'refs/pull/1/merge', EVENT: 'pull_request', DEPLOY: '' }, 'false'],
    ['feature branch dispatch', { REF: 'refs/heads/topic', EVENT: 'workflow_dispatch', DEPLOY: 'true' }, 'false'],
    ['main schedule', { REF: 'refs/heads/main', EVENT: 'schedule', DEPLOY: '' }, 'false'],
  ];

  for (const [name, env, expected] of cases) {
    it(name, () => {
      const result = run('ci-is-main-deploy.sh', env);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, `${expected}\n`);
    });
  }
});

describe('ci-merge-gate', () => {
  const verifyOk = {
    QUALITY: 'success',
    UNIT: 'success',
    E2E: 'success',
    BUILD: 'success',
    DEPLOY_CONTEXT: 'success',
  };

  function gate(extra) {
    return run('ci-merge-gate.sh', { ...verifyOk, ...extra });
  }

  it('fails a pull request when verify fails', () => {
    assert.equal(gate({ QUALITY: 'failure', SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }).status, 1);
    assert.equal(gate({ UNIT: 'failure', SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }).status, 1);
    assert.equal(gate({ E2E: 'failure', SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }).status, 1);
    assert.equal(gate({ BUILD: 'cancelled', SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }).status, 1);
  });

  it('fails a production deploy when smoke does not succeed', () => {
    assert.equal(gate({ SMOKE: 'failure', IS_MAIN_DEPLOY: 'true' }).status, 1);
    assert.equal(gate({ SMOKE: 'skipped', IS_MAIN_DEPLOY: 'true' }).status, 1);
    assert.equal(gate({ SMOKE: 'cancelled', IS_MAIN_DEPLOY: 'true' }).status, 1);
  });

  it('passes a pull request when smoke is skipped and verify passed', () => {
    assert.equal(gate({ SMOKE: 'skipped', IS_MAIN_DEPLOY: 'false' }).status, 0);
  });

  it('passes a production deploy when smoke and verify succeed', () => {
    assert.equal(gate({ SMOKE: 'success', IS_MAIN_DEPLOY: 'true' }).status, 0);
  });

  it('fails when the deploy flag is missing or its job did not succeed', () => {
    assert.equal(gate({ SMOKE: 'skipped', IS_MAIN_DEPLOY: '' }).status, 1);
    assert.equal(gate({ SMOKE: 'success', IS_MAIN_DEPLOY: 'true', DEPLOY_CONTEXT: 'failure' }).status, 1);
  });

  it('fails a pull request when smoke failed instead of being skipped', () => {
    assert.equal(gate({ SMOKE: 'failure', IS_MAIN_DEPLOY: 'false' }).status, 1);
  });
});
