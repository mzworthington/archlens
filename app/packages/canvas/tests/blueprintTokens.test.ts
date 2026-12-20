import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const canvasRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = path.join(canvasRoot, 'src/ui/theme/tokens.css');

function occurrences(text: string, needle: string): number {
  let count = 0;
  let from = 0;
  while (from < text.length) {
    const at = text.indexOf(needle, from);
    if (at === -1) return count;
    count += 1;
    from = at + needle.length;
  }
  return count;
}

describe('blueprint design tokens', () => {
  it('defines canvas, surface, navy, ink, and accent once', () => {
    const tokens = fs.readFileSync(tokensPath, 'utf8');

    expect(tokens).toContain('--color-canvas: #173453');
    expect(tokens).toContain('--color-surface: #061125');
    expect(tokens).toContain('--color-navy: #040914');
    expect(tokens).toContain('--color-ink: #f3f4f6');
    expect(tokens).toContain('--color-accent: #00f0ff');
    expect(occurrences(tokens, '#173453')).toBe(1);
    expect(occurrences(tokens, '#061125')).toBe(1);
    expect(occurrences(tokens, '#040914')).toBe(1);
    expect(occurrences(tokens, '#f3f4f6')).toBe(1);
    expect(occurrences(tokens, '#00f0ff')).toBe(1);
  });

  it('points the shell canvas, ink, and accent at that token set', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');

    expect(stylesheet).toContain("@import './ui/theme/tokens.css'");
    expect(stylesheet).toContain('--color-bp-canvas: var(--color-canvas)');
    expect(stylesheet).toContain('--color-brand-500: var(--color-accent)');
    expect(stylesheet).toContain('color: var(--color-ink)');
    expect(stylesheet).not.toContain('#173453');
    expect(stylesheet).not.toContain('#f3f4f6');
    expect(stylesheet).not.toContain('#00f0ff');
    expect(stylesheet).not.toContain('rgb(0 240 255');
  });

  it('paints the site header from the token set', () => {
    const chrome = ['AppHeader.tsx', 'BrandMark.tsx']
      .map(name =>
        fs.readFileSync(path.join(canvasRoot, 'src/ui/components/AppHeader', name), 'utf8')
      )
      .join('\n');

    expect(chrome).not.toContain('#00f0ff');
    expect(chrome).not.toContain('#061125');
    expect(chrome).not.toContain('#040914');
  });

  it('paints the homepage from the token set', () => {
    const homepage = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/features/docs/DocsHome.tsx'),
      'utf8'
    );

    expect(homepage).not.toContain('#00f0ff');
    expect(homepage).not.toContain('#061125');
    expect(homepage).not.toContain('#040914');
    expect(homepage).not.toContain('240, 255');
    expect(homepage).not.toContain('240,255');
  });

  it('paints the docs chrome from the token set', () => {
    const chrome = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/features/docs/DocsShell.tsx'),
      'utf8'
    );

    expect(chrome).not.toContain('#00f0ff');
    expect(chrome).not.toContain('#061125');
    expect(chrome).not.toContain('#040914');
  });

  it('paints the design-system token cards from the token set', () => {
    const section = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/TokensSection.tsx'),
      'utf8'
    );

    expect(section).not.toContain('border-[#00f0ff]');
    expect(section).not.toContain('bg-[#061125]');
    expect(section).not.toContain('text-[#00f0ff]');
    expect(section).not.toContain('bg-[#040914]');
    expect(section).not.toContain('bg-[#00f0ff]');
    expect(section).not.toContain('divide-[#00f0ff]');
    expect(section).not.toContain('--color-blueprint-bg');
    expect(section).toContain('--color-accent');
  });

  it('paints the design-system identity section from the token set', () => {
    const section = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/IdentitySection.tsx'),
      'utf8'
    );

    expect(section).not.toContain('bg-[#00f0ff]');
    expect(section).not.toContain('border-[#00f0ff]');
    expect(section).not.toContain('text-[#00f0ff]');
    expect(section).not.toContain('bg-[#040914]');
  });

  it('paints the design-system asset pack from the token set', () => {
    const section = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/AssetsSection.tsx'),
      'utf8'
    );

    expect(section).not.toContain('border-[#00f0ff]');
    expect(section).not.toContain('bg-[#00f0ff]');
    expect(section).not.toContain('text-[#00f0ff]');
    expect(section).not.toContain('bg-[#040914]');
  });

  it('paints every remaining screen from the token set', () => {
    const banned = [
      '[#00f0ff]',
      '[#040914]',
      '[#061125]',
      '[#173453]',
      '_#00f0ff',
      'rgba(0, 240, 255',
      'rgba(0,240,255',
      'rgba(6, 17, 37',
      '23 52 83',
      'rgb(4 9 20',
      "'#00f0ff'",
      'rgb(0 240 255',
    ];
    const offenders: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(tsx|ts|css)$/.test(entry.name)) continue;
        if (entry.name === 'tokens.css' || entry.name === 'AssetsSection.tsx') continue;

        const text = fs.readFileSync(full, 'utf8');
        const hits = banned.filter(needle => text.toLowerCase().includes(needle));
        if (hits.length > 0) {
          offenders.push(`${path.relative(canvasRoot, full)} (${hits.join(', ')})`);
        }
      }
    };

    walk(path.join(canvasRoot, 'src'));
    expect(offenders).toEqual([]);
  });

  it('paints canvas status chips with the light paper palette', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');

    for (const tone of ['level', 'ok', 'warn', 'alert']) {
      expect(stylesheet).toContain(
        `html[data-theme='light'] .canvas-status-chip[data-status-tone='${tone}']`
      );
    }
    expect(stylesheet).toContain('background: #eff6ff');
    expect(stylesheet).toContain('background: #ecfdf5');
    expect(stylesheet).toContain('background: #fff7ed');
    expect(stylesheet).toContain('background: #fef2f2');
  });

  it('darkens translucent amber copy on the light paper background', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');

    // Tailwind emits text-amber-200/90 as its own class, so the bare
    // text-amber-200 rule leaves the integrity "Impacted" line pale yellow.
    expect(stylesheet).toContain("html[data-theme='light'] .text-amber-100");
    expect(stylesheet).toContain("html[data-theme='light'] .text-amber-100\\/90");
    expect(stylesheet).toContain("html[data-theme='light'] .text-amber-200\\/90");
    expect(stylesheet).toContain("html[data-theme='light'] .text-amber-400\\/90");
  });

  it('maps every light-text color utility used in canvas components for light mode', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');
    const lightSection = stylesheet
      .split("html[data-theme='light']")
      .slice(1)
      .join('')
      .replace(/\\\//g, '/')
      .replace(/\\:/g, ':');

    const usedClasses = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(tsx|ts)$/.test(entry.name) || /\.test\.(tsx|ts)$/.test(entry.name)) continue;
        const text = fs.readFileSync(full, 'utf8');
        const matches =
          text.match(
            /(?<![a-zA-Z0-9:-])text-(?:amber|rose|red|emerald|violet|purple|sky|blue|cyan|orange)-(?:400|300|200|100|50)(?![0-9])(?:\/\d+)?/g
          ) ?? [];
        for (const m of matches) usedClasses.add(m);
      }
    };
    walk(path.join(canvasRoot, 'src'));

    const unmapped = [...usedClasses].filter(cls => {
      const escaped = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return !new RegExp(`\\.${escaped}(?=[\\s,:{])`).test(lightSection);
    });
    expect(unmapped).toEqual([]);
  });

  it('keeps muted slate copy and primary buttons readable in both themes', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');
    expect(stylesheet).toContain("html:not([data-theme='light']) .text-slate-500");
    expect(stylesheet).toContain("html:not([data-theme='light']) .text-slate-600");
    expect(stylesheet).toContain("html[data-theme='light'] .bg-brand-700");
    expect(stylesheet).toContain("html[data-theme='light'] .hover\\:bg-slate-900:hover");
    expect(stylesheet).toContain("html[data-theme='light'] .hover\\:text-white:hover");
  });

  it('paints IDE sidebar chrome from the host colour theme', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');

    expect(stylesheet).toContain("html[data-theme='ide']");
    expect(stylesheet).toContain('--vscode-sideBar-background');
    expect(stylesheet).toContain('--vscode-sideBar-foreground');
    expect(stylesheet).toContain('--vscode-descriptionForeground');
    expect(stylesheet).toContain('--vscode-textLink-foreground');
    expect(stylesheet).toContain('--vscode-button-background');
    expect(stylesheet).toContain('--vscode-font-family');
    expect(stylesheet).toContain("html[data-theme='ide'] .bg-slate-950");
    expect(stylesheet).toContain("html[data-theme='ide'] .text-slate-400");
    expect(stylesheet).toContain("html[data-theme='ide'] .bg-brand-600");
    expect(stylesheet).toContain("html[data-theme='ide'] .border-slate-900");
  });

  it('defines the light paper token set on the light theme', () => {
    const tokens = fs.readFileSync(tokensPath, 'utf8');

    expect(tokens).toContain("html[data-theme='light']");
    expect(tokens).toContain('--color-canvas: #e8eef3');
    expect(tokens).toContain('--color-surface: #ffffff');
    expect(tokens).toContain('--color-navy: #d7e0e8');
    expect(tokens).toContain('--color-ink: #152033');
    expect(tokens).toContain('--color-accent: #0c6b78');
  });

  it('labels token swatches as canvas, surface, ink, and accent', () => {
    const section = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/TokensSection.tsx'),
      'utf8'
    );

    expect(section).toContain('--color-canvas');
    expect(section).toContain('--color-surface');
    expect(section).toContain('--color-ink');
    expect(section).toContain('--color-accent');
    expect(section).not.toContain('Cyan Primary');
    expect(section).not.toContain('--color-blueprint-border');
  });

  it('names status and category colors in the same token set', () => {
    const tokens = fs.readFileSync(tokensPath, 'utf8');
    const names = [
      '--color-status-healthy',
      '--color-status-warning',
      '--color-status-error',
      '--color-category-platform',
      '--color-category-intelligence',
      '--color-category-resilience',
      '--color-category-contract',
    ];

    for (const name of names) {
      expect(tokens).toContain(`${name}:`);
    }
  });

  it('paints node status and product categories from those tokens', () => {
    const shared = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/shared.ts'),
      'utf8'
    );
    const sandbox = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/components/designSystem/SandboxSection.tsx'),
      'utf8'
    );
    const homepage = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/features/docs/DocsHome.tsx'),
      'utf8'
    );

    expect(shared).toContain('text-category-platform');
    expect(shared).toContain('--color-status-healthy');
    expect(shared).not.toContain('text-sky-300');
    expect(shared).not.toContain('text-emerald-300');
    expect(sandbox).toContain('NODE_STATUS_STYLES');
    expect(sandbox).toContain('NODE_STATUS_MARKERS');
    expect(sandbox).not.toContain('bg-emerald-400');
    expect(sandbox).not.toContain('#10b981');
    expect(homepage).toContain('PRODUCT_CATEGORY_STYLES');
    expect(homepage).not.toContain('text-emerald-300');
    expect(homepage).not.toContain('border-emerald-');
  });

  it('paints a docs guide from ink, navy, and accent', () => {
    const stylesheet = fs.readFileSync(path.join(canvasRoot, 'src/index.css'), 'utf8');
    const proseStart = stylesheet.indexOf('\n.docs-prose {');
    const prose = stylesheet.slice(proseStart);
    const guide = fs.readFileSync(
      path.join(canvasRoot, 'src/ui/features/docs/MarkdownView.tsx'),
      'utf8'
    );

    expect(prose).toContain('var(--color-ink)');
    expect(prose).toContain('var(--color-accent)');
    expect(prose).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(guide).toContain('text-accent');
    expect(guide).toContain('bg-navy');
    expect(guide).not.toContain('text-brand-300');
    expect(guide).not.toContain('text-slate-');
  });

  it('reads swatch hex from the token stylesheet', () => {
    const theme = fs.readFileSync(
      path.join(canvasRoot, 'src/infrastructure/theme/designTheme.ts'),
      'utf8'
    );
    const reader = fs.readFileSync(path.join(canvasRoot, 'src/ui/theme/designTokens.ts'), 'utf8');

    expect(theme).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(reader).toContain('virtual:archlens-design-tokens');
    expect(reader).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});
