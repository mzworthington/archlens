import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const headersPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '_headers');

describe('_headers (Cloudflare Pages)', () => {
  it('keeps version.json uncacheable and HTML revalidating for deploy smoke', () => {
    const text = fs.readFileSync(headersPath, 'utf8');
    expect(text).toMatch(/\/version\.json[\s\S]*Cache-Control:\s*no-store/);
    expect(text).toMatch(/\/\*\.html[\s\S]*Cache-Control:\s*no-cache/);
  });

  it('busts the service worker script so Firefox cannot install a stale sw.js', () => {
    const text = fs.readFileSync(headersPath, 'utf8');
    expect(text).toMatch(/\/sw\.js[\s\S]*Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/);
  });

  it('sends a CSP with frame-ancestors none so the canvas cannot be framed', () => {
    const text = fs.readFileSync(headersPath, 'utf8');
    expect(text).toMatch(/\/\*[\s\S]*Content-Security-Policy:[\s\S]*frame-ancestors 'none'/);
  });
});
