import { describe, expect, it } from 'vitest';
import shell from '../../../../../index.html?raw';
import manifest from '../../../../../vite.config.ts?raw';
import { DOCS_PAGES } from '../pages';
import {
  SEO_CATALOG_PATHS,
  SITE_ORIGIN,
  SITE_SOCIAL_IMAGE,
  buildJsonLdGraph,
  buildSitemapXml,
  listIndexableSeoPaths,
  resolvePageSeo,
} from './siteSeo';

describe('siteSeo catalog', () => {
  it('writes the homepage snippet as one sentence a search result can show whole', () => {
    const seo = resolvePageSeo('/');
    expect(seo.headline).toBe('Catch architecture risk before it becomes an outage');
    expect(seo.description.length).toBeLessThanOrEqual(160);
    expect(seo.description).toBe(
      'Architecture as code. Generate a BlueprintSpec from application code and IaC, in the browser, the CLI, or your pipeline.'
    );
  });

  it('repeats the homepage snippet in the HTML shell and the PWA manifest', () => {
    const description = resolvePageSeo('/').description;

    expect(shell.match(/name="description"/)?.length).toBe(1);
    expect(shell.match(/property="og:description"/)?.length).toBe(1);
    expect(shell.match(/name="twitter:description"/)?.length).toBe(1);
    expect(
      shell.match(new RegExp(description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))?.length
    ).toBe(3);
    expect(manifest).toContain(`'${description}'`);
  });

  it('resolves distinctive homepage metadata with social share image', () => {
    const seo = resolvePageSeo('/');
    expect(seo.title.toLowerCase()).toContain('archlens');
    expect(seo.title.toLowerCase()).toContain('architecture risk');
    expect(seo.description.toLowerCase()).toMatch(/canvas|tracelens|outage|blueprint|share/);
    expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}/`);
    expect(seo.ogImageUrl).toBe(SITE_SOCIAL_IMAGE);
    expect(seo.indexable).toBe(true);
  });

  it('gives each product surface a unique title and description', () => {
    const products = [
      '/guide/canvas',
      '/guide/collaborate',
      '/guide/cli',
      '/guide/tracelens',
      '/guide/chaoslens',
      '/guide/advicelens',
      '/guide/schema',
    ] as const;

    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const path of products) {
      const seo = resolvePageSeo(path);
      expect(seo.indexable).toBe(true);
      expect(seo.title.length).toBeGreaterThan(10);
      expect(seo.description.length).toBeGreaterThan(40);
      expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}${path}`);
      expect(seo.title.toLowerCase()).not.toBe('archlens - codebase map explorer');
      titles.add(seo.title);
      descriptions.add(seo.description);
    }

    expect(titles.size).toBe(products.length);
    expect(descriptions.size).toBe(products.length);

    const collaborate = resolvePageSeo('/guide/collaborate');
    expect(collaborate.title.toLowerCase()).toMatch(/share/);
    expect(collaborate.title.toLowerCase()).toMatch(/room/);
    expect(collaborate.title.toLowerCase()).toMatch(/comment/);
    expect(collaborate.canonicalUrl).toBe(`${SITE_ORIGIN}/guide/collaborate`);
  });

  it('covers every docs page path with an SEO record', () => {
    for (const page of DOCS_PAGES) {
      if (page.path.startsWith('/ADRs/')) {
        const seo = resolvePageSeo(page.path);
        expect(seo.path).toBe(page.path);
        expect(seo.title.length).toBeGreaterThan(0);
        expect(seo.description.length).toBeGreaterThan(20);
        expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}${page.path}`);
        expect(seo.indexable).toBe(false);
        continue;
      }

      expect(SEO_CATALOG_PATHS).toContain(page.path);
      const seo = resolvePageSeo(page.path);
      expect(seo.title.length).toBeGreaterThan(0);
      expect(seo.description.length).toBeGreaterThan(20);
      expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}${page.path === '/' ? '/' : page.path}`);
    }
  });

  it('covers the ADR index in the SEO catalog', () => {
    expect(SEO_CATALOG_PATHS).toContain('/ADRs');
    const seo = resolvePageSeo('/ADRs');
    expect(seo.indexable).toBe(true);
    expect(seo.title.toLowerCase()).toContain('decision');
  });

  it('covers the changelog in the SEO catalog', () => {
    expect(SEO_CATALOG_PATHS).toContain('/changelog');
    const seo = resolvePageSeo('/changelog');
    expect(seo.indexable).toBe(true);
    expect(seo.title.toLowerCase()).toContain('changelog');
    expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}/changelog`);
  });

  it('covers the editor parity roadmap and keeps it out of the sitemap', () => {
    expect(SEO_CATALOG_PATHS).toContain('/plans/editor-parity-roadmap');
    const seo = resolvePageSeo('/plans/editor-parity-roadmap');
    expect(seo.indexable).toBe(false);
    expect(seo.title.toLowerCase()).toContain('editor parity');
    expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}/plans/editor-parity-roadmap`);
    expect(listIndexableSeoPaths()).not.toContain('/plans/editor-parity-roadmap');
  });

  it('marks workspace routes as non-indexable with a workspace title', () => {
    const seo = resolvePageSeo('/workspace?lens=chaoslens');
    expect(seo.indexable).toBe(false);
    expect(seo.title.toLowerCase()).toContain('archlens');
    expect(seo.canonicalUrl).toBe(`${SITE_ORIGIN}/workspace`);
  });

  it('builds a sitemap that lists indexable URLs and omits workspace', () => {
    const paths = listIndexableSeoPaths();
    expect(paths).toContain('/');
    expect(paths).toContain('/guide/chaoslens');
    expect(paths).toContain('/guide/tracelens');
    expect(paths).toContain('/journeys');
    expect(paths).toContain('/privacy');
    expect(paths).not.toContain('/workspace');

    const xml = buildSitemapXml(paths, '2026-08-06');
    expect(xml).toContain('<?xml version="1.0"');
    expect(xml).toContain(`${SITE_ORIGIN}/guide/chaoslens`);
    expect(xml).toContain('<urlset');
    expect(xml).not.toContain('/workspace');
  });

  it('builds JSON-LD graph with Organization, WebSite and SoftwareApplication nodes', () => {
    const home = buildJsonLdGraph('/');
    expect(home['@context']).toBe('https://schema.org');
    const graph = home['@graph'] as Array<Record<string, unknown>>;
    const types = graph.map(node => node['@type']);
    expect(types).toContain('Organization');
    expect(types).toContain('WebSite');
    expect(types).toContain('SoftwareApplication');

    const chaos = buildJsonLdGraph('/guide/chaoslens');
    const chaosGraph = chaos['@graph'] as Array<Record<string, unknown>>;
    const apps = chaosGraph.filter(node => node['@type'] === 'SoftwareApplication');
    expect(apps.some(app => String(app.name).toLowerCase().includes('chaoslens'))).toBe(true);
  });
});
