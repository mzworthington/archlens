'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const root = path.join(__dirname, '..');
const script = path.join(root, 'bin/require-catalog-credentials.sh');
const workflows = path.join(root, '.github/workflows');

const callers = [
  'publish-samples.yml',
  'publish-blueprint-catalog.yml',
  'publish-demo-catalog.yml',
  'prune-catalog.yml',
  'compose-catalog.yml',
];

function runCreds(env) {
  return spawnSync('bash', [script], {
    env: { ...env, PATH: process.env.PATH },
    encoding: 'utf8',
  });
}

function readWorkflow(name) {
  return fs.readFileSync(path.join(workflows, name), 'utf8');
}

describe('require-catalog-credentials', () => {
  it('fails when a scheduled publish would otherwise see an empty bucket', () => {
    const result = runCreds({});
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Refusing to publish an empty estate/);
    assert.match(result.stderr, /R2_BLUEPRINT_CATALOG_BUCKET/);
    assert.match(result.stderr, /R2_BLUEPRINT_CATALOG_ACCESS_KEY_ID/);
    assert.match(result.stderr, /R2_BLUEPRINT_CATALOG_SECRET_ACCESS_KEY/);
  });

  it('fails when any one credential is blank and does not print the others', () => {
    const result = runCreds({
      OBJECT_STORAGE_BUCKET: 'archlens-blueprint-catalog',
      R2_ACCOUNT_ID: 'abc',
      R2_ACCESS_KEY_ID: 'key-should-stay-hidden',
      R2_SECRET_ACCESS_KEY: '',
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /R2_BLUEPRINT_CATALOG_SECRET_ACCESS_KEY/);
    assert.doesNotMatch(result.stderr, /key-should-stay-hidden/);
    assert.doesNotMatch(result.stderr, /archlens-blueprint-catalog/);
  });

  it('passes when the catalog credentials are present', () => {
    const result = runCreds({
      OBJECT_STORAGE_BUCKET: 'archlens-blueprint-catalog',
      R2_ACCOUNT_ID: 'abc',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
    });
    assert.equal(result.status, 0, result.stderr);
  });
});

describe('catalog publisher callers', () => {
  const shared = readWorkflow('publish-catalog-fragment.yml');

  it('publishes the fragment and composes from one workflow', () => {
    assert.match(shared, /workflow_call:/);
    assert.doesNotMatch(shared, /^\s*schedule:/m);
    assert.doesNotMatch(shared, /^\s*push:/m);
    assert.match(shared, /archlens catalog publish-fragment/);
    assert.match(shared, /archlens catalog compose/);
    assert.match(shared, /archlens scan/);
    assert.match(shared, /archlens catalog prune/);
    assert.match(shared, /require-catalog-credentials\.sh/);
    assert.match(shared, /--estate=samples/);
    assert.match(shared, /--key-prefix=estates\/samples/);
    assert.match(shared, /samples-estate-compose/);
    assert.match(shared, /--allow-empty/);
  });

  for (const file of callers) {
    it(`${file} calls the shared workflow and leaves catalog commands there`, () => {
      const text = readWorkflow(file);
      assert.match(text, /uses: \.\/\.github\/workflows\/publish-catalog-fragment\.yml/);
      assert.match(text, /secrets: inherit/);
      assert.doesNotMatch(text, /archlens catalog/);
      assert.doesNotMatch(text, /archlens scan/);
      assert.doesNotMatch(text, /R2_BLUEPRINT_CATALOG/);
      assert.doesNotMatch(text, /estates\/samples/);
      assert.doesNotMatch(text, /OBJECT_STORAGE_/);
    });
  }

  it('keeps path filters and cron on the caller files', () => {
    const samples = readWorkflow('publish-samples.yml');
    assert.match(samples, /samples\/\*\*/);
    assert.match(samples, /publish-samples\.yml/);
    assert.match(samples, /publish-catalog-fragment\.yml/);
    assert.match(samples, /fragment-path: samples\//);
    assert.match(samples, /product: samples/);

    const blueprint = readWorkflow('publish-blueprint-catalog.yml');
    assert.match(blueprint, /cron: '0 5 \* \* 0'/);
    assert.match(blueprint, /scan: true/);
    assert.match(blueprint, /fetch-depth: "0"/);
    assert.match(blueprint, /cli-source: workspace/);
    assert.match(blueprint, /product: archlens/);
    assert.match(blueprint, /fragment-path: blueprints\//);

    const demo = readWorkflow('publish-demo-catalog.yml');
    assert.match(demo, /cron: '0 6 \* \* 0'/);
    assert.match(demo, /compose: false/);
    assert.match(demo, /allow-empty: true/);
    assert.match(demo, /scripts\/blueprint-sample-repos\.json/);
    assert.match(demo, /demo-repo:/);
    assert.match(demo, /fail-fast: false/);

    const prune = readWorkflow('prune-catalog.yml');
    assert.match(prune, /cron: '0 7 \* \* \*'/);
    assert.match(prune, /prune: true/);
    assert.match(prune, /compose: false/);
    assert.match(prune, /inputs\.execute/);

    const compose = readWorkflow('compose-catalog.yml');
    assert.match(compose, /cron: '15 \* \* \* \*'/);
    assert.match(compose, /allow-empty: true/);
    assert.match(compose, /group: compose-catalog/);
    assert.doesNotMatch(compose, /samples-estate-compose/);
  });
});
