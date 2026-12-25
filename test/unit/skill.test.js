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

test('SKILL.md asks first, and answers with code instead of an image', () => {
  const [front] = text.match(/^---\n[\s\S]*?\n---/);
  assert.match(front, /first asks about aspect ratio, color palette, style/);
  assert.match(front, /never with a generated image/);
  const ask = text.slice(text.indexOf('## Step 1: ask'), text.indexOf('## Step 2'));
  for (const topic of ['Aspect ratio', 'Color palette', 'Style', 'Composition']) assert.ok(ask.includes(`**${topic}:**`), topic);
  assert.ok(text.indexOf('Ask before you draw') < text.indexOf('## Step 1: ask') && text.includes('Do not call an image generation'));
  assert.doesNotMatch(text, /choose one yourself|Ask only when the object is unclear/);
});

test('the canvases in SKILL.md have the ratio they are listed under', () => {
  const rows = [...text.matchAll(/\| (\d+):(\d+) \| `0 0 (\d+) (\d+)` \| \((\d+), (\d+)\) \|/g)].map((m) => m.slice(1).map(Number));
  assert.equal(rows.length, 3);
  for (const [a, b, w, h, x, y] of rows) assert.deepEqual([w * b, x, y], [h * a, w / 2, h / 2]);
});

test('every style offered in the questions has rules, and the unsuitable ones are refused', () => {
  const offered = [...text.match(/3\. \*\*Style:\*\* (A\. .*?) Describe/)[1].matchAll(/[A-Z]\. ([^.]+)\./g)].map((m) => m[1]);
  assert.deepEqual(offered, ['Line', 'Solid', 'Flat', 'Filled outline', 'Duotone']);
  for (const style of offered) assert.ok(text.includes(`\n| ${style} | `), style);
  assert.match(text, /Never use a gradient, glassmorphism, realistic 3D or hand-drawn style/);
});

test('filled outline and duotone icons drawn by the rules stay within the point limit', async () => {
  const PK = await loadPathKit();
  const icons = {
    outline: `<svg viewBox="0 0 64 64" stroke="#1d3b53" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <rect x="8" y="20" width="48" height="34" rx="4" fill="#f2a541"/>
      <path d="M24 20V12H40V20" fill="none"/>
      <path d="M8 32H56" fill="none"/>
      <rect x="27" y="28" width="10" height="9" rx="2" fill="#ffd98e"/>
    </svg>`,
    duotone: `<svg viewBox="0 0 64 64">
      <path fill="#0f766e" d="M8 30L32 10L56 30V34H8Z"/>
      <rect x="14" y="34" width="36" height="20" fill="#99d5cd"/>
      <rect x="27" y="40" width="10" height="14" fill="#0f766e"/>
      <circle cx="32" cy="24" r="4" fill="#99d5cd"/>
    </svg>`,
  };
  for (const [name, svg] of Object.entries(icons)) {
    const icon = buildIcon(PK, parseIcon(svg, DOMParser));
    assert.deepEqual(icon.issues.filter((i) => i.level !== 'fixed'), [], name);
    assert.ok(countPoints(icon) <= 80, `${name}: ${countPoints(icon)}`);
  }
});
