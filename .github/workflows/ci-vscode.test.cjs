#!/usr/bin/env node
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(__dirname, 'ci.yml'), 'utf8');

function jobBody(jobName) {
  const start = yaml.search(new RegExp(`^  ${jobName}:`, 'm'));
  assert.ok(start >= 0, `ci.yml must define job ${jobName}`);
  const fromJob = yaml.slice(start);
  const nextJob = fromJob.search(/\n  [A-Za-z][A-Za-z0-9_-]*:/);
  return nextJob === -1 ? fromJob : fromJob.slice(0, nextJob);
}

describe('Visual Studio Marketplace publish', () => {
  it('publishes a stable VSIX only from a main workflow_dispatch with preview off', () => {
    assert.match(yaml, /publish_vscode_stable:/);
    assert.match(yaml, /publish_vscode_stable:[\s\S]*?default:\s*false/);

    const preReleasePackage = jobBody('package-vscode');
    assert.match(preReleasePackage, /version="0\.3\.\$\{patch\}"/);
    assert.match(preReleasePackage, /package:pre-release/);
    assert.doesNotMatch(preReleasePackage, /preview=false/);

    const stablePackage = jobBody('package-vscode-stable');
    assert.match(
      stablePackage,
      /github\.event_name == 'workflow_dispatch' && inputs\.publish_vscode_stable/
    );
    assert.match(stablePackage, /version="0\.2\.\$\{patch\}"/);
    assert.match(stablePackage, /j\.preview=false/);
    assert.match(stablePackage, /package:release/);
    assert.doesNotMatch(stablePackage, /--pre-release/);

    const stablePublish = jobBody('publish-vscode-marketplace-stable');
    assert.match(
      stablePublish,
      /github\.event_name == 'workflow_dispatch' && inputs\.publish_vscode_stable/
    );
    assert.match(stablePublish, /publish --oidc --packagePath/);
    assert.doesNotMatch(stablePublish, /--pre-release/);
    assert.doesNotMatch(stablePublish, /environment:/);

    const preReleasePublish = jobBody('publish-vscode-marketplace');
    assert.match(preReleasePublish, /publish --oidc --pre-release/);
    assert.doesNotMatch(preReleasePublish, /environment:/);
  });
});
