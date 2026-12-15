import type { GitCommit } from '@archlens/core/forensics';

/** Record separator keeps path lists unambiguous across commits. */
export const GIT_LOG_RECORD_SEP = '\x1e';

/**
 * Parse `git log` stdout using a record separator before each commit and either
 * `--name-only` paths or `--numstat` rows.
 */
export function parseGitLogOutput(stdout: string): GitCommit[] {
  const commits: GitCommit[] = [];
  const records = stdout.split(GIT_LOG_RECORD_SEP).filter(record => record.length > 0);

  for (const record of records) {
    const lines = record.replace(/^\n+/, '').split('\n');
    if (lines.length < 3) continue;
    const hash = lines[0]?.trim();
    const authorEmail = lines[1]?.trim();
    const authorDateRaw = lines[2]?.trim();
    if (!hash || !authorEmail || !authorDateRaw) continue;
    const authorDate = new Date(authorDateRaw);
    if (Number.isNaN(authorDate.getTime())) continue;

    const paths: string[] = [];
    const lineStats: Record<string, { added: number; removed: number }> = {};

    for (let i = 3; i < lines.length; i += 1) {
      const line = lines[i]?.trim().replace(/\\/g, '/');
      if (!line) continue;

      const numstatMatch = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
      if (numstatMatch) {
        const added = numstatMatch[1] === '-' ? 0 : Number(numstatMatch[1]);
        const removed = numstatMatch[2] === '-' ? 0 : Number(numstatMatch[2]);
        const filePath = numstatMatch[3]?.trim();
        if (filePath) {
          paths.push(filePath);
          lineStats[filePath] = { added, removed };
        }
        continue;
      }

      paths.push(line);
    }

    commits.push({
      hash,
      authorEmail,
      authorDate,
      paths,
      ...(Object.keys(lineStats).length > 0 ? { lineStats } : {}),
    });
  }

  return commits;
}
