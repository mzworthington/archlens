import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('editor compile', () => {
  it('bakes POSTHOG_TOKEN into dist/extension.js', () => {
    const result = spawnSync(process.execPath, ['scripts/compile.mjs'], {
      cwd: packageRoot,
      env: { ...process.env, POSTHOG_TOKEN: 'phc_bake_test_token' },
      encoding: 'utf8',
    });

    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(path.join(packageRoot, 'dist/extension.js'), 'utf8')).toContain(
      'phc_bake_test_token'
    );
  });
});
