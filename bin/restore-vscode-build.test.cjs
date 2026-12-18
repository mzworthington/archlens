'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'restore-vscode-build.sh');

describe('restore-vscode-build', () => {
  it('copies dist and media from a nested archlens-vscode-build artifact', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-restore-'));
    const artifact = path.join(work, 'artifact');
    fs.mkdirSync(path.join(artifact, 'archlens-vscode-build/dist'), { recursive: true });
    fs.mkdirSync(path.join(artifact, 'archlens-vscode-build/media'), { recursive: true });
    fs.writeFileSync(path.join(artifact, 'archlens-vscode-build/dist/extension.js'), 'compiled');
    fs.writeFileSync(path.join(artifact, 'archlens-vscode-build/media/icon.png'), 'icon');
    fs.mkdirSync(path.join(work, 'app/packages/vscode'), { recursive: true });

    const result = spawnSync('bash', [script, artifact], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, ARCHLENS_ROOT: work },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.readFileSync(path.join(work, 'app/packages/vscode/dist/extension.js'), 'utf8'),
      'compiled'
    );
    assert.equal(
      fs.readFileSync(path.join(work, 'app/packages/vscode/media/icon.png'), 'utf8'),
      'icon'
    );
  });

  it('copies dist and media when the artifact download is already flat', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archlens-restore-flat-'));
    const artifact = path.join(work, 'artifact');
    fs.mkdirSync(path.join(artifact, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(artifact, 'media'), { recursive: true });
    fs.writeFileSync(path.join(artifact, 'dist/extension.js'), 'flat');
    fs.writeFileSync(path.join(artifact, 'media/icon.png'), 'flat-icon');
    fs.mkdirSync(path.join(work, 'app/packages/vscode'), { recursive: true });

    const result = spawnSync('bash', [script, artifact], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, ARCHLENS_ROOT: work },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.readFileSync(path.join(work, 'app/packages/vscode/dist/extension.js'), 'utf8'),
      'flat'
    );
  });
});
