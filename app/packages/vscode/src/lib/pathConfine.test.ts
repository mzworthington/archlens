import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { confinePathToRoot } from './pathConfine';

describe('confinePathToRoot', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects parent segments and symlink escapes', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'archlens-confine-'));
    dirs.push(root);
    const outside = mkdtempSync(path.join(tmpdir(), 'archlens-confine-out-'));
    dirs.push(outside);
    writeFileSync(path.join(outside, 'secret.ts'), 'secret\n');
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'a.ts'), 'export {}\n');
    symlinkSync(outside, path.join(root, 'src', 'link'));

    expect(confinePathToRoot(root, 'src/a.ts')).toBe(realpathSync(path.join(root, 'src', 'a.ts')));
    expect(confinePathToRoot(root, '../secret.ts')).toBeUndefined();
    expect(confinePathToRoot(root, 'src/link/secret.ts')).toBeUndefined();
  });
});
