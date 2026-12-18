'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'publish-vscode-marketplace.sh');

describe('publish-vscode-marketplace', () => {
  it('packages and publishes the restored build as a Marketplace pre-release', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-vsix-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${log}"
if [[ "$*" == *' package '* ]]; then
  printf 'vsix' > "${work}/app/packages/vscode/archlens-ide-companion-0.3.922.vsix"
fi
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'node'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'node %s\\n' "$*" >> "${log}"
printf '0.3.922'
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

    const result = spawnSync('bash', [script, 'pre-release'], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        ARCHLENS_ROOT: work,
        GITHUB_SHA: 'abc123',
        GITHUB_OUTPUT: path.join(work, 'github-output'),
        GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
      },
    });

    assert.equal(result.status, 0, result.stderr);
    const commands = fs.readFileSync(log, 'utf8');
    assert.match(commands, /nextExtensionVersion\.ts/);
    assert.match(commands, /package --pre-release --no-dependencies --allow-missing-repository/);
    assert.match(commands, /publish --oidc --pre-release --packagePath/);
    assert.match(fs.readFileSync(path.join(work, 'github-output'), 'utf8'), /version=0\.3\.922/);
  });

  it('skips stable when a newer pre-release is already published', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-vsix-skip-'));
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
echo 'SUPERSEDED latest=0.3.923 expected=0.3.922' >&2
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

    const result = spawnSync('bash', [script, 'stable'], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        ARCHLENS_ROOT: work,
        ARCHLENS_VSIX_REQUIRE_LATEST: '0.3.922',
        GITHUB_SHA: 'abc123',
        GITHUB_OUTPUT: path.join(work, 'github-output'),
        GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(log) ? fs.readFileSync(log, 'utf8').includes('publish') : false, false);
    assert.match(fs.readFileSync(path.join(work, 'github-output'), 'utf8'), /skipped=true/);
  });

  it('packages stable without the pre-release flag when this pre-release is still latest', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-vsix-stable-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${log}"
if [[ "$*" == *' package '* ]]; then
  printf 'vsix' > "${work}/app/packages/vscode/archlens-ide-companion-0.3.923.vsix"
fi
`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(bin, 'node'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'node %s\\n' "$*" >> "${log}"
printf '0.3.923'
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

    const result = spawnSync('bash', [script, 'stable'], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        ARCHLENS_ROOT: work,
        ARCHLENS_VSIX_REQUIRE_LATEST: '0.3.922',
        GITHUB_SHA: 'abc123',
        GITHUB_OUTPUT: path.join(work, 'github-output'),
        GITHUB_STEP_SUMMARY: path.join(work, 'summary'),
      },
    });

    assert.equal(result.status, 0, result.stderr);
    const commands = fs.readFileSync(log, 'utf8');
    assert.match(commands, /ARCHLENS_VSIX_REQUIRE_LATEST|nextExtensionVersion\.ts/);
    assert.match(commands, /package --no-dependencies --allow-missing-repository/);
    assert.doesNotMatch(commands, /package --pre-release/);
    assert.match(commands, /publish --oidc --packagePath/);
    assert.doesNotMatch(commands, /publish --oidc --pre-release/);
  });
});
