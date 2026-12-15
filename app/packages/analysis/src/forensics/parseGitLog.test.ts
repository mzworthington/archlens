import { describe, expect, it } from 'vitest';
import { GIT_LOG_RECORD_SEP, parseGitLogOutput } from './parseGitLog';

describe('parseGitLogOutput', () => {
  it('parses --name-only path lists without lineStats', () => {
    const stdout = [
      `${GIT_LOG_RECORD_SEP}abc123`,
      'dev@example.com',
      '2026-01-02T03:04:05Z',
      'src/pay.ts',
      'src/ledger.ts',
      '',
    ].join('\n');

    expect(parseGitLogOutput(stdout)).toEqual([
      {
        hash: 'abc123',
        authorEmail: 'dev@example.com',
        authorDate: new Date('2026-01-02T03:04:05Z'),
        paths: ['src/pay.ts', 'src/ledger.ts'],
      },
    ]);
  });

  it('parses --numstat rows when present', () => {
    const stdout = [
      `${GIT_LOG_RECORD_SEP}def456`,
      'dev@example.com',
      '2026-01-02T03:04:05Z',
      '3\t1\tsrc/pay.ts',
      '',
    ].join('\n');

    const commits = parseGitLogOutput(stdout);
    expect(commits[0]?.paths).toEqual(['src/pay.ts']);
    expect(commits[0]?.lineStats).toEqual({ 'src/pay.ts': { added: 3, removed: 1 } });
  });
});
