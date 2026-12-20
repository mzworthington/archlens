import React from 'react';
import { Link } from 'wouter';
import {
  ArrowRight,
  FileCode2,
  GitBranch,
  Layers,
  Lightbulb,
  ScanSearch,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PRODUCT_CATEGORY_STYLES } from '../../components/designSystem/shared';
import { DocsShell } from './DocsShell';
import { TodayJobs } from './TodayJobs';
import { PRODUCT_HERO } from '../../content/productOutcomes';
import { CREATE_BLANK_WORKSPACE_URL } from '../../../application/navigation/workspaceUrl';

const VSCODE_MARKETPLACE_URL =
  'https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion';
const OPEN_VSX_URL = 'https://open-vsx.org/extension/mzworthington/archlens-ide-companion';

type Product = {
  title: string;
  tagline: string;
  details: string;
  href: string;
  category: 'Platform' | 'Intelligence' | 'Resilience' | 'Contract';
  icon: LucideIcon;
  featured?: boolean;
  foundational?: boolean;
  role?: 'Observes' | 'Prescribes';
};

const PRODUCTS: Product[] = [
  {
    title: 'ArchLens Canvas',
    tagline: 'The map you work on',
    details:
      'Open a local folder, or a catalog your pipeline published. Share a live editing link so peers can join the same map.',
    href: '/guide/canvas',
    category: 'Platform',
    icon: Layers,
    featured: true,
  },
  {
    title: 'ArchLens CLI',
    tagline: 'Scan the repo',
    details: 'Writes BlueprintSpec from source. Open it in Canvas. Check it in CI.',
    href: '/guide/cli',
    category: 'Platform',
    icon: Terminal,
    featured: true,
  },
  {
    title: 'TraceLens',
    tagline: 'Git hotspots on the map',
    details:
      'Churn, coupling and complexity attach to the same entityRef nodes. Not a second dashboard.',
    href: '/guide/tracelens',
    category: 'Intelligence',
    role: 'Observes',
    icon: GitBranch,
  },
  {
    title: 'ChaosLens',
    tagline: 'Break a service on the map',
    details:
      'Monte Carlo on the diagram you have open. Blast radius and SLA bands in the browser. Production stays up.',
    href: '/guide/chaoslens',
    category: 'Resilience',
    icon: ShieldAlert,
  },
  {
    title: 'AdviceLens',
    tagline: 'What to fix first',
    details:
      'One ranked list from TraceLens and ChaosLens. Same items in Canvas, the CLI and CI. Not a chatbot.',
    href: '/guide/advicelens',
    category: 'Intelligence',
    role: 'Prescribes',
    icon: Lightbulb,
  },
  {
    title: 'BlueprintSpec',
    tagline: 'Architecture as code',
    details:
      'Opinionated YAML every ArchLens surface reads and writes. Typed nodes, stable entityRef and a public schema. The diagram is a view of the file.',
    href: '/guide/schema',
    category: 'Contract',
    icon: FileCode2,
    foundational: true,
  },
  {
    title: 'ChaosSpec',
    tagline: 'Scenarios for ChaosLens',
    details: 'Binds faults to a BlueprintSpec diagram. Same checks in Canvas, CLI and CI.',
    href: '/guide/chaos-spec',
    category: 'Contract',
    icon: FileCode2,
    foundational: true,
  },
];

const ROLE_STYLES: Record<NonNullable<Product['role']>, string> = {
  Observes: PRODUCT_CATEGORY_STYLES.Intelligence,
  Prescribes: 'text-rose-300 border-rose-500/20 bg-rose-500/10',
};

function productBadge(product: Product): { label: string; className: string } {
  if (product.role) {
    return { label: product.role, className: ROLE_STYLES[product.role] };
  }
  return { label: product.category, className: PRODUCT_CATEGORY_STYLES[product.category] };
}

function productGuideCta(product: Product): string {
  return `${product.title.replace(/^ArchLens /, '')} guide`;
}

