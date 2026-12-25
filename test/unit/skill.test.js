import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIcon } from '../../js/svg-parse.js';
import { buildIcon } from '../../js/geometry.js';
import { DOMParser, loadPathKit } from '../helpers.js';

const text = readFileSync(new URL('../../skill/SKILL.md', import.meta.url), 'utf8');

const countPoints = (icon) => icon.groups.reduce((n, g) => n + g.contours.reduce((m, c) => m + c.segments.length, 0), 0);

test('the point costs in SKILL.md match what Vectorium counts', async () => {
  const PK = await loadPathKit();
  const count = (body, attrs) => countPoints(buildIcon(PK, parseIcon(`<svg viewBox="0 0 64 64" ${attrs}>${body}</svg>`, DOMParser)));
  const stroked = 'fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const row = (name) => text.match(new RegExp(`\\| ${name} \\| ([^|]+) \\| ([^|]+) \\|`)).slice(1).map((cell) => cell.trim());
  for (const [name, body] of [
    ['Circle or ellipse', '<circle cx="32" cy="32" r="20"/>'],
    ['Rectangle', '<rect x="9" y="9" width="40" height="30"/>'],
    ['Rounded rectangle', '<rect x="9" y="9" width="40" height="30" rx="4"/>'],
  ]) {
    assert.deepEqual([count(body, ''), count(body, stroked)], row(name).map(Number), name);
  }
  assert.equal(count('<path d="M10 32H50"/>', stroked), Number(row('Straight line')[1]));
  assert.equal(count('<path d="M10 40L30 20L50 40"/>', stroked) - 6, Number(row('Each extra corner in a stroked line')[1]));
  const [low, high] = row('Arc or single curve')[1].split(' to ').map(Number);
  for (const d of ['M10 40A20 20 0 0 1 50 40', 'M10 40C20 10 40 10 50 40']) {
    const points = count(`<path d="${d}"/>`, stroked);
    assert.ok(points >= low && points <= high, `${d}: ${points}`);
  }
});

test('the examples in SKILL.md respect the point limit, and the stated count is close', async () => {
  const PK = await loadPathKit();
  for (const [, svg] of text.matchAll(/```svg\n([\s\S]*?)```/g)) {
    assert.ok(countPoints(buildIcon(PK, parseIcon(svg, DOMParser))) <= 60);
  }
  const [, stated, example] = text.match(/\nPoints: (\d+)\n\n```svg\n([\s\S]*?)```/);
  const real = countPoints(buildIcon(PK, parseIcon(example, DOMParser)));
  assert.ok(Math.abs(real - stated) <= 5, `stated ${stated}, counted ${real}`);
});

test('every SVG example in SKILL.md passes Vectorium without errors, warnings or rescaling', async () => {
  const PK = await loadPathKit();
  const examples = [...text.matchAll(/```svg\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.ok(examples.length >= 2);
  for (const example of examples) {
    const icon = buildIcon(PK, parseIcon(example, DOMParser));
    assert.ok(icon.groups.length);
    assert.deepEqual(icon.issues.filter((i) => i.level !== 'fixed'), []);
  }
});
