import setupMd from '@docs/setup.md?raw';
import architectureMd from '@docs/architecture.md?raw';
import techStackMd from '@docs/tech-stack.md?raw';
import featuresUnitMd from '@docs/features-unit.md?raw';
import guideIndexMd from '@docs/guide/index.md?raw';
import tutorialGettingStartedMd from '@docs/tutorials/getting-started.md?raw';
import referenceCliMd from '@docs/reference/cli.md?raw';
import referenceConfigSchemaMd from '@docs/reference/config-schema.md?raw';
import howToGithubActionsC4Md from '@docs/how-to/github-actions-c4.md?raw';
import howToMonorepoBoundariesMd from '@docs/how-to/monorepo-boundaries.md?raw';
import howToVsCodeExtensionMd from '@docs/how-to/vscode-extension.md?raw';
import explanationArchitectureConceptsMd from '@docs/explanation/architecture-concepts.md?raw';
import guideJobsMd from '@docs/guide/jobs.md?raw';
import guideCanvasMd from '@docs/guide/canvas.md?raw';
import guideCollaborateMd from '@docs/guide/collaborate.md?raw';
import guideCliMd from '@docs/guide/cli.md?raw';
import guideTraceLensMd from '@docs/guide/tracelens.md?raw';
import guideChaosLensMd from '@docs/guide/chaoslens.md?raw';
import guideAdviceLensMd from '@docs/guide/advicelens.md?raw';
import guideSchemaMd from '@docs/guide/schema.md?raw';
import guideChaosSpecMd from '@docs/guide/chaos-spec.md?raw';
import guideCiWorkflowsMd from '@docs/guide/ci-workflows.md?raw';
import guideVsCodeMd from '@docs/guide/vscode.md?raw';
import chaoslensEngineMd from '@docs/chaoslens-engine.md?raw';
import advicelensEngineMd from '@docs/advicelens-engine.md?raw';
import changelogMd from '@docs/changelog.md?raw';
import adrIndexMd from '@docs/ADRs/README.md?raw';
import adr0001 from '@docs/ADRs/0001-yaml-blueprintspec-as-canonical-format.md?raw';
import adr0002 from '@docs/ADRs/0002-entityref-hierarchical-diagram-identity.md?raw';
import adr0003 from '@docs/ADRs/0003-public-json-schema-major-version-channels.md?raw';
import adr0004 from '@docs/ADRs/0004-local-first-fs-access-and-indexeddb-working-copy.md?raw';
import adr0005 from '@docs/ADRs/0005-go-wasm-chaoslens-with-typescript-fallback.md?raw';
import adr0006 from '@docs/ADRs/0006-import-as-merge-into-active-diagram.md?raw';
import adr0007 from '@docs/ADRs/0007-shared-archlens-core-as-published-language.md?raw';
import adr0008 from '@docs/ADRs/0008-workspace-external-proxy-nodes.md?raw';
import adr0009 from '@docs/ADRs/0009-cloudflare-pages-static-hosting.md?raw';
import adr0010 from '@docs/ADRs/0010-remote-blueprint-catalog-contract.md?raw';
import adr0011 from '@docs/ADRs/0011-object-storage-published-corpora.md?raw';
import adr0012 from '@docs/ADRs/0012-remote-read-only-workspace-port.md?raw';
import adr0013 from '@docs/ADRs/0013-practitioner-connection-profiles.md?raw';
import adr0014 from '@docs/ADRs/0014-estate-fragments-and-compose-before-publish.md?raw';
import adr0015 from '@docs/ADRs/0015-declared-context-hydration.md?raw';
import adr0016 from '@docs/ADRs/0016-iac-declaration-vs-provisioned-infrastructure.md?raw';
import adr0017 from '@docs/ADRs/0017-browser-structural-scan-vs-cli-forensics.md?raw';
import adr0018 from '@docs/ADRs/0018-browser-git-tracelens-via-isomorphic-git.md?raw';
import privacyMd from '@docs/privacy.md?raw';
import editorParityRoadmapMd from '@docs/plans/editor-parity-roadmap.md?raw';
import { ADVICELENS_ENTRY_URL } from '../forensics/adviceLensUrl';
import { titleFromMarkdown } from './presentDocsMarkdown';

