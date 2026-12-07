import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SamplesDialog } from './SamplesDialog';

describe('SamplesDialog', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <SamplesDialog isOpen={false} onSelectSample={vi.fn()} onClose={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders all configured samples with descriptions and tech stacks', () => {
    render(<SamplesDialog isOpen onSelectSample={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByTestId('samples-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('sample-card-archlens')).toHaveTextContent('ArchLens');
    expect(screen.getByTestId('sample-card-eshop')).toHaveTextContent('E-Shop');
    expect(screen.getByTestId('sample-card-eshop')).toHaveTextContent(
      'Reference .NET e-commerce microservices landscape'
    );
    expect(screen.getByTestId('sample-techstacks-eshop')).toHaveTextContent('.NET');
    expect(screen.getByTestId('sample-techstacks-eshop')).toHaveTextContent('PostgreSQL');
    expect(screen.getByTestId('sample-card-thameslink-ticker')).toHaveTextContent(
      'Thameslink Ticker'
    );
    expect(screen.getByTestId('sample-techstacks-thameslink-ticker')).toHaveTextContent('Rust');
    expect(screen.getByTestId('sample-techstacks-thameslink-ticker')).toHaveTextContent(
      'Cloudflare Workers'
    );
    const eshopRepo = screen.getByTestId('sample-repo-eshop');
    expect(eshopRepo).toHaveTextContent('dotnet/eShop');
    expect(eshopRepo).toHaveAttribute('href', 'https://github.com/dotnet/eShop');

    const repoLinks = screen.getAllByTestId(/^sample-repo-/);
    const firstNonOwnerIdx = repoLinks.findIndex(
      el => !el.textContent?.startsWith('mzworthington/')
    );
    expect(firstNonOwnerIdx).toBeGreaterThan(0);
    for (const el of repoLinks.slice(firstNonOwnerIdx)) {
      expect(el.textContent).not.toMatch(/^mzworthington\//i);
    }
  });

  it('calls onSelectSample with the sample entityRef when a card is clicked', () => {
    const onSelectSample = vi.fn();
    render(<SamplesDialog isOpen onSelectSample={onSelectSample} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('sample-card-romini'));
    expect(onSelectSample).toHaveBeenCalledWith('romini');
  });

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(<SamplesDialog isOpen onSelectSample={vi.fn()} onClose={onClose} />);

    fireEvent.click(screen.getByTestId('samples-dialog-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
