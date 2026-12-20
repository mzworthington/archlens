#!/usr/bin/env node
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(__dirname, 'ci.yml'), 'utf8');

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
    assert.match(build, /POSTHOG_TOKEN: \$\{\{ secrets\.POSTHOG_TOKEN \}\}/);
    assert.match(build, /name: archlens-vscode-build/);
    assert.doesNotMatch(build, /npm pkg set version/);

    const restore = fs.readFileSync(
      path.join(__dirname, '../actions/restore-vscode-build/action.yml'),
      'utf8'
    );
    assert.match(restore, /name: archlens-vscode-build/);
    assert.match(restore, /restore-vscode-build\.sh/);

    const preRelease = jobBody(yaml, 'publish-vscode-marketplace');
    assert.match(preRelease, /restore-vscode-build/);
    assert.match(preRelease, /publish-vscode-marketplace\.sh pre-release/);
    assert.match(preRelease, /group: vscode-marketplace-publish/);
    assert.doesNotMatch(preRelease, /environment:/);
    assert.doesNotMatch(preRelease, /npx --yes @vscode\/vsce/);
    assert.doesNotMatch(yaml, /vscode-release\.yml/);
    assert.equal(fs.existsSync(path.join(__dirname, 'vscode-release.yml')), false);

    const script = fs.readFileSync(
      path.join(__dirname, '../../bin/publish-vscode-marketplace.sh'),
      'utf8'
    );
    assert.match(script, /nextExtensionVersion\.ts/);
    assert.match(script, /package --pre-release --no-dependencies/);
    assert.match(script, /publish --oidc --pre-release --packagePath/);
    assert.match(script, /package --no-dependencies --allow-missing-repository/);
    assert.match(script, /publish --oidc --packagePath/);
    assert.match(script, /ARCHLENS_VSIX_REQUIRE_LATEST/);
    assert.match(preRelease, /ARCHLENS_VSIX_RUN_NUMBER/);
    assert.doesNotMatch(preRelease, /needs: \[[^\]]*smoke/);

    const approve = jobBody(yaml, 'approve-vscode-marketplace');
    assert.match(approve, /needs: \[publish-vscode-marketplace, smoke\]/);
    assert.match(approve, /needs\.smoke\.result == 'success'/);
    assert.match(approve, /name: vscode-marketplace/);
    assert.doesNotMatch(approve, /id-token: write/);

    const stable = jobBody(yaml, 'publish-vscode-marketplace-stable');
    assert.match(
      stable,
      /needs: \[approve-vscode-marketplace, publish-vscode-marketplace, package-vscode, smoke\]/
    );
    assert.match(stable, /needs\.smoke\.result == 'success'/);
    assert.match(stable, /restore-vscode-build/);
    assert.match(stable, /publish-vscode-marketplace\.sh stable/);
    assert.match(stable, /needs\.publish-vscode-marketplace\.outputs\.version/);
    assert.doesNotMatch(stable, /npx --yes @vscode\/vsce/);
    assert.doesNotMatch(stable, /environment:/);
    assert.match(stable, /group: vscode-marketplace-publish/);
    assert.match(stable, /ARCHLENS_VSIX_RUN_NUMBER/);
    assert.doesNotMatch(stable, /archlens-vscode-stable/);
  });

  it('publishes Open VSX in parallel with the approved Marketplace stable release', () => {
    const openVsx = jobBody(yaml, 'publish-open-vsx');
    assert.match(
      openVsx,
      /needs: \[approve-vscode-marketplace, publish-vscode-marketplace, package-vscode, smoke\]/
    );
    assert.match(openVsx, /needs\.approve-vscode-marketplace\.result == 'success'/);
    assert.match(openVsx, /needs\.smoke\.result == 'success'/);
    assert.match(openVsx, /restore-vscode-build/);
    assert.match(openVsx, /group: open-vsx-publish/);
    assert.match(openVsx, /cancel-in-progress: false/);
    assert.match(openVsx, /publish-open-vsx\.sh/);
    assert.match(openVsx, /id-token: write/);
    assert.match(openVsx, /ARCHLENS_VSIX_RUN_NUMBER/);
    assert.match(openVsx, /needs\.publish-vscode-marketplace\.outputs\.version/);
    assert.doesNotMatch(openVsx, /needs: \[publish-vscode-marketplace-stable\]/);
    assert.doesNotMatch(openVsx, /download-artifact/);
    assert.doesNotMatch(openVsx, /secrets\.OPEN_VSX_API_KEY/);
    assert.doesNotMatch(openVsx, /environment:/);
    assert.doesNotMatch(openVsx, /--pre-release/);
    assert.doesNotMatch(yaml, /publish-open-vsx-pre-release:/);

    const script = fs.readFileSync(path.join(__dirname, '../../bin/publish-open-vsx.sh'), 'utf8');
    assert.match(script, /nextExtensionVersion\.ts/);
    assert.match(script, /package --no-dependencies --allow-missing-repository/);
    assert.match(script, /ovsx@1\.5\.0/);
    assert.match(script, /publish .*--skip-duplicate/);
    assert.match(script, /--trusted-publishing/);
    assert.match(script, /unset OPEN_VSX_API_KEY OVSX_PAT/);
    assert.doesNotMatch(script, /OVSX_PAT="\$token"/);
    assert.match(script, /ARCHLENS_VSIX_REQUIRE_LATEST/);
  });
});
