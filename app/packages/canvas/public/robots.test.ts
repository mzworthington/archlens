import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const robotsPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'robots.txt');

describe('robots.txt', () => {
  it('allows Google-Extended and AI search/user agents, disallows bulk trainers', () => {
    const text = fs.readFileSync(robotsPath, 'utf8');
    expect(text).toMatch(/User-agent:\s*Google-Extended[\s\S]*?Allow:\s*\//);
    expect(text).toMatch(/User-agent:\s*OAI-SearchBot[\s\S]*?Allow:\s*\//);
    expect(text).toMatch(/User-agent:\s*ChatGPT-User[\s\S]*?Allow:\s*\//);
    expect(text).toMatch(/User-agent:\s*GPTBot[\s\S]*?Disallow:\s*\//);
    expect(text).toMatch(/User-agent:\s*ClaudeBot[\s\S]*?Disallow:\s*\//);
    expect(text).toMatch(/User-agent:\s*CCBot[\s\S]*?Disallow:\s*\//);
    expect(text).toMatch(/Disallow:\s*\/workspace\/?/);
    expect(text).toContain('Sitemap: https://archlens.dev/sitemap.xml');
  });
});
