#!/usr/bin/env node
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(__dirname, 'ci.yml'), 'utf8');
const release = fs.readFileSync(path.join(__dirname, 'vscode-release.yml'), 'utf8');

function jobBody(source, jobName) {
  const start = source.search(new RegExp(`^  ${jobName}:`, 'm'));
  assert.ok(start >= 0, `workflow must define job ${jobName}`);
  const fromJob = source.slice(start);
  const nextJob = fromJob.search(/\n  [A-Za-z][A-Za-z0-9_-]*:/);
  return nextJob === -1 ? fromJob : fromJob.slice(0, nextJob);
}

describe('Visual Studio Marketplace publish', () => {
  it('publishes one compiled build as a pre-release, then as stable after approval', () => {
    assert.doesNotMatch(yaml, /publish_vscode_stable:/);
    assert.doesNotMatch(yaml, /rev-list --count/);
    assert.doesNotMatch(yaml, /package-vscode-stable:/);
    assert.doesNotMatch(yaml, /version="0\.[23]\.\$\{patch\}"/);

    const build = jobBody(yaml, 'package-vscode');
    assert.match(build, /pnpm --filter \.\/packages\/vscode compile/);
    assert.match(build, /name: archlens-vscode-build/);
    assert.doesNotMatch(build, /npm pkg set version/);

    const preRelease = jobBody(yaml, 'publish-vscode-marketplace');
    assert.match(preRelease, /archlens-vscode-build/);
    assert.match(preRelease, /nextExtensionVersion\.ts/);
    assert.match(preRelease, /package --pre-release --no-dependencies/);
    assert.match(preRelease, /publish --oidc --pre-release --packagePath/);
    assert.match(preRelease, /name: archlens-vscode-release-version/);
    assert.match(preRelease, /group: vscode-marketplace-publish/);
    assert.doesNotMatch(preRelease, /environment:/);

    assert.match(release, /workflows: \['CI & Deployment Pipeline'\]/);
    assert.match(release, /name: vscode-marketplace/);
    const approve = jobBody(release, 'approve-vscode-marketplace');
    assert.match(approve, /environment:/);
    assert.doesNotMatch(approve, /id-token: write/);

    const stable = jobBody(release, 'publish-vscode-marketplace-stable');
    assert.match(stable, /needs: approve-vscode-marketplace/);
    assert.match(stable, /archlens-vscode-build/);
    assert.match(stable, /ARCHLENS_VSIX_REQUIRE_LATEST/);
    assert.match(stable, /package --no-dependencies --allow-missing-repository/);
    assert.match(stable, /publish --oidc --packagePath/);
    assert.doesNotMatch(stable, /--pre-release/);
    assert.doesNotMatch(stable, /environment:/);
    assert.match(stable, /group: vscode-marketplace-publish/);
  });
});
