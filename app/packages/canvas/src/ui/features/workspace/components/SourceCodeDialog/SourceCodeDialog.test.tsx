import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SourceCodeDialog } from './SourceCodeDialog';

vi.mock('./useSourceCodeDialog', () => ({
  useSourceCodeDialog: vi.fn(),
}));

vi.mock('./HighlightedSourceCode', () => ({
  HighlightedSourceCode: ({ content }: { content: string }) => (
    <pre data-testid="source-code-content">
      <code>{content}</code>
    </pre>
  ),
}));

import { useSourceCodeDialog } from './useSourceCodeDialog';

const mockedHook = vi.mocked(useSourceCodeDialog);

describe('SourceCodeDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    mockedHook.mockReturnValue({
      result: {
        ok: true,
        content: 'export const answer = 42;',
        origin: 'remote',
        filepath: 'src/answer.ts',
        viewerUrl: 'https://github.com/org/repo/blob/abc/src/answer.ts',
        rawUrl: 'https://raw.githubusercontent.com/org/repo/abc/src/answer.ts',
      },
      loading: false,
      reload: vi.fn(),
    });
  });

  it('renders nothing when closed', () => {
    render(
      <SourceCodeDialog
        isOpen={false}
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );
    expect(screen.queryByTestId('source-code-dialog')).not.toBeInTheDocument();
  });

  it('shows loaded source content when open', async () => {
    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
        source={{
          remoteUrl: 'https://github.com/org/repo',
          scannedAtCommit: 'abc',
        }}
      />
    );

    expect(screen.getByTestId('source-code-dialog')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('source-code-content')).toHaveTextContent(
        'export const answer = 42;'
      );
    });
    expect(screen.getByLabelText('Open in repository browser')).toHaveAttribute(
      'href',
      'https://github.com/org/repo/blob/abc/src/answer.ts'
    );
  });

  it('shows scan system name when present on provenance', () => {
    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
        source={{
          remoteUrl: 'https://github.com/org/repo',
          scannedAtCommit: 'abc',
          systemName: 'frontend-api',
        }}
      />
    );

    expect(screen.getByText('System · frontend-api')).toBeInTheDocument();
  });

  it('renders informative helper card when source preview is unavailable', () => {
    mockedHook.mockReturnValue({
      result: {
        ok: false,
        error: 'HTTP 404',
        viewerUrl: 'https://github.com/org/repo/blob/abc/src/answer.ts',
      },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    expect(screen.getByText('Source code preview unavailable')).toBeInTheDocument();
    expect(screen.getByText(/public repositories/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /Open in repository browser/i }).length
    ).toBeGreaterThan(0);
  });

  it('does not render a link when the viewer URL is a javascript: payload', () => {
    mockedHook.mockReturnValue({
      result: {
        ok: false,
        error: 'HTTP 404',
        viewerUrl: 'javascript:alert(1)',
      },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not offer PAT settings and still links to the remote when preview fails', () => {
    mockedHook.mockReturnValue({
      result: {
        ok: false,
        error: 'ArchLens can only render public repositories. (HTTP 404)',
        viewerUrl: 'https://github.com/org/repo/blob/abc/src/answer.ts',
      },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    expect(screen.queryByRole('button', { name: /Add PAT/i })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('ghp_... or github_pat_...')).not.toBeInTheDocument();
    expect(screen.getByText(/can only render/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
    for (const link of screen.getAllByRole('link')) {
      expect(link).toHaveAttribute('href', 'https://github.com/org/repo/blob/abc/src/answer.ts');
    }
  });

  it('does not use a javascript: custom repo URL as a link href', () => {
    mockedHook.mockReturnValue({
      result: { ok: false, error: 'No remote' },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('https://github.com/owner/repo'), {
      target: { value: 'javascript:alert(1)' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & View Link/i }));

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('builds an https viewer link from a custom GitHub repo URL', () => {
    mockedHook.mockReturnValue({
      result: { ok: false, error: 'No remote' },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('https://github.com/owner/repo'), {
      target: { value: 'https://github.com/owner/repo' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & View Link/i }));

    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute('href', 'https://github.com/owner/repo/blob/main/src/answer.ts');
    }
  });

  it('ignores javascript: viewer URLs returned by the loader', () => {
    mockedHook.mockReturnValue({
      result: {
        ok: false,
        error: 'HTTP 404',
        viewerUrl: 'javascript:alert(1)',
      },
      loading: false,
      reload: vi.fn(),
    });

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
      />
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('allows navigating to upstream and downstream dependency files with Back/Forward history', () => {
    const onNavigateToFile = vi.fn();
    const upstream = [
      {
        entityRef: 'api',
        name: 'API Handler',
        filepath: 'src/api/handler.ts',
        nodeType: 'component' as const,
        direction: 'upstream' as const,
        hop: 1,
      },
    ];
    const downstream = [
      {
        entityRef: 'repo',
        name: 'User Repo',
        filepath: 'src/infra/userRepo.ts',
        nodeType: 'component' as const,
        direction: 'downstream' as const,
        hop: 1,
      },
    ];

    const { rerender } = render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
        upstreamDependencies={upstream}
        downstreamDependencies={downstream}
        onNavigateToFile={onNavigateToFile}
      />
    );

    fireEvent.click(screen.getByTestId('open-downstream-dependencies'));
    expect(screen.getByTestId('dependency-navigator-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('dependency-item-repo')).toBeInTheDocument();
    expect(screen.queryByTestId('dependency-item-api')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dependency-item-repo'));
    expect(onNavigateToFile).toHaveBeenCalledWith('src/infra/userRepo.ts', undefined);

    rerender(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/infra/userRepo.ts"
        isWorkspaceOpen={false}
        upstreamDependencies={upstream}
        downstreamDependencies={[]}
        onNavigateToFile={onNavigateToFile}
      />
    );

    const backButton = screen.getByTestId('source-history-back');
    expect(backButton).toBeEnabled();
    fireEvent.click(backButton);
    expect(onNavigateToFile).toHaveBeenLastCalledWith('src/answer.ts', undefined);
  });

  it('virtualizes huge dependency lists and filters instantly by search query', () => {
    const hugeUpstream = Array.from({ length: 500 }, (_, i) => ({
      entityRef: `caller-${i}`,
      name: i === 420 ? 'NeedleBillingController' : `CallerModule${i}`,
      filepath:
        i === 420 ? 'src/billing/needleBillingController.ts' : `src/callers/callerModule${i}.ts`,
      nodeType: 'component' as const,
      direction: 'upstream' as const,
      hop: 1,
    }));

    render(
      <SourceCodeDialog
        isOpen
        onClose={() => {}}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
        upstreamDependencies={hugeUpstream}
        downstreamDependencies={[]}
        onNavigateToFile={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('open-upstream-dependencies'));

    // Virtualized: renders only a small window of rows instead of all 500 DOM nodes
    const renderedOptions = screen.getAllByRole('option');
    expect(renderedOptions.length).toBeLessThan(25);
    expect(screen.getByTestId('dependency-count-summary')).toHaveTextContent('500 files');

    // Search narrows down immediately to the matching item at index 420
    fireEvent.change(screen.getByTestId('dependency-search-input'), {
      target: { value: 'needle billing' },
    });
    expect(screen.getByTestId('dependency-count-summary')).toHaveTextContent('1 of 500 matching');
    expect(screen.getByTestId('dependency-item-caller-420')).toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, Enter, Escape) inside the dependency drawer', () => {
    const onClose = vi.fn();
    const onNavigateToFile = vi.fn();
    const downstream = [
      {
        entityRef: 'first',
        name: 'First Dep',
        filepath: 'src/first.ts',
        nodeType: 'component' as const,
        direction: 'downstream' as const,
        hop: 1,
      },
      {
        entityRef: 'second',
        name: 'Second Dep',
        filepath: 'src/second.ts',
        nodeType: 'component' as const,
        direction: 'downstream' as const,
        hop: 2,
      },
    ];

    render(
      <SourceCodeDialog
        isOpen
        onClose={onClose}
        filepath="src/answer.ts"
        isWorkspaceOpen={false}
        upstreamDependencies={[]}
        downstreamDependencies={downstream}
        onNavigateToFile={onNavigateToFile}
      />
    );

    fireEvent.click(screen.getByTestId('open-downstream-dependencies'));
    // Switch to All hops so both 1-hop and 2-hop items are visible
    fireEvent.click(screen.getByTestId('dependency-scope-all'));

    const searchInput = screen.getByTestId('dependency-search-input');
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(onNavigateToFile).toHaveBeenCalledWith('src/second.ts', undefined);

    // Escape closes only the drawer, not the outer modal
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(screen.queryByTestId('dependency-navigator-drawer')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