function ProductCard({ product }: { product: Product }) {
  const Icon = product.icon;
  const badge = productBadge(product);

  if (product.foundational) {
    return (
      <Link
        href={product.href}
        aria-label={`${product.title}: ${product.tagline}`}
        className="group flex flex-col gap-4 rounded-xl border border-category-contract/25 bg-navy/80 p-5 transition-all hover:border-category-contract/40 hover:bg-surface/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-category-contract/50 sm:flex-row sm:items-center"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-category-contract/20 bg-category-contract/10 text-category-contract">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-ink group-hover:text-category-contract transition-colors">
              {product.title}
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${badge.className}`}
            >
              {badge.label}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-300">{product.tagline}</p>
          <p className="mt-1 text-sm text-slate-400 leading-relaxed">{product.details}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-category-contract group-hover:gap-2 transition-all sm:self-center">
          {productGuideCta(product)}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </Link>
    );
  }

  return (
    <Link
      href={product.href}
      aria-label={`${product.title}: ${product.tagline}`}
      className={`group flex flex-col rounded-xl border bg-navy/80 p-5 transition-all hover:border-accent/35 hover:bg-surface/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
        product.featured ? 'border-accent/25 sm:col-span-1' : 'border-accent/10'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accent/5 text-accent">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>
      <h3 className="mt-4 text-base font-semibold text-ink group-hover:text-accent transition-colors">
        {product.title}
      </h3>
      <p className="mt-1 text-xs font-medium text-slate-300">{product.tagline}</p>
      <p className="mt-2 text-sm text-slate-400 leading-relaxed flex-1">{product.details}</p>
      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent group-hover:gap-2 transition-all">
        {productGuideCta(product)}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </span>
    </Link>
  );
}

const FORMAT_POINTS = [
  {
    title: 'One shape in git',
    body: 'Context, container and component views. Nodes are typed (web-app, rest-api, database). Links use entityRef, so renaming a label does not break the map or the lenses on it.',
  },
  {
    title: 'Checked before it ships',
    body: 'A public JSON Schema and the same rules in the editor, Canvas and archlens validate. A broken entityRef fails the check. It does not wait for a review comment.',
  },
  {
    title: 'The diagram follows the file',
    body: 'Canvas and Mermaid render BlueprintSpec. Mermaid and infrastructure-as-code imports merge into that file. You do not keep a second editable picture that can drift.',
  },
] as const;

const BLUEPRINT_SAMPLE = `level: context
metadata:
  entityRef: checkout
  name: Checkout
nodes:
  - entityRef: checkout/ui
    type: web-app
    name: Checkout UI
  - entityRef: checkout/orders
    type: rest-api
    name: Orders API
dependencies:
  - from: checkout/ui
    to: checkout/orders
    type: direct-call`;

function ArchitectureAsCode() {
  return (
    <section aria-labelledby="aac-heading" className="space-y-6">
      <div className="max-w-3xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-category-contract">
          BlueprintSpec
        </p>
        <h2
          id="aac-heading"
          className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-ink"
        >
          Architecture as code
        </h2>
        <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
          BlueprintSpec is ArchLens&apos;s architecture-as-code (AaC) format: one opinionated YAML
          file in git. Canvas, the CLI and CI read and write that file. The narrow shape is the
          point.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        <div className="grid gap-3">
          {FORMAT_POINTS.map(point => (
            <div
              key={point.title}
              className="rounded-xl border border-category-contract/20 bg-navy/80 p-5"
            >
              <h3 className="text-base font-semibold text-ink">{point.title}</h3>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{point.body}</p>
            </div>
          ))}
          <Link
            href="/guide/schema"
            className="inline-flex items-center gap-1 text-xs font-semibold text-category-contract hover:text-ink transition-colors"
          >
            Read the BlueprintSpec guide
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <figure className="rounded-xl border border-category-contract/25 bg-navy p-4 sm:p-5">
          <figcaption className="mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-category-contract">
            checkout.yaml · BlueprintSpec
          </figcaption>
          <pre className="overflow-x-auto text-xs leading-relaxed text-slate-300">
            <code>{BLUEPRINT_SAMPLE}</code>
          </pre>
          <p className="mt-3 text-xs text-slate-500 leading-relaxed">
            Canvas draws this file. CI can reject it when an entityRef does not resolve.
          </p>
        </figure>
      </div>
    </section>
  );
}

export const DocsHome: React.FC = () => {
  const featured = PRODUCTS.filter(p => p.featured);
  const foundational = PRODUCTS.filter(p => p.foundational);
  const suite = PRODUCTS.filter(p => !p.featured && !p.foundational);

  return (
    <DocsShell layout="landing">
      <div data-testid="docs-home" className="space-y-14">
        <section className="relative overflow-hidden rounded-2xl border border-accent/10 bg-surface/50 p-6 sm:p-10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,color-mix(in_srgb,var(--color-accent)_12%,transparent),transparent)]" />
          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_14rem] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                  ArchLens
                </p>
                <span className="rounded-full border border-category-contract/30 bg-category-contract/10 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-category-contract">
                  Open source
                </span>
                <span className="rounded-full border border-category-platform/30 bg-category-platform/10 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-category-platform">
                  Local first
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-slate-200">
                  Architecture as code
                </span>
                <a
                  href={VSCODE_MARKETPLACE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-accent hover:border-accent/50 hover:bg-accent/15 transition-colors"
                >
                  VS Code extension available
                </a>
                <a
                  href={OPEN_VSX_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-accent hover:border-accent/50 hover:bg-accent/15 transition-colors"
                >
                  Open VSX listing available
                </a>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-ink leading-[1.1]">
                {PRODUCT_HERO.headline}
              </h1>
              <p className="mt-4 text-slate-300 text-base sm:text-lg leading-relaxed">
                {PRODUCT_HERO.lede}
              </p>
              <p className="mt-3 text-slate-300 text-base sm:text-lg leading-relaxed">
                {PRODUCT_HERO.collabLine}
              </p>
              <p className="mt-3 text-slate-500 text-sm leading-relaxed">
                {PRODUCT_HERO.trustLine}
              </p>
              <div className="mt-8 flex flex-col sm:flex-row flex-wrap gap-3">
                <Link
                  href="/workspace"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent/90 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-accent transition-colors"
                >
                  Open ArchLens Canvas
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href={CREATE_BLANK_WORKSPACE_URL}
                  className="inline-flex items-center justify-center rounded-xl border border-accent/40 px-5 py-3 text-sm font-semibold text-accent hover:text-ink hover:bg-accent/10 hover:border-accent transition-colors"
                >
                  Create a new workspace
                </Link>
                <Link
                  href="/journeys"
                  className="inline-flex items-center justify-center rounded-xl border border-accent/40 px-5 py-3 text-sm font-semibold text-accent hover:text-ink hover:bg-accent/10 hover:border-accent transition-colors"
                >
                  5-minute walkthrough
                </Link>
                <Link
                  href="/tutorials/getting-started"
                  className="inline-flex items-center justify-center rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5 transition-colors"
                >
                  Install the CLI
                </Link>
              </div>
              <p className="mt-4 text-sm text-slate-500">
                New to ArchLens?{' '}
                <Link href="/guide" className="text-slate-300 hover:text-accent transition-colors">
                  Read the full product guide
                </Link>
              </p>
            </div>
            <div className="flex justify-center lg:justify-end">
              <img
                src="/assets/logo.svg"
                alt=""
                role="presentation"
                className="w-40 sm:w-48 lg:w-56 drop-shadow-[0_0_40px_color-mix(in_srgb,var(--color-accent)_25%,transparent)]"
              />
            </div>
          </div>
        </section>

        <ArchitectureAsCode />

        <TodayJobs showHeading />

        <section aria-labelledby="products-heading">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-5">
            <div>
              <h2
                id="products-heading"
                className="text-xs font-mono uppercase tracking-[0.16em] text-ink/90"
              >
                The tools
              </h2>
            </div>
            <Link
              href="/guide"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-ink transition-colors shrink-0"
            >
              Compare in the guide
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {featured.map(product => (
              <ProductCard key={product.title} product={product} />
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suite.map(product => (
              <ProductCard key={product.title} product={product} />
            ))}
          </div>
          {foundational.length > 0 && (
            <div className="mt-4 grid gap-4">
              {foundational.map(product => (
                <ProductCard key={product.title} product={product} />
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-accent/15 bg-gradient-to-br from-accent/10 via-transparent to-transparent p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
              <ScanSearch className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-ink">Open the sandbox</h2>
              <p className="mt-1 text-sm text-slate-400 max-w-md">
                Load the demo, fault a service, read the AdviceLens ranking. No sign-up.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              href="/workspace"
              className="inline-flex items-center justify-center rounded-xl bg-accent/90 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-accent transition-colors"
            >
              Open canvas
            </Link>
            <Link
              href="/tutorials/getting-started"
              className="inline-flex items-center justify-center rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/5 transition-colors"
            >
              Install the CLI
            </Link>
          </div>
        </section>
      </div>
    </DocsShell>
  );
};
