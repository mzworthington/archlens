import { describe, expect, it } from 'vitest';
import { NO_GIT_HOTSPOTS_COPY, TRUST_COPY } from '../domain';
import { host } from '../testHost';
import { showHotspots } from './handler';

describe('show hotspots command', () => {
  it('does not look for git history while the workspace is untrusted', async () => {
    const editor = host({ trusted: false, map: true, workspaceRoot: '/repo', git: true });

    await showHotspots(editor);

    expect(editor.messages).toEqual([TRUST_COPY]);
    expect(editor.calls).not.toContain('git:/repo');
    expect(editor.calls).not.toContain('hotspots:true');
  });

  it('leaves the diagram alone when the folder has no git history', async () => {
    const editor = host({ trusted: true, map: true, workspaceRoot: '/repo', git: false });

    await showHotspots(editor);

    expect(editor.messages).toEqual([NO_GIT_HOTSPOTS_COPY]);
    expect(editor.calls).toContain('git:/repo');
    expect(editor.calls).not.toContain('hotspots:true');
  });

  it('turns hotspot marks on when the folder has git history', async () => {
    const editor = host({ trusted: true, map: true, workspaceRoot: '/repo', git: true });

    await showHotspots(editor);

    expect(editor.messages).toEqual([]);
    expect(editor.calls).toContain('hotspots:true');
  });

  it('turns hotspot marks off without reading git again', async () => {
    const editor = host({
      trusted: true,
      map: true,
      workspaceRoot: '/repo',
      git: true,
      hotspotsOn: true,
    });

    await showHotspots(editor);

    expect(editor.calls).toContain('hotspots:false');
    expect(editor.calls).not.toContain('git:/repo');
  });
});
