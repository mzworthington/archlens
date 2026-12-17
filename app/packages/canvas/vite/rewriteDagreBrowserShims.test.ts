import { describe, expect, it } from 'vitest';
import { rewriteDagreBrowserShim } from './rewriteDagreBrowserShims';

const graphlibShim = `var graphlib;

if (typeof require === "function") {
  try {
    graphlib = require("graphlib");
  } catch (e) {
  }
}

if (!graphlib) {
  graphlib = window.graphlib;
}

module.exports = graphlib;
`;

describe('rewriteDagreBrowserShim', () => {
  it('exports the real graphlib module from dagre’s browser shim', () => {
    const rewritten = rewriteDagreBrowserShim('/node_modules/dagre/lib/graphlib.js', graphlibShim);

    expect(rewritten).toBe('module.exports = require("graphlib");\n');
  });

  it('loads dagre lodash helpers with require instead of window._', () => {
    const lodashShim = `var lodash;

if (typeof require === "function") {
  try {
    lodash = {
      constant: require("lodash/constant"),
      cloneDeep: require("lodash/cloneDeep")
    };
  } catch (e) {
    // continue regardless of error
  }
}

if (!lodash) {
  lodash = window._;
}

module.exports = lodash;
`;

    const rewritten = rewriteDagreBrowserShim('/node_modules/dagre/lib/lodash.js', lodashShim);

    expect(rewritten).toBe(
      'module.exports = {\n      constant: require("lodash/constant"),\n      cloneDeep: require("lodash/cloneDeep")\n    };\n'
    );
  });
});
