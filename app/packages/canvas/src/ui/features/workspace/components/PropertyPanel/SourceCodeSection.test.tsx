import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ExtensionPreviewProvider } from '../../extensionPreview';
import { useBlueprintStore } from '../../../../../application/store/store';
import { SourceCodeSection } from './SourceCodeSection';
import type { SourceProvenance } from '@archlens/core';

describe('SourceCodeSection', () => {
  const source: SourceProvenance = {
    remoteUrl: 'https://github.com/org/repo',
    scannedAtCommit: 'main',
  };

  it('renders null when no filepath is provided', () => {
    const { container } = render(<SourceCodeSection />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders source code section with direct link when filepath and source are provided', () => {
    render(<SourceCodeSection filepath="src/services/api.ts" source={source} />);

    expect(screen.getByTestId('source-code-property-section')).toBeInTheDocument();
    expect(screen.getByText('src/services/api.ts')).toBeInTheDocument();
    expect(screen.getByText('View Code')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute(
      'href',
      'https://github.com/org/repo/blob/main/src/services/api.ts'
    );
  });

  it('opens in editor when extension handles the file, and falls back to dialog when not found', async () => {
    const openDialog = vi.fn();
    useBlueprintStore.setState({ openSourceCodeDialog: openDialog });

    const onOpenSource = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    render(
      <ExtensionPreviewProvider onOpenSource={onOpenSource}>
        <SourceCodeSection filepath="infra/envResolve.ts" source={source} />
      </ExtensionPreviewProvider>
    );

    const button = screen.getByRole('button', { name: /View Code/i });
    fireEvent.click(button);
    await waitFor(() => expect(onOpenSource).toHaveBeenCalledTimes(1));
    expect(openDialog).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => expect(openDialog).toHaveBeenCalledWith('infra/envResolve.ts', source));
  });
});
