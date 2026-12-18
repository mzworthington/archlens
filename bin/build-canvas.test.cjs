'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'build-canvas.sh');

function runBuild(mode, extraEnv) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-canvas-'));
  const bin = path.join(work, 'bin');
  const log = path.join(work, 'commands.log');
  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, 'pnpm'),
    `#!/usr/bin/env bash
set -euo pipefail
{
  printf 'pnpm %s\\n' "$*"
  printf 'catalog=%s\\n' "\${VITE_REMOTE_CATALOG_BASE_URL-}"
  printf 'collab=%s\\n' "\${VITE_COLLAB_WS_URL-}"
  printf 'media=%s\\n' "\${VITE_DOCS_MEDIA_BASE_URL-}"
  printf 'chaos=%s\\n' "\${VITE_ADVICELENS_CHAOSLENS-}"
  printf 'posthog=%s\\n' "\${POSTHOG_HOST-}"
} >> "${log}"
`,
    { mode: 0o755 }
  );
  fs.mkdirSync(path.join(work, 'app'), { recursive: true });

  const result = spawnSync('bash', [script, mode], {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      ARCHLENS_ROOT: work,
      POSTHOG_TOKEN: 'token',
      ...extraEnv,
    },
  });
  return { result, log: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' };
}

describe('build-canvas', () => {
  it('builds a pull request Canvas without production catalog URLs', () => {
    const { result, log } = runBuild('verify', {
      GITHUB_REF: 'refs/heads/feature',
      GITHUB_EVENT_NAME: 'pull_request',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(log, /pnpm build/);
    assert.match(log, /catalog=\n/);
    assert.match(log, /collab=\n/);
    assert.doesNotMatch(log, /generate:schema/);
  });

  it('builds production Canvas with the hosted catalog and schema regenerate', () => {
    const { result, log } = runBuild('production', {
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'push',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(log, /pnpm generate:schema/);
    assert.match(log, /catalog=https:\/\/blueprints\.archlens\.dev\/estates\/samples\//);
    assert.match(log, /collab=wss:\/\/collab\.archlens\.dev/);
    assert.match(log, /posthog=https:\/\/a\.mzworthington\.co\.uk/);
  });
});
