import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIcon } from '../../js/svg-parse.js';
import { buildIcon } from '../../js/geometry.js';
import { rowsOf, mismatch } from '../../js/coverage.js';
import { DOMParser, loadPathKit, svg } from '../helpers.js';

const PK = await loadPathKit();
const build = (body, attrs) => buildIcon(PK, parseIcon(svg(body, attrs), DOMParser));

function area(groups) {
  const rings = [];
  for (const { contours } of groups) for (const { start, segments } of contours) {
    let from = start, sum = 0;
    for (const s of segments) {
      const to = s.slice(-2);
      sum += (from[0] * to[1] - from[1] * to[0]) / 2;
      from = to;
    }
    rings.push(Math.abs(sum));
  }
  // One outer contour with holes inside it.
  return 2 * Math.max(...rings) - rings.reduce((a, b) => a + b);
}

test('coverage detects a missing hole', () => {
  const box = (x, y, w) => [[0, x, y], [1, x + w, y], [1, x + w, y + w], [1, x, y + w], [5]];
  const range = [0, 100];
  const ring = rowsOf([...box(0, 0, 100), ...box(20, 20, 60)], 'evenodd', range);
  const solid = rowsOf([...box(0, 0, 100), ...box(20, 20, 60)], 'nonzero', range);
  assert.equal(mismatch([ring], ring), 0);
  assert.ok(Math.abs(mismatch([ring], solid) - 3600 / 6400) < 0.02);
});

// PathKit's simplify fills this outline in at some scales, including 4000/24.
test('an outline that PathKit first gets wrong is still a thin ring', () => {
  const icon = build('<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
    'viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');
  assert.deepEqual(icon.issues.filter((i) => i.level === 'error'), []);
  const units = area(icon.groups) / (4000 / 24) ** 2;
  assert.ok(units > 90 && units < 140, `area ${units}`);
});

test('zero-length lines with round caps become dots', () => {
  const icon = build('<line x1="32" y1="32" x2="32" y2="32" stroke="#000" stroke-width="8" stroke-linecap="round"/>');
  assert.equal(icon.groups.length, 1);
  assert.equal(icon.groups[0].contours.length, 1);
});