export type DocsNavItem = {
  label: string;
  path: string;
  /**
   * Extra path prefixes that mark this hub link active (in addition to `path`).
   * Used when a section spans multiple roots (e.g. Tech → /setup, /tech-stack, …).
   */
  matchPrefixes?: string[];
};

export type DocsSidebarSection = {
  title: string;
  items: DocsNavItem[];
};

export type DocsProductAction = {
  label: string;
  href: string;
  /** Open in a new tab (releases, raw schema JSON, etc.). */
  external?: boolean;
};

export type DocsPageMeta = {
  path: string;
  title: string;
  markdown: string;
  /** Directory of this page within docs/ - used to resolve relative links/images. */
  dir: string;
  group: 'guide' | 'reference';
  /** Show a client-side search filter (feature report pages). */
  filterable?: boolean;
  /** Primary call-to-action linking into the live product surface. */
  productAction?: DocsProductAction;
};

const START_PATH_PREFIXES = ['/guide/jobs', '/journeys'];

const LEARN_PATH_PREFIXES = [
  '/tutorials',
  '/how-to',
  '/reference',
  '/explanation',
  '/guide/getting-started',
];

const SURFACES_PATH_PREFIXES = [
  '/guide/canvas',
  '/guide/collaborate',
  '/guide/cli',
  '/guide/vscode',
  '/guide/tracelens',
  '/guide/chaoslens',
  '/guide/advicelens',
  '/guide/schema',
  '/guide/chaos-spec',
];

const TECH_PATH_PREFIXES = [
  '/setup',
  '/tech-stack',
  '/architecture',
  '/design-system',
  '/chaoslens-engine',
  '/advicelens-engine',
  '/features-unit',
  '/guide/ci-workflows',
  '/ADRs',
  '/changelog',
  '/plans',
];

/** Header hubs - chapter lists live in the sidebar / mobile section tabs. */
export const DOCS_NAV: DocsNavItem[] = [
  // path `/guide` is overview-only; surface chapters use the Surfaces hub.
  { label: 'Start guide', path: '/guide', matchPrefixes: START_PATH_PREFIXES },
  {
    label: 'Learn',
    path: '/tutorials/getting-started',
    matchPrefixes: LEARN_PATH_PREFIXES,
  },
  { label: 'Surfaces', path: '/guide/canvas', matchPrefixes: SURFACES_PATH_PREFIXES },
  { label: 'Tech', path: '/setup', matchPrefixes: TECH_PATH_PREFIXES },
];

/** Sidebar + mobile section nav (grouped product guide + tech). */
export const DOCS_SIDEBAR: DocsSidebarSection[] = [
  {
    title: 'Start guide',
    items: [
      { label: 'Overview', path: '/guide' },
      { label: 'Jobs for today', path: '/guide/jobs' },
      { label: 'Interface tour & journeys', path: '/journeys' },
    ],
  },
  {
    title: 'Learn',
    items: [
      { label: 'Getting started', path: '/tutorials/getting-started' },
      { label: 'CLI reference', path: '/reference/cli' },
      { label: 'Config schema', path: '/reference/config-schema' },
      { label: 'Container diagrams in Actions', path: '/how-to/github-actions-c4' },
      { label: 'Monorepo boundaries', path: '/how-to/monorepo-boundaries' },
      { label: 'Package the editor extension', path: '/how-to/vscode-extension' },
      { label: 'Architecture concepts', path: '/explanation/architecture-concepts' },
    ],
  },
  {
    title: 'Surfaces',
    items: [
      { label: 'ArchLens Canvas', path: '/guide/canvas' },
      { label: 'Collaborate', path: '/guide/collaborate' },
      { label: 'ArchLens CLI', path: '/guide/cli' },
      { label: 'Editor', path: '/guide/vscode' },
      { label: 'TraceLens', path: '/guide/tracelens' },
      { label: 'ChaosLens', path: '/guide/chaoslens' },
      { label: 'AdviceLens', path: '/guide/advicelens' },
      { label: 'BlueprintSpec', path: '/guide/schema' },
      { label: 'ChaosSpec', path: '/guide/chaos-spec' },
    ],
  },
  {
    title: 'Tech',
    items: [
      { label: 'Design system', path: '/design-system' },
      { label: 'GitHub Actions workflows', path: '/guide/ci-workflows' },
      { label: 'Setup & local development', path: '/setup' },
      { label: 'Technology stack', path: '/tech-stack' },
      { label: 'Architecture & security', path: '/architecture' },
      { label: 'ADRs', path: '/ADRs' },
      { label: 'Changelog', path: '/changelog' },
      { label: 'Editor parity roadmap', path: '/plans/editor-parity-roadmap' },
      { label: 'ChaosLens engine', path: '/chaoslens-engine' },
      { label: 'AdviceLens engine', path: '/advicelens-engine' },
    ],
  },
];

