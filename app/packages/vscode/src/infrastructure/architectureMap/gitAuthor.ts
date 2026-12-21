import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Read `git config user.name` in the workspace for standalone comment attribution. */
export async function readGitUserName(workspaceRoot?: string): Promise<string | undefined> {
  if (!workspaceRoot) return undefined;
  try {
    const { stdout } = await execFileAsync('git', ['config', 'user.name'], {
      cwd: workspaceRoot,
      encoding: 'utf8',
      timeout: 1500,
    });
    const trimmed = stdout.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  } catch {
    return undefined;
  }
}
