import { describe, expect, it } from 'vitest';
import {
  annotateAndSortCoupledFiles,
  computeTemporalCoupling,
  couplingScore,
  isHiddenTemporalCoupling,
} from './temporalCoupling';
import type { GitCommit } from './gitHistory';

describe('couplingScore', () => {
  it('uses Jaccard-style formula', () => {
    expect(couplingScore(6, 7, 6)).toBeCloseTo(6 / 7, 5);
  });

  it('returns 0 when denominator is non-positive', () => {
    expect(couplingScore(0, 0, 0)).toBe(0);
  });
});

describe('computeTemporalCoupling', () => {
  function commit(hash: string, paths: string[]): GitCommit {
    return {
      hash,
      authorEmail: 'a@example.com',
      authorDate: new Date('2026-01-01'),
      paths,
    };
  }

  it('flags pairs above threshold with enough shared commits', () => {
    const shared = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
    const commits: GitCommit[] = [
      ...shared.map(h => commit(h, ['a.ts', 'b.ts'])),
      commit('c7', ['a.ts']),
    ];
    // a: 7, b: 6, shared: 6 → 6/(7+6-6)=6/7≈0.857
    const pairs = computeTemporalCoupling(commits, {
      minSharedCommits: 5,
      couplingThreshold: 0.75,
    });
    expect(pairs).toEqual([{ a: 'a.ts', b: 'b.ts', score: 6 / 7, sharedCommits: 6 }]);
  });

  it('excludes pairs below shared-commit floor', () => {
    const commits = [
      commit('c1', ['a.ts', 'b.ts']),
      commit('c2', ['a.ts', 'b.ts']),
      commit('c3', ['a.ts', 'b.ts']),
    ];
    const pairs = computeTemporalCoupling(commits, {
      minSharedCommits: 5,
      couplingThreshold: 0.5,
    });
    expect(pairs).toEqual([]);
  });

  it('skips commits that exceed maxFilesPerCommitForCoupling', () => {
    const smallShared = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
    const megaPaths = ['a.ts', 'b.ts', ...Array.from({ length: 60 }, (_, i) => `bulk-${i}.ts`)];
    const commits: GitCommit[] = [
      ...smallShared.map(h => commit(h, ['a.ts', 'b.ts'])),
      commit('mega', megaPaths),
      commit('c7', ['a.ts']),
    ];
    const pairs = computeTemporalCoupling(commits, {
      minSharedCommits: 5,
      couplingThreshold: 0.75,
      maxFilesPerCommitForCoupling: 50,
    });
    expect(pairs).toEqual([{ a: 'a.ts', b: 'b.ts', score: 6 / 7, sharedCommits: 6 }]);
  });

  it('does not cap commits when maxFilesPerCommitForCoupling is 0', () => {
    const paths = ['a.ts', 'b.ts', ...Array.from({ length: 60 }, (_, i) => `bulk-${i}.ts`)];
    const commits = Array.from({ length: 6 }, (_, i) => commit(`c${i}`, paths));
    const capped = computeTemporalCoupling(commits, {
      minSharedCommits: 5,
      couplingThreshold: 0.75,
      maxFilesPerCommitForCoupling: 50,
    });
    const uncapped = computeTemporalCoupling(commits, {
      minSharedCommits: 5,
      couplingThreshold: 0.75,
      maxFilesPerCommitForCoupling: 0,
    });
    expect(capped).toEqual([]);
    expect(uncapped).toContainEqual({ a: 'a.ts', b: 'b.ts', score: 1, sharedCommits: 6 });
  });

  it('identifies and prioritizes hidden temporal coupling without direct imports', () => {
    const imported = new Set(['src/direct.ts']);

    expect(
      isHiddenTemporalCoupling({ path: 'src/direct.ts', score: 0.9, sharedCommits: 5 }, imported)
    ).toBe(false);
    expect(
      isHiddenTemporalCoupling({ path: 'src/hidden.ts', score: 0.45, sharedCommits: 1 }, imported)
    ).toBe(true);
    expect(
      isHiddenTemporalCoupling({ path: 'src/weak.ts', score: 0.2, sharedCommits: 1 }, imported)
    ).toBe(false);

    const sorted = annotateAndSortCoupledFiles(
      [
        { path: 'src/direct.ts', score: 0.9, sharedCommits: 5 },
        { path: 'src/hidden.ts', score: 0.5, sharedCommits: 3 },
      ],
      imported
    );
    expect(sorted.map(entry => ({ path: entry.path, isHidden: entry.isHidden }))).toEqual([
      { path: 'src/hidden.ts', isHidden: true },
      { path: 'src/direct.ts', isHidden: false },
    ]);
  });
});
