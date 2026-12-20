'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'publish-open-vsx.sh');

describe('publish-open-vsx', () => {
  it('packages the restored build and publishes it to Open VSX with trusted publishing', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-open-vsx-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${log}"
printf 'pat=%s\\n' "\${OVSX_PAT:-}" >> "${log}"
if [[ "$*" == *' package '* ]]; then
  printf 'vsix' > "${work}/app/packages/vscode/archlens-ide-companion-0.3.924.vsix"
fi
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'node'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'node %s\\n' "$*" >> "${log}"
printf '0.3.924'
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'npm'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'npm %s\\n' "$*" >> "${log}"
`,
      { mode: 0o755 }
    );
    fs.mkdirSync(path.join(work, 'app/packages/vscode'), { recursive: true });
    fs.writeFileSync(
      path.join(work, 'app/packages/vscode/package.json'),
      JSON.stringify({ name: 'archlens-ide-companion', version: '0.3.920' })
    );

    const env = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      ARCHLENS_ROOT: work,
      ARCHLENS_VSIX_REQUIRE_LATEST: '0.3.923',
      GITHUB_SHA: 'abc123',
      GITHUB_OUTPUT: path.join(work, 'github-output'),
      GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
    };
    delete env.OPEN_VSX_API_KEY;
    delete env.OVSX_PAT;

    const result = spawnSync('bash', [script], {
      cwd: work,
      encoding: 'utf8',
      env,
    });

    assert.equal(result.status, 0, result.stderr);
    const commands = fs.readFileSync(log, 'utf8');
    assert.match(commands, /nextExtensionVersion\.ts/);
    assert.match(commands, /package --no-dependencies --allow-missing-repository/);
    assert.doesNotMatch(commands, /package --pre-release/);
    assert.match(commands, /--yes ovsx@1\.5\.0 publish /);
    assert.match(commands, /archlens-ide-companion-0\.3\.924\.vsix/);
    assert.match(commands, /--skip-duplicate/);
    assert.match(commands, /--trusted-publishing/);
    assert.doesNotMatch(commands, /--pre-release/);
    assert.match(commands, /pat=$/m);
    assert.doesNotMatch(commands, /pat=.+/);
    assert.match(fs.readFileSync(path.join(work, 'summary'), 'utf8'), /0\.3\.924/);
  });

  it('ignores a leftover Open VSX access token so trusted publishing is used', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-open-vsx-token-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${log}"
printf 'pat=%s\\n' "\${OVSX_PAT:-}" >> "${log}"
if [[ "$*" == *' package '* ]]; then
  printf 'vsix' > "${work}/app/packages/vscode/archlens-ide-companion-0.3.924.vsix"
fi
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'node'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '0.3.924'
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'npm'),
      `#!/usr/bin/env bash
set -euo pipefail
`,
      { mode: 0o755 }
    );
    fs.mkdirSync(path.join(work, 'app/packages/vscode'), { recursive: true });
    fs.writeFileSync(
      path.join(work, 'app/packages/vscode/package.json'),
      JSON.stringify({ name: 'archlens-ide-companion', version: '0.3.920' })
    );

    const result = spawnSync('bash', [script], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        ARCHLENS_ROOT: work,
        ARCHLENS_VSIX_REQUIRE_LATEST: '0.3.923',
        OPEN_VSX_API_KEY: 'test-open-vsx-token',
        OVSX_PAT: 'test-open-vsx-token',
        GITHUB_SHA: 'abc123',
        GITHUB_OUTPUT: path.join(work, 'github-output'),
        GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
      },
    });

    assert.equal(result.status, 0, result.stderr);
    const commands = fs.readFileSync(log, 'utf8');
    assert.match(commands, /--trusted-publishing/);
    assert.match(commands, /pat=$/m);
    assert.doesNotMatch(commands, /test-open-vsx-token/);
    assert.doesNotMatch(result.stdout, /test-open-vsx-token/);
    assert.doesNotMatch(result.stderr, /test-open-vsx-token/);
  });

  it('skips Open VSX when a newer Marketplace pre-release is already published', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-open-vsx-skip-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${log}"
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'node'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'node %s\\n' "$*" >> "${log}"
echo 'SUPERSEDED latest=0.3.925 expected=0.3.923' >&2
exit 10
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'npm'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'npm %s\\n' "$*" >> "${log}"
`,
      { mode: 0o755 }
    );
    fs.mkdirSync(path.join(work, 'app/packages/vscode'), { recursive: true });
    fs.writeFileSync(
      path.join(work, 'app/packages/vscode/package.json'),
      JSON.stringify({ name: 'archlens-ide-companion', version: '0.3.920' })
    );

    const env = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      ARCHLENS_ROOT: work,
      ARCHLENS_VSIX_REQUIRE_LATEST: '0.3.923',
      GITHUB_SHA: 'abc123',
      GITHUB_OUTPUT: path.join(work, 'github-output'),
      GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
    };
    delete env.OPEN_VSX_API_KEY;
    delete env.OVSX_PAT;

    const result = spawnSync('bash', [script], {
      cwd: work,
      encoding: 'utf8',
      env,
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(log) ? fs.readFileSync(log, 'utf8').includes('publish') : false, false);
    assert.match(fs.readFileSync(path.join(work, 'github-output'), 'utf8'), /skipped=true/);
  });
});
