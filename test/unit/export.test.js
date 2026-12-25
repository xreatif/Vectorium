import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseIcon } from '../../js/svg-parse.js';
import { buildIcon } from '../../js/geometry.js';
import { toSvg, toEps } from '../../js/export.js';
import { DOMParser, loadPathKit, svg } from '../helpers.js';

const PK = await loadPathKit();
const icon = buildIcon(PK, parseIcon(svg('<title>Buku & Pena</title><circle cx="32" cy="32" r="20" fill="none" stroke="#c03" stroke-width="8"/><rect x="28" y="28" width="8" height="8" fill="#036"/>'), DOMParser));

test('SVG has a 4000 artboard, a named group, only filled paths and round-trips', () => {
  const out = toSvg(icon);
  assert.match(out, /viewBox="0 0 4000 4000"/);
  assert.match(out, /<g id="buku-pena"/);
  assert.doesNotMatch(out, /stroke|<rect|<circle|transform/);
  const again = parseIcon(out, DOMParser);
  assert.deepEqual(again.issues.filter((i) => i.level === 'error'), []);
  assert.deepEqual(again.shapes.map((s) => s.fill), ['#cc0033', '#003366']);
});

test('a non-square artboard is written with its own width and height', () => {
  const wide = buildIcon(PK, parseIcon(svg('<rect x="4" y="4" width="56" height="24"/>', 'viewBox="0 0 128 64"'), DOMParser));
  assert.match(toSvg(wide), /width="8000" height="4000" viewBox="0 0 8000 4000"/);
  assert.match(toEps(wide), /%%BoundingBox: 0 0 8000 4000/);
});

test('EPS header is valid and has no raster or stroke operators', () => {
  const eps = toEps(icon, new Date('2026-01-02T03:04:05Z'));
  assert.ok(eps.startsWith('%!PS-Adobe-3.0 EPSF-3.0\n'));
  assert.match(eps, /curveto/);
  assert.match(eps, /0\.8 0 0\.2 setrgbcolor/);
  assert.match(eps, /%%BoundingBox: 0 0 4000 4000/);
  assert.match(eps, /%%EOF\n$/);
  assert.doesNotMatch(eps, /\bimage\b|\bstroke\b|\bshow\b/);
  assert.match(eps, /^[\x00-\x7f]*$/);
});

test('Ghostscript renders the EPS upright, with the ring hole transparent', (t) => {
  try { execFileSync('gs', ['--version']); } catch { return t.skip('Ghostscript not installed'); }
  const dir = mkdtempSync(join(tmpdir(), 'vectorium-'));
  // The dot sits above centre so a missing vertical flip would be caught.
  const upright = buildIcon(PK, parseIcon(svg('<circle cx="32" cy="32" r="20" fill="none" stroke="#c03" stroke-width="8"/><rect x="28" y="18" width="8" height="8" fill="#036"/>'), DOMParser));
  writeFileSync(join(dir, 'a.eps'), toEps(upright));
  execFileSync('gs', ['-q', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-r7.2', '-sDEVICE=ppmraw', `-sOutputFile=${dir}/a.ppm`, `${dir}/a.eps`]);
  const ppm = readFileSync(join(dir, 'a.ppm'));
  const px = ppm.subarray(ppm.length - 400 * 400 * 3);
  const at = (x, y) => [...px.subarray((y * 400 + x) * 3, (y * 400 + x) * 3 + 3)];
  assert.deepEqual(at(200, 137), [0, 51, 102]);
  assert.deepEqual(at(200, 263), [255, 255, 255]);
  assert.deepEqual(at(75, 200), [204, 0, 51]);
  assert.deepEqual(at(5, 5), [255, 255, 255]);
});

test('the files of an icon never carry a background shape', () => {
  assert.equal(toSvg(icon).match(/<path /g).length, icon.groups.length);
  assert.equal(toEps(icon).match(/newpath/g).length, icon.groups.length);
});