export function isDocsNavActive(location: string, item: DocsNavItem): boolean {
  if (item.matchPrefixes?.length) {
    // Exact hub path (e.g. Start → `/guide`) without treating sibling `/guide/*` chapters as active.
    if (location === item.path) return true;
    return item.matchPrefixes.some(
      prefix => location === prefix || (prefix !== '/' && location.startsWith(`${prefix}/`))
    );
  }
  return location === item.path || location.startsWith(`${item.path}/`);
}

function normalizeDocsPath(location: string): string {
  if (location.length <= 1 || !location.endsWith('/')) {
    return location;
  }
  let end = location.length;
  while (end > 1 && location.charAt(end - 1) === '/') {
    end -= 1;
  }
  return location.slice(0, end);
}

/** Sidebar chapter that owns `location` - used to pick the active mobile section tab. */
export function docsSidebarSectionForPath(location: string): DocsSidebarSection {
  const path = normalizeDocsPath(location);

  const exact = DOCS_SIDEBAR.find(section => section.items.some(item => item.path === path));
  if (exact) return exact;

  // Prefer hub matchPrefixes so Start's `/guide` does not claim Surfaces `/guide/*` chapters.
  const hub = DOCS_NAV.find(item => isDocsNavActive(path, item));
  if (hub) {
    const byTitle = DOCS_SIDEBAR.find(section => section.title === hub.label);
    if (byTitle) return byTitle;
  }

  const nested = DOCS_SIDEBAR.find(section =>
    section.items.some(item => item.path !== '/' && path.startsWith(`${item.path}/`))
  );
  if (nested) return nested;

  return DOCS_SIDEBAR[0]!;
}

function adrPage(stem: string, markdown: string): DocsPageMeta {
  return {
    path: `/ADRs/${stem}`,
    title: titleFromMarkdown(markdown, stem),
    markdown,
    dir: 'ADRs',
    group: 'reference',
  };
}

function buildAdrPages(): DocsPageMeta[] {
  return [
    {
      path: '/ADRs',
      title: 'Architecture Decision Records',
      markdown: adrIndexMd,
      dir: 'ADRs',
      group: 'reference',
    },
    adrPage('0001-yaml-blueprintspec-as-canonical-format', adr0001),
    adrPage('0002-entityref-hierarchical-diagram-identity', adr0002),
    adrPage('0003-public-json-schema-major-version-channels', adr0003),
    adrPage('0004-local-first-fs-access-and-indexeddb-working-copy', adr0004),
    adrPage('0005-go-wasm-chaoslens-with-typescript-fallback', adr0005),
    adrPage('0006-import-as-merge-into-active-diagram', adr0006),
    adrPage('0007-shared-archlens-core-as-published-language', adr0007),
    adrPage('0008-workspace-external-proxy-nodes', adr0008),
    adrPage('0009-cloudflare-pages-static-hosting', adr0009),
    adrPage('0010-remote-blueprint-catalog-contract', adr0010),
    adrPage('0011-object-storage-published-corpora', adr0011),
    adrPage('0012-remote-read-only-workspace-port', adr0012),
    adrPage('0013-practitioner-connection-profiles', adr0013),
    adrPage('0014-estate-fragments-and-compose-before-publish', adr0014),
    adrPage('0015-declared-context-hydration', adr0015),
    adrPage('0016-iac-declaration-vs-provisioned-infrastructure', adr0016),
    adrPage('0017-browser-structural-scan-vs-cli-forensics', adr0017),
    adrPage('0018-browser-git-tracelens-via-isomorphic-git', adr0018),
  ];
}

