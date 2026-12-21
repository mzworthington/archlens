import { describe, expect, it } from 'vitest';
import { stripHtmlComments } from './stripHtmlComments';
import {
  DOCS_PAGES,
  DOCS_NAV,
  DOCS_SIDEBAR,
  findDocsPage,
  isDocsNavActive,
  docsSidebarSectionForPath,
  docsScreenshotSrc,
  resolveDocsAssetSrc,
  resolveDocsHref,
} from './pages';
import { presentDocsMarkdown, splitDocsMarkdown } from './presentDocsMarkdown';

describe('docs link resolution', () => {
  it('resolves relative markdown links within the guide', () => {
    expect(resolveDocsHref('./getting-started.md', 'guide')).toBe('/guide/getting-started');
    expect(resolveDocsHref('./jobs.md', 'guide')).toBe('/guide/jobs');
    expect(DOCS_PAGES.find(p => p.path === '/guide/jobs')?.title).toBe('Jobs for today');
    expect(resolveDocsHref('./canvas.md', 'guide')).toBe('/guide/canvas');
    expect(resolveDocsHref('./collaborate.md', 'guide')).toBe('/guide/collaborate');
    expect(resolveDocsHref('./schema.md', 'guide')).toBe('/guide/schema');
    expect(resolveDocsHref('./chaos-spec.md', 'guide')).toBe('/guide/chaos-spec');
    expect(resolveDocsHref('../setup.md', 'guide')).toBe('/setup');
    expect(resolveDocsHref('./advicelens.md', 'guide')).toBe('/guide/advicelens');
    expect(resolveDocsHref('../tech-stack.md', 'guide')).toBe('/tech-stack');
    expect(resolveDocsHref('../advicelens-engine.md', 'guide')).toBe('/advicelens-engine');
  });

  it('registers the BlueprintSpec and ChaosSpec guide pages', () => {
    const schemaPage = DOCS_PAGES.find(p => p.path === '/guide/schema');
    expect(schemaPage).toBeDefined();
    expect(schemaPage?.productAction?.label).toBe('View BlueprintSpec JSON');

    const chaosSpecPage = DOCS_PAGES.find(p => p.path === '/guide/chaos-spec');
    expect(chaosSpecPage).toBeDefined();
    expect(chaosSpecPage?.title).toBe('ChaosSpec');
    expect(chaosSpecPage?.productAction).toEqual({
      label: 'View ChaosSpec JSON',
      href: '/schemas/latest/chaos.schema.json',
      external: true,
    });
  });

  it('names share, rooms and comments on a page you can send, with no video embed', () => {
    const collaborate = DOCS_PAGES.find(p => p.path === '/guide/collaborate');
    const markdown = collaborate?.markdown ?? '';
    expect(markdown).toMatch(/\bshare\b/i);
    expect(markdown).toMatch(/\brooms?\b/i);
    expect(markdown).toMatch(/\bcomments?\b/i);
    expect(markdown).toContain('https://archlens.dev/guide/collaborate');
    expect(markdown).not.toMatch(/<iframe|<video\b|youtube\.com|youtu\.be|loom\.com|vimeo\.com/i);
  });

  it('registers product CTAs for each product guide chapter', () => {
    const canvas = DOCS_PAGES.find(p => p.path === '/guide/canvas');
    const collaborate = DOCS_PAGES.find(p => p.path === '/guide/collaborate');
    const cli = DOCS_PAGES.find(p => p.path === '/guide/cli');
    const tracelens = DOCS_PAGES.find(p => p.path === '/guide/tracelens');
    const chaoslens = DOCS_PAGES.find(p => p.path === '/guide/chaoslens');
    const advicelens = DOCS_PAGES.find(p => p.path === '/guide/advicelens');

    expect(canvas?.productAction).toEqual({ label: 'Open ArchLens Canvas', href: '/workspace' });
    expect(collaborate?.productAction).toEqual({
      label: 'Open ArchLens Canvas',
      href: '/workspace',
    });
    expect(cli?.productAction).toEqual({
      label: 'Install ArchLens CLI',
      href: '/guide/getting-started',
    });
    expect(tracelens?.productAction?.href).toBe('/workspace?lens=tracelens');
    expect(chaoslens?.productAction?.href).toBe('/workspace/application?lens=chaoslens');
    expect(advicelens?.productAction).toEqual({
      label: 'Open AdviceLens',
      href: '/workspace?lens=advicelens',
    });
  });

  it('resolves in-app AdviceLens entry link', () => {
    expect(resolveDocsHref('/workspace?lens=advicelens', '')).toBe('/workspace?lens=advicelens');
  });

  it('resolves absolute docs paths', () => {
    expect(resolveDocsHref('/guide/', '')).toBe('/guide');
    expect(resolveDocsHref('/setup', '')).toBe('/setup');
    expect(resolveDocsHref('/chaoslens-engine', '')).toBe('/chaoslens-engine');
    expect(resolveDocsHref('/privacy', '')).toBe('/privacy');
  });

  it('registers the privacy policy page without putting it in the Tech sidebar', () => {
    const page = findDocsPage('/privacy');
    expect(page?.title).toBe('Privacy policy');
    expect(page?.markdown).toMatch(/PostHog/);
    expect(page?.markdown).toMatch(/Cloud EU/);
    expect(page?.markdown).toMatch(/opt in/i);
    expect(page?.markdown).toMatch(/archlens\.telemetry\.enabled/);
    expect(DOCS_SIDEBAR.flatMap(s => s.items).some(i => i.path === '/privacy')).toBe(false);
  });

  it('registers the editor on the Surfaces sidebar and the packaging how-to under Learn', () => {
    const page = findDocsPage('/guide/vscode');
    expect(page?.title).toBe('Editor');
    expect(page?.markdown).toMatch(/Edit schema/);
    expect(page?.markdown).toMatch(/Browser scan/);
    expect(page?.markdown).toMatch(/archlens\.forensics\.enabled/);
    expect(page?.markdown).not.toMatch(/extensionDevelopmentPath/);
    const surfaces = DOCS_SIDEBAR.find(section => section.title === 'Surfaces');
    const tech = DOCS_SIDEBAR.find(section => section.title === 'Tech');
    expect(surfaces?.items.some(item => item.path === '/guide/vscode')).toBe(true);
    expect(tech?.items.some(item => item.path === '/guide/vscode')).toBe(false);
    expect(docsSidebarSectionForPath('/guide/vscode').title).toBe('Surfaces');
    expect(resolveDocsHref('./vscode.md', 'guide')).toBe('/guide/vscode');

    const sandbox = findDocsPage('/how-to/vscode-extension');
    expect(sandbox?.markdown).toMatch(/extensionDevelopmentPath/);
    expect(sandbox?.markdown).toMatch(/vsce publish --oidc --pre-release/);
    expect(sandbox?.markdown).toMatch(/vscode-marketplace/);
    expect(sandbox?.markdown).toMatch(/package:release/);
    expect(
      DOCS_SIDEBAR.find(section => section.title === 'Learn')?.items.some(
        item => item.path === '/how-to/vscode-extension'
      )
    ).toBe(true);
    expect(resolveDocsHref('./vscode-extension.md', 'how-to')).toBe('/how-to/vscode-extension');
    expect(resolveDocsHref('../plans/editor-parity-roadmap.md', 'guide')).toBe(
      '/plans/editor-parity-roadmap'
    );
  });

  it('registers the editor parity roadmap on the Tech sidebar', () => {
    const page = findDocsPage('/plans/editor-parity-roadmap');
    expect(page?.title).toBe('Editor parity roadmap');
    expect(page?.markdown).toMatch(/opt-in tracking/);
    expect(page?.markdown).toMatch(/Feature parity/);
    expect(page?.markdown).toMatch(/PostHog/);
    expect(
      DOCS_SIDEBAR.find(section => section.title === 'Tech')?.items.some(
        item => item.path === '/plans/editor-parity-roadmap'
      )
    ).toBe(true);
    expect(docsSidebarSectionForPath('/plans/editor-parity-roadmap').title).toBe('Tech');
  });

  it('registers CI workflows and Tech sidebar pages', () => {
    expect(DOCS_PAGES.some(p => p.path === '/guide/ci-workflows')).toBe(true);
    expect(DOCS_PAGES.some(p => p.path === '/guide/ci-blueprints')).toBe(false);
    expect(DOCS_PAGES.some(p => p.path === '/guide/ci-advicelens')).toBe(false);
    expect(resolveDocsHref('./ci-workflows.md', 'guide')).toBe('/guide/ci-workflows');
  });

  it('groups docs nav into Start/Surfaces/Tech hubs and sidebar', () => {
    expect(DOCS_NAV.map(i => i.label)).toEqual(['Start guide', 'Learn', 'Surfaces', 'Tech']);
    expect(DOCS_SIDEBAR.map(s => s.title)).toEqual(['Start guide', 'Learn', 'Surfaces', 'Tech']);
    const start = DOCS_SIDEBAR.find(s => s.title === 'Start guide');
    const surfaces = DOCS_SIDEBAR.find(s => s.title === 'Surfaces');
    const tech = DOCS_SIDEBAR.find(s => s.title === 'Tech');
    expect(start?.items.map(i => i.path)).toEqual(['/guide', '/guide/jobs', '/journeys']);
    expect(DOCS_SIDEBAR.find(s => s.title === 'Learn')?.items[0]).toEqual({
      label: 'Getting started',
      path: '/tutorials/getting-started',
    });
    expect(surfaces?.items.at(-2)).toEqual({ label: 'BlueprintSpec', path: '/guide/schema' });
    expect(surfaces?.items.at(-1)).toEqual({ label: 'ChaosSpec', path: '/guide/chaos-spec' });
    expect(tech?.items.map(i => i.label)).toContain('Design system');
    expect(DOCS_SIDEBAR.some(s => s.title === 'Contract')).toBe(false);
  });

  it('marks Start vs Surfaces vs Tech hubs active without colliding on CI workflows', () => {
    const start = DOCS_NAV.find(i => i.label === 'Start guide')!;
    const surfaces = DOCS_NAV.find(i => i.label === 'Surfaces')!;
    const tech = DOCS_NAV.find(i => i.label === 'Tech')!;
    expect(isDocsNavActive('/guide', start)).toBe(true);
    const learn = DOCS_NAV.find(i => i.label === 'Learn')!;
    expect(isDocsNavActive('/guide/getting-started', start)).toBe(false);
    expect(isDocsNavActive('/guide/getting-started', learn)).toBe(true);
    expect(isDocsNavActive('/tutorials/getting-started', learn)).toBe(true);
    expect(isDocsNavActive('/reference/cli', learn)).toBe(true);
    expect(isDocsNavActive('/reference/cli', surfaces)).toBe(false);
    expect(isDocsNavActive('/guide/jobs', start)).toBe(true);
    expect(isDocsNavActive('/journeys', start)).toBe(true);
    expect(isDocsNavActive('/guide/canvas', start)).toBe(false);
    expect(isDocsNavActive('/guide/canvas', surfaces)).toBe(true);
    expect(isDocsNavActive('/guide/collaborate', surfaces)).toBe(true);
    expect(isDocsNavActive('/guide/schema', surfaces)).toBe(true);
    expect(isDocsNavActive('/guide/chaos-spec', surfaces)).toBe(true);
    expect(isDocsNavActive('/guide/canvas', tech)).toBe(false);
    expect(isDocsNavActive('/guide/ci-workflows', start)).toBe(false);
    expect(isDocsNavActive('/guide/ci-workflows', surfaces)).toBe(false);
    expect(isDocsNavActive('/guide/ci-workflows', tech)).toBe(true);
    expect(isDocsNavActive('/design-system', tech)).toBe(true);
    expect(isDocsNavActive('/design-system', start)).toBe(false);
  });

  it('resolves the sidebar section for a docs path', () => {
    expect(docsSidebarSectionForPath('/changelog').title).toBe('Tech');
    expect(docsSidebarSectionForPath('/design-system').title).toBe('Tech');
    expect(docsSidebarSectionForPath('/guide').title).toBe('Start guide');
    expect(docsSidebarSectionForPath('/tutorials/getting-started').title).toBe('Learn');
    expect(docsSidebarSectionForPath('/guide/canvas').title).toBe('Surfaces');
    expect(docsSidebarSectionForPath('/guide/canvas/').title).toBe('Surfaces');
    expect(docsSidebarSectionForPath('/guide/getting-started').title).toBe('Learn');
    expect(docsSidebarSectionForPath('/guide/ci-workflows').title).toBe('Tech');
    expect(docsSidebarSectionForPath('/ADRs/some-decision').title).toBe('Tech');
  });

  it('registers the AdviceLens engine reference page', () => {
    expect(DOCS_PAGES.some(p => p.path === '/advicelens-engine')).toBe(true);
  });

  it('resolves feature report pages', () => {
    expect(resolveDocsHref('./features-unit.md', '')).toBe('/features-unit');
    expect(DOCS_PAGES.some(p => p.path === '/features-unit')).toBe(true);
    expect(DOCS_PAGES.some(p => p.path === '/features-e2e')).toBe(false);
  });

  it('registers ADR index and detail pages with frontmatter intact', () => {
    expect(findDocsPage('/ADRs')?.title).toBe('Architecture Decision Records');
    const adr = findDocsPage('/ADRs/0001-yaml-blueprintspec-as-canonical-format');
    expect(adr).toBeTruthy();
    expect(adr?.markdown).toContain('status: Accepted');
    expect(resolveDocsHref('./0001-yaml-blueprintspec-as-canonical-format.md', 'ADRs')).toBe(
      '/ADRs/0001-yaml-blueprintspec-as-canonical-format'
    );
    expect(resolveDocsHref('./ADRs/README.md', '')).toBe('/ADRs');
    expect(findDocsPage('/ADRs/0018-browser-git-tracelens-via-isomorphic-git')?.markdown).toContain(
      'isomorphic-git'
    );
  });

  it('registers the changelog next to ADRs in Tech docs', () => {
    const page = findDocsPage('/changelog');
    expect(page?.title).toBe('Changelog');
    expect(page?.markdown).toMatch(/Architecture Decision Records/i);
    expect(page?.markdown).toMatch(/## \d{4}-\d{2}-\d{2}/);
    expect(resolveDocsHref('./changelog.md', '')).toBe('/changelog');
    expect(resolveDocsHref('../changelog.md', 'ADRs')).toBe('/changelog');
    expect(DOCS_SIDEBAR.find(s => s.title === 'Tech')?.items.map(i => i.label)).toEqual(
      expect.arrayContaining(['ADRs', 'Changelog'])
    );
  });

  it('presents YAML frontmatter as structured fields, not a code fence', () => {
    const { frontmatter, body } = splitDocsMarkdown(
      "---\nstatus: Accepted\ndeciders: ['ArchLens']\n---\n\n# Title\n"
    );
    expect(frontmatter).toEqual({ status: 'Accepted', deciders: 'ArchLens' });
    expect(body).toContain('# Title');
    expect(presentDocsMarkdown('---\nstatus: Accepted\n---\n\n# Title\n')).not.toContain('```yaml');
  });

  it('describes canvas IaC as coming from lite scan or the CLI with the same significance filter', () => {
    const canvas = DOCS_PAGES.find(p => p.path === '/guide/canvas');
    expect(canvas?.markdown).toMatch(/meaningful external/i);
    expect(canvas?.markdown).toMatch(/no paste wizard/i);
    expect(canvas?.markdown).not.toMatch(/without that filter today/);
  });

  it('resolves current guide chapter paths', () => {
    expect(resolveDocsHref('./tracelens.md', 'guide')).toBe('/guide/tracelens');
    expect(resolveDocsHref('./chaoslens.md', 'guide')).toBe('/guide/chaoslens');
    expect(resolveDocsHref('./forensics.md', 'guide')).toBeNull();
    expect(resolveDocsHref('./resilience.md', 'guide')).toBeNull();
  });

  it('resolves in-app TraceLens links', () => {
    expect(resolveDocsHref('/workspace?lens=tracelens', '')).toBe('/workspace?lens=tracelens');
    expect(resolveDocsHref('/tracelens', '')).toBeNull();
  });

  it('resolves in-app workspace links', () => {
    expect(resolveDocsHref('/workspace', '')).toBe('/workspace');
  });

  it('maps screenshot assets under /docs-assets', () => {
    expect(resolveDocsAssetSrc('./screenshots/1-panels-expanded.png', '')).toBe(
      '/docs-assets/screenshots/1-panels-expanded.png'
    );
  });

  it('serves guide GIFs from the docs-media host when that base is set', () => {
    const base = 'https://media.archlens.dev/guides/';
    expect(docsScreenshotSrc('canvas-tour.gif', base)).toBe(
      'https://media.archlens.dev/guides/canvas-tour.gif'
    );
    expect(resolveDocsAssetSrc('./screenshots/chaoslens.gif', 'guide', base)).toBe(
      'https://media.archlens.dev/guides/chaoslens.gif'
    );
    expect(resolveDocsAssetSrc('./screenshots/1-panels-expanded.png', '', base)).toBe(
      '/docs-assets/screenshots/1-panels-expanded.png'
    );
  });
});

describe('stripHtmlComments', () => {
  it('removes HTML comments used as reporter placeholders', () => {
    const md = `# Title

<!-- vitest-feature-reporter--start -->
## CLI
 - ✅ works
<!-- vitest-feature-reporter--end -->
`;
    const stripped = stripHtmlComments(md);
    expect(stripped).not.toContain('<!--');
    expect(stripped).toContain('## CLI');
    expect(stripped).toContain('✅ works');
  });
});
