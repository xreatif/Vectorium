import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const vendor = new URL('../vendor/', import.meta.url);

export const DOMParser = new JSDOM('').window.DOMParser;

let pathKit;
export function loadPathKit() {
  // vendor/pathkit.js is UMD; evaluate it as CommonJS because this package is ESM.
  pathKit ??= (() => {
    const module = { exports: {} };
    const source = readFileSync(new URL('pathkit.js', vendor), 'utf8');
    new Function('module', 'exports', 'require', '__dirname', source)(module, module.exports, require, vendor.pathname);
    return module.exports({ wasmBinary: readFileSync(new URL('pathkit.wasm', vendor)) });
  })();
  return pathKit;
}

export const svg = (body, attrs = 'viewBox="0 0 64 64"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;
