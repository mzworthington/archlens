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

describe('Production deploy concurrency', () => {
  it('keeps Pages, collab, and smoke on one production group', () => {
    for (const jobName of ['deploy-cloudflare', 'deploy-collab', 'smoke']) {
      const body = jobBody(yaml, jobName);
      assert.match(body, /group: production\n/);
      assert.match(body, /cancel-in-progress: false/);
      assert.doesNotMatch(body, /group: production-(pages|collab|smoke)/);
    }
  });

  it('holds stable extension releases until production smoke passes', () => {
    const preRelease = jobBody(yaml, 'publish-vscode-marketplace');
    assert.doesNotMatch(preRelease, /\bsmoke\b/);

    for (const jobName of [
      'approve-vscode-marketplace',
      'publish-vscode-marketplace-stable',
      'publish-open-vsx',
    ]) {
      const body = jobBody(yaml, jobName);
      assert.match(body, /needs: \[[^\]]*smoke[^\]]*\]/);
      assert.match(body, /needs\.smoke\.result == 'success'/);
    }
  });
});
