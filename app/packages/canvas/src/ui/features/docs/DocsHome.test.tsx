import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DocsHome } from './DocsHome';
import { PRODUCT_HERO } from '../../content/productOutcomes';

vi.mock('wouter', () => ({
  useLocation: () => ['/'],
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../../components/AppHeader', () => ({
  AppHeader: ({ children, subtitle }: { children?: React.ReactNode; subtitle?: string }) => (
    <header>
      <span>{subtitle}</span>
      {children}
    </header>
  ),
}));

describe('DocsHome', () => {
  it('renders product suite and primary calls to action', () => {
    render(<DocsHome />);

    expect(screen.getByTestId('docs-home')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: PRODUCT_HERO.headline })).toBeInTheDocument();
    expect(screen.getByText('Open source')).toBeInTheDocument();
    expect(screen.getByText('Local first')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'VS Code extension available' })).toHaveAttribute(
      'href',
      'https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion'
    );
    expect(screen.getByRole('link', { name: 'Open VSX listing available' })).toHaveAttribute(
      'href',
      'https://open-vsx.org/extension/mzworthington/archlens-ide-companion'
    );
    expect(screen.queryByText('Open VSX coming soon')).not.toBeInTheDocument();
    expect(screen.queryByText('VS Code extension coming soon')).not.toBeInTheDocument();
    expect(screen.getAllByText(/uploaded to ArchLens servers/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'What do I do today?' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'ChaosLens' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /open archlens canvas/i }).length).toBeGreaterThan(
      0
    );
    expect(screen.getByRole('link', { name: 'Create a new workspace' })).toHaveAttribute(
      'href',
      '/workspace?new=1'
    );
    expect(screen.queryByRole('heading', { name: 'On the diagram' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'CLI, Canvas, then the lenses' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The tools' })).toHaveClass('text-ink/90');
    expect(screen.queryByText('Share a live room so peers can join.')).toBeNull();
    expect(screen.queryByText(/TraceLens, ChaosLens and AdviceLens on the same map/)).toBeNull();
    expect(screen.getByText('ArchLens Canvas')).toBeInTheDocument();
    expect(screen.getByText('ArchLens CLI')).toBeInTheDocument();
    expect(screen.getAllByText('ChaosLens').length).toBeGreaterThan(0);
    expect(screen.getAllByText('BlueprintSpec').length).toBeGreaterThan(0);
    expect(screen.getByText('ChaosSpec')).toBeInTheDocument();
    expect(screen.getByText('Observes')).toBeInTheDocument();
    expect(screen.getByText('Prescribes')).toBeInTheDocument();
    expect(screen.getByText('Resilience')).toBeInTheDocument();
  });

  it('uses landing layout without docs sidebar', () => {
    render(<DocsHome />);
    expect(screen.queryByTestId('docs-sidebar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('docs-mobile-start-nav')).not.toBeInTheDocument();
  });

  it('says a BlueprintSpec is generated in the browser, the CLI or a pipeline, then names risk and failure on that map', () => {
    render(<DocsHome />);

    expect(screen.getByText(PRODUCT_HERO.lede)).toHaveTextContent(
      /^Architecture as code\. Generate a BlueprintSpec from application code and IaC, in the browser, from the CLI, or in your pipeline\. TraceLens identifies risk signals from the code and its history\.$/
    );
    expect(PRODUCT_HERO.lede).not.toMatch(/AdviceLens/);
    expect(`${PRODUCT_HERO.lede} ${PRODUCT_HERO.collabLine}`).not.toMatch(/mermaid/i);
    expect(screen.queryByText('Canvas, TraceLens and ChaosLens')).toBeNull();
    expect(PRODUCT_HERO.lede).not.toMatch(/YAML/i);
    expect(screen.getByText(/architecture-as-code \(AaC\)/i)).toBeInTheDocument();
  });

  it('gives the hero copy the width beside a fixed mark', () => {
    render(<DocsHome />);

    const hero = screen.getByRole('heading', { name: PRODUCT_HERO.headline }).closest('section');
    const grid = hero?.firstElementChild?.nextElementSibling;
    expect(grid).toHaveClass('lg:grid-cols-[minmax(0,1fr)_14rem]');
    expect(screen.getByText(PRODUCT_HERO.lede)).not.toHaveClass('max-w-xl');
  });

  it('describes Canvas as a shared drawing board for an existing map or a blank one', () => {
    render(<DocsHome />);

    expect(PRODUCT_HERO.lede).not.toMatch(/read the same file/i);
    expect(screen.queryByText(/where change concentrates/i)).toBeNull();
    expect(screen.queryByText(/what a failure takes down/i)).toBeNull();

    expect(screen.getByText(PRODUCT_HERO.collabLine)).toHaveTextContent(
      /^In Canvas, draw on that architecture with your peers, or start from a blank board\. ChaosLens simulates failures on that map\.$/
    );
  });

  it('presents BlueprintSpec as opinionated architecture as code', () => {
    render(<DocsHome />);

    expect(screen.getByRole('heading', { name: 'Architecture as code' })).toBeInTheDocument();
    expect(screen.getByText(/one opinionated YAML file/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'One shape in git' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Checked before it ships' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'The diagram follows the file' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'BlueprintSpec: Architecture as code' })
    ).toHaveAttribute('href', '/guide/schema');
  });

  it('links each product card to its guide chapter', () => {
    render(<DocsHome />);

    expect(
      screen.getByRole('link', { name: 'ArchLens Canvas: The map you work on' })
    ).toHaveAttribute('href', '/guide/canvas');
    expect(screen.getByRole('link', { name: 'ArchLens CLI: Scan the repo' })).toHaveAttribute(
      'href',
      '/guide/cli'
    );
    expect(
      screen.getByRole('link', { name: 'ChaosLens: Break a service on the map' })
    ).toHaveAttribute('href', '/guide/chaoslens');
  });
});