export const DOCS_PAGES: DocsPageMeta[] = [
  { path: '/guide', title: 'Product guide', markdown: guideIndexMd, dir: 'guide', group: 'guide' },
  {
    path: '/guide/getting-started',
    title: 'Getting started',
    markdown: tutorialGettingStartedMd,
    dir: 'guide',
    group: 'guide',
  },
  {
    path: '/tutorials/getting-started',
    title: 'Getting started',
    markdown: tutorialGettingStartedMd,
    dir: 'tutorials',
    group: 'guide',
    productAction: { label: 'Open ArchLens Canvas', href: '/workspace' },
  },
  {
    path: '/reference/cli',
    title: 'CLI reference',
    markdown: referenceCliMd,
    dir: 'reference',
    group: 'reference',
  },
  {
    path: '/reference/config-schema',
    title: 'Config schema',
    markdown: referenceConfigSchemaMd,
    dir: 'reference',
    group: 'reference',
  },
  {
    path: '/how-to/github-actions-c4',
    title: 'Generate container diagrams in GitHub Actions',
    markdown: howToGithubActionsC4Md,
    dir: 'how-to',
    group: 'guide',
  },
  {
    path: '/how-to/monorepo-boundaries',
    title: 'Configure monorepo boundaries',
    markdown: howToMonorepoBoundariesMd,
    dir: 'how-to',
    group: 'guide',
  },
  {
    path: '/how-to/vscode-extension',
    title: 'Package the editor extension',
    markdown: howToVsCodeExtensionMd,
    dir: 'how-to',
    group: 'guide',
  },
  {
    path: '/explanation/architecture-concepts',
    title: 'Architecture concepts',
    markdown: explanationArchitectureConceptsMd,
    dir: 'explanation',
    group: 'reference',
  },
  {
    path: '/guide/jobs',
    title: 'Jobs for today',
    markdown: guideJobsMd,
    dir: 'guide',
    group: 'guide',
    productAction: { label: 'Open ArchLens Canvas', href: '/workspace' },
  },
  {
    path: '/guide/canvas',
    title: 'ArchLens Canvas',
    markdown: guideCanvasMd,
    dir: 'guide',
    group: 'guide',
    productAction: { label: 'Open ArchLens Canvas', href: '/workspace' },
  },
  {
    path: '/guide/collaborate',
    title: 'Collaborate',
    markdown: guideCollaborateMd,
    dir: 'guide',
    group: 'guide',
    productAction: { label: 'Open ArchLens Canvas', href: '/workspace' },
  },
  {
    path: '/guide/cli',
    title: 'ArchLens CLI',
    markdown: guideCliMd,
    dir: 'guide',
    group: 'guide',
    productAction: {
      label: 'Install ArchLens CLI',
      href: '/guide/getting-started',
    },
  },
  {
    path: '/guide/tracelens',
    title: 'TraceLens',
    markdown: guideTraceLensMd,
    dir: 'guide',
    group: 'guide',
    productAction: { label: 'Open TraceLens', href: '/workspace?lens=tracelens' },
  },
  {
    path: '/guide/chaoslens',
    title: 'ChaosLens',
    markdown: guideChaosLensMd,
    dir: 'guide',
    group: 'guide',
    productAction: {
      label: 'Open ChaosLens',
      href: '/workspace/application?lens=chaoslens',
    },
  },
  {
    path: '/guide/advicelens',
    title: 'AdviceLens',
    markdown: guideAdviceLensMd,
    dir: 'guide',
    group: 'guide',
    productAction: { label: 'Open AdviceLens', href: ADVICELENS_ENTRY_URL },
  },
  {
    path: '/guide/schema',
    title: 'BlueprintSpec',
    markdown: guideSchemaMd,
    dir: 'guide',
    group: 'guide',
    productAction: {
      label: 'View BlueprintSpec JSON',
      href: '/schemas/latest/blueprint.schema.json',
      external: true,
    },
  },
  {
    path: '/guide/chaos-spec',
    title: 'ChaosSpec',
    markdown: guideChaosSpecMd,
    dir: 'guide',
    group: 'guide',
    productAction: {
      label: 'View ChaosSpec JSON',
      href: '/schemas/latest/chaos.schema.json',
      external: true,
    },
  },
  {
    path: '/guide/ci-workflows',
    title: 'GitHub Actions workflows',
    markdown: guideCiWorkflowsMd,
    dir: 'guide',
    group: 'reference',
  },
  {
    path: '/guide/vscode',
    title: 'Editor',
    markdown: guideVsCodeMd,
    dir: 'guide',
    group: 'guide',
  },
  {
    path: '/setup',
    title: 'Setup & local development',
    markdown: setupMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/tech-stack',
    title: 'Technology stack',
    markdown: techStackMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/chaoslens-engine',
    title: 'ChaosLens engine',
    markdown: chaoslensEngineMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/advicelens-engine',
    title: 'AdviceLens engine',
    markdown: advicelensEngineMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/architecture',
    title: 'Architecture & security',
    markdown: architectureMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/privacy',
    title: 'Privacy policy',
    markdown: privacyMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/features-unit',
    title: 'Unit test features',
    markdown: featuresUnitMd,
    dir: '',
    group: 'reference',
    filterable: true,
  },
  {
    path: '/changelog',
    title: 'Changelog',
    markdown: changelogMd,
    dir: '',
    group: 'reference',
  },
  {
    path: '/plans/editor-parity-roadmap',
    title: 'Editor parity roadmap',
    markdown: editorParityRoadmapMd,
    dir: 'plans',
    group: 'reference',
  },
  ...buildAdrPages(),
];

