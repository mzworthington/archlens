'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'release-cli.sh');

describe('release-cli compile', () => {
  it('compiles the four CLI targets and writes release archives', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-cli-'));
    const bin = path.join(work, 'bin');
    const log = path.join(work, 'commands.log');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      path.join(bin, 'bun'),
      `#!/usr/bin/env bash
set -euo pipefail
printf 'bun %s\\n' "$*" >> "${log}"
outfile=""
for arg in "$@"; do
  case "$arg" in
    --outfile=*) outfile="\${arg#--outfile=}" ;;
  esac
done
if [[ -n "$outfile" ]]; then
  mkdir -p "$(dirname "$outfile")"
  printf 'bin' > "$outfile"
fi
`,
      { mode: 0o755 }
    );
    fs.mkdirSync(path.join(work, 'app/packages/cli/scripts'), { recursive: true });
    fs.writeFileSync(path.join(work, 'app/packages/cli/scripts/emitBuildVersion.ts'), '');
    fs.writeFileSync(path.join(work, 'app/packages/cli/scripts/copyTreeSitterWasms.ts'), '');
    fs.mkdirSync(path.join(work, 'app/packages/cli/src/cli'), { recursive: true });
    fs.writeFileSync(path.join(work, 'app/packages/cli/src/cli/archlens.ts'), '');

    const result = spawnSync('bash', [script, 'compile'], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        ARCHLENS_ROOT: work,
        ARCHLENS_VERSION: 'v0.1.9',
      },
    });

    assert.equal(result.status, 0, result.stderr + result.stdout);
    const commands = fs.readFileSync(log, 'utf8');
    assert.match(commands, /--target=bun-linux-x64/);
    assert.match(commands, /--target=bun-darwin-x64/);
    assert.match(commands, /--target=bun-darwin-arm64/);
    assert.match(commands, /--target=bun-windows-x64/);
    assert.equal(fs.existsSync(path.join(work, 'dist/archives/archlens-linux-x64.tar.gz')), true);
    assert.equal(fs.existsSync(path.join(work, 'dist/archives/archlens-windows-x64.zip')), true);
    assert.equal(fs.existsSync(path.join(work, 'dist/checksums.txt')), true);
  });
});
