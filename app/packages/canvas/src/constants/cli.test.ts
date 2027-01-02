import { describe, expect, it } from 'vitest';
import { CLI_INSTALL_COMMAND } from './cli';

describe('CLI_INSTALL_COMMAND', () => {
  it('installs from a tagged release instead of mutable main', () => {
    expect(CLI_INSTALL_COMMAND).not.toMatch(/\/main\/scripts\/install\.sh/);
    expect(CLI_INSTALL_COMMAND).toMatch(/\/v0\.\d+\.\d+\/scripts\/install\.sh/);
    expect(CLI_INSTALL_COMMAND).toMatch(/--version v0\.\d+\.\d+/);
  });
});