export function findDocsPage(pathname: string): DocsPageMeta | undefined {
  const normalized = pathname.replace(/\/$/, '') || '/';
  return DOCS_PAGES.find(p => p.path === normalized);
}

/**
 * Resolve a Markdown link href (relative .md or absolute docs path) to an in-app route.
 * Returns null when the target is not a known docs page (e.g. source-file links).
 */
export function resolveDocsHref(href: string, fromDir: string): string | null {
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || /^[a-z]+:/i.test(href)) {
    return null;
  }

  let target = href.split('#')[0] ?? href;
  if (target.endsWith('.html')) {
    target = target.replace(/\.html$/, '');
  }

  let joined: string;
  if (target.startsWith('/')) {
    joined = target.replace(/\/$/, '') || '/';
  } else {
    const baseSegments = fromDir ? fromDir.split('/').filter(Boolean) : [];
    const parts = target.split('/');
    for (const part of parts) {
      if (part === '.' || part === '') continue;
      if (part === '..') {
        baseSegments.pop();
        continue;
      }
      baseSegments.push(part);
    }
    joined = '/' + baseSegments.join('/');
    joined = joined.replace(/\.md$/, '');
    joined = joined.replace(/\/$/, '') || '/';
  }

  if (joined.endsWith('/index')) {
    joined = joined.slice(0, -'/index'.length) || '/';
  }
  if (joined.endsWith('/README') || joined === '/README') {
    joined = joined.replace(/\/?README$/, '') || '/';
  }

  if (
    joined === '/' ||
    joined.startsWith('/workspace') ||
    joined === '/design-system' ||
    DOCS_PAGES.some(p => p.path === joined)
  ) {
    return joined;
  }
  return null;
}

export { docsScreenshotSrc, resolveDocsAssetSrc } from './docsAssetSrc';
