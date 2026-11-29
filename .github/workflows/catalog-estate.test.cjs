#!/usr/bin/env node
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WORKFLOW_DIR = __dirname;
const SHARED = 'catalog-estate.yml';
const CALLERS = [
  'publish-samples.yml',
  'publish-blueprint-catalog.yml',
  'publish-demo-catalog.yml',
  'prune-catalog.yml',
  'compose-catalog.yml',
];

function read(name) {
  return fs.readFileSync(path.join(WORKFLOW_DIR, name), 'utf8');
}

describe('Catalog estate reusable workflow', () => {
  it('is the one workflow callers use to publish a fragment and compose estates/samples', () => {
    const shared = read(SHARED);
    assert.match(shared, /workflow_call:/);
    assert.match(shared, /archlens catalog publish-fragment/);
    assert.match(shared, /archlens catalog compose/);
    for (const caller of CALLERS) {
      const yaml = read(caller);
      assert.match(
        yaml,
        /uses:\s+\.\/\.github\/workflows\/catalog-estate\.yml/,
        `${caller} must call ${SHARED}`,
      );
      assert.doesNotMatch(
        yaml,
        /archlens catalog publish-fragment/,
        `${caller} must not inline publish-fragment`,
      );
      assert.doesNotMatch(yaml, /archlens catalog compose/, `${caller} must not inline compose`);
    }
  });

  it('lets a caller request scan first while the shared workflow still publishes and composes', () => {
    const caller = read('publish-blueprint-catalog.yml');
    assert.match(caller, /scan:\s*true/);
    assert.match(caller, /cli-source:\s*workspace/);
    const shared = read(SHARED);
    assert.match(shared, /archlens scan --headless/);
    const scanAt = shared.indexOf('archlens scan --headless');
    const publishAt = shared.indexOf('archlens catalog publish-fragment');
    const composeAt = shared.indexOf('archlens catalog compose');
    assert.ok(scanAt !== -1 && publishAt !== -1 && composeAt !== -1);
    assert.ok(scanAt < publishAt, 'scan must run before publish-fragment');
    assert.ok(publishAt < composeAt, 'publish-fragment must run before compose');
  });

  it('keeps the compose lock on called jobs so a caller does not deadlock on the same group', () => {
    const shared = read(SHARED);
    assert.match(shared, /group: samples-estate-compose/);
    for (const caller of CALLERS) {
      const workflowLevel = read(caller).split(/^jobs:/m)[0];
      assert.doesNotMatch(
        workflowLevel,
        /group:\s*samples-estate-compose/,
        `${caller} must not hold samples-estate-compose while a called job also requests it`,
      );
    }
  });

  it('keeps path filters and cron on the thin callers', () => {
    const samples = read('publish-samples.yml');
    assert.match(samples, /paths:\s*\n\s+- 'samples\/\*\*'/);
    assert.doesNotMatch(read(SHARED), /^on:\s*\n\s+push:/m);
    assert.match(read('publish-blueprint-catalog.yml'), /cron: '0 5 \* \* 0'/);
    assert.match(read('publish-demo-catalog.yml'), /cron: '0 6 \* \* 0'/);
    assert.match(read('prune-catalog.yml'), /cron: '0 7 \* \* \*'/);
    assert.match(read('compose-catalog.yml'), /cron: '15 \* \* \* \*'/);
  });

  it('fails visibly when catalog credentials are missing instead of composing an empty estate', () => {
    const script = path.join(WORKFLOW_DIR, '..', '..', 'bin', 'catalog-credentials.sh');
    function run(env) {
      return spawnSync('bash', [script], {
        encoding: 'utf8',
        env: { ...process.env, ...env },
      });
    }
    const missing = run({
      OBJECT_STORAGE_BUCKET: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
    });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr + missing.stdout, /Missing catalog credentials/);
    assert.equal(
      run({
        OBJECT_STORAGE_BUCKET: 'bucket',
        R2_ACCESS_KEY_ID: 'id',
        R2_SECRET_ACCESS_KEY: 'secret',
      }).status,
      0,
    );
    const shared = read(SHARED);
    assert.match(shared, /bin\/catalog-credentials\.sh/);
    const credAt = shared.indexOf('bin/catalog-credentials.sh');
    const publishAt = shared.indexOf('archlens catalog publish-fragment');
    assert.ok(credAt !== -1 && credAt < publishAt, 'credential check must run before publish-fragment');
  });
});
