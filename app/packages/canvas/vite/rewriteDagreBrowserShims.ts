/**
 * dagre and graphlib ship browser shims that try `require` and, on any failure,
 * fall back to `window.graphlib` or `window._`. In the VS Code preview IIFE that
 * require is a live function, a circular init returns an empty exports object,
 * and the fallback never runs. Layout then drops to a grid.
 * A direct require lets the bundler bind the real modules.
 */
export function rewriteDagreBrowserShim(id: string, code: string): string | null {
  const path = id.split('?')[0]?.replace(/\\/g, '/') ?? '';
  if (path.endsWith('/dagre/lib/graphlib.js')) {
    return 'module.exports = require("graphlib");\n';
  }
  if (path.endsWith('/dagre/lib/lodash.js') || path.endsWith('/graphlib/lib/lodash.js')) {
    const helpers = code.match(/lodash = (\{[\s\S]*?\});/);
    if (!helpers) return null;
    return `module.exports = ${helpers[1]};\n`;
  }
  return null;
}

export function dagreBrowserShimPlugin() {
  return {
    name: 'dagre-browser-shim',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      const rewritten = rewriteDagreBrowserShim(id, code);
      if (rewritten === null) return null;
      return { code: rewritten, map: null };
    },
  };
}
