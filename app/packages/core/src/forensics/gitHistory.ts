export interface GitLineStats {
  added: number;
  removed: number;
}

export interface GitCommit {
  hash: string;
  authorEmail: string;
  authorDate: Date;
  paths: string[];
  /** Per-path line adds/removes when git numstat is available. */
  lineStats?: Readonly<Record<string, GitLineStats>>;
}

export interface FileHistoryTraits {
  path: string;
  churn: number;
  /** Sum of added + removed lines across commits (when numstat is available). */
  lineChurn?: number;
  churnByWeek?: number[];
  authorCount: number;
  topAuthorPercent: number;
  authors: { email: string; commits: number }[];
  /** Commit hashes that touched this file (within the analysis window). */
  commitHashes: string[];
}

export interface CoupledPair {
  a: string;
  b: string;
  score: number;
  sharedCommits: number;
}

export interface AggregateFileHistoryOptions {
  sinceDays?: number;
  /** When set, only commits within this window (days) count toward churn/authors. */
  windowDays?: number;
  /** Clock anchor for week bucketing (defaults to now). */
  referenceDate?: Date;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

/**
 * Keep commits whose authorDate falls within [referenceDate - windowDays, referenceDate].
 */
export function filterCommitsInWindow(
  commits: readonly GitCommit[],
  windowDays: number,
  referenceDate: Date = new Date()
): GitCommit[] {
  const windowStart = new Date(referenceDate.getTime() - windowDays * MS_PER_DAY);
  return commits.filter(
    commit => commit.authorDate >= windowStart && commit.authorDate <= referenceDate
  );
}

/**
 * Bucket commit touches for a single file into weekly churn counts.
 * Index 0 is the oldest week in the lookback window.
 */
export function computeChurnByWeek(
  commits: readonly GitCommit[],
  path: string,
  sinceDays: number,
  referenceDate: Date = new Date()
): number[] {
  const weekCount = Math.max(1, Math.ceil(sinceDays / 7));
  const buckets = new Array<number>(weekCount).fill(0);
  const windowStart = new Date(referenceDate.getTime() - sinceDays * MS_PER_DAY);

  for (const commit of commits) {
    if (!commit.paths.includes(path)) continue;
    if (commit.authorDate < windowStart) continue;
    const weekIndex = Math.min(
      weekCount - 1,
      Math.floor((commit.authorDate.getTime() - windowStart.getTime()) / MS_PER_WEEK)
    );
    buckets[weekIndex] += 1;
  }

  return buckets;
}

/**
 * Aggregate per-file churn and authorship from an in-memory commit list.
 */
export function aggregateFileHistory(
  commits: readonly GitCommit[],
  paths: readonly string[],
  options: AggregateFileHistoryOptions = {}
): FileHistoryTraits[] {
  const referenceDate = options.referenceDate ?? new Date();
  const effectiveCommits =
    options.windowDays != null
      ? filterCommitsInWindow(commits, options.windowDays, referenceDate)
      : commits;

  const pathSet = new Set(paths);
  const byPath = new Map<
    string,
    { hashes: Set<string>; authors: Map<string, number>; lineChurn: number }
  >();

  for (const path of paths) {
    byPath.set(path, { hashes: new Set(), authors: new Map(), lineChurn: 0 });
  }

  for (const commit of effectiveCommits) {
    const touched = new Set(commit.paths.filter(p => pathSet.has(p)));
    for (const path of touched) {
      const entry = byPath.get(path);
      if (!entry) continue;
      entry.hashes.add(commit.hash);
      entry.authors.set(commit.authorEmail, (entry.authors.get(commit.authorEmail) ?? 0) + 1);
      const stats = commit.lineStats?.[path];
      if (stats) {
        entry.lineChurn += stats.added + stats.removed;
      }
    }
  }

  const referenceDateForWeeks = options.referenceDate ?? new Date();

  return paths.map(path => {
    const entry = byPath.get(path)!;
    const churn = entry.hashes.size;
    const authorCount = entry.authors.size;
    let topAuthorPercent = 0;
    if (churn > 0 && authorCount > 0) {
      let maxCommits = 0;
      for (const count of entry.authors.values()) {
        if (count > maxCommits) maxCommits = count;
      }
      topAuthorPercent = maxCommits / churn;
    }
    const churnByWeek =
      options.sinceDays != null
        ? computeChurnByWeek(commits, path, options.sinceDays, referenceDateForWeeks)
        : undefined;
    const authors = [...entry.authors.entries()]
      .map(([email, commits]) => ({ email, commits }))
      .sort((a, b) => b.commits - a.commits);
    return {
      path,
      churn,
      ...(entry.lineChurn > 0 ? { lineChurn: entry.lineChurn } : {}),
      churnByWeek,
      authorCount,
      topAuthorPercent,
      authors,
      commitHashes: [...entry.hashes],
    };
  });
}
