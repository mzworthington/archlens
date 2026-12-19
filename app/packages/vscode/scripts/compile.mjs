import { buildSync } from 'esbuild';

buildSync({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  sourcemap: true,
  define: {
    'process.env.POSTHOG_TOKEN': JSON.stringify(process.env.POSTHOG_TOKEN || ''),
    'process.env.POSTHOG_HOST': JSON.stringify(process.env.POSTHOG_HOST || ''),
  },
});
