import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../css/app.css', import.meta.url), 'utf8');
const theme = { light: {}, dark: {} };
for (const [, name, light, dark] of css.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi)) {
  theme.light[name] = light;
  theme.dark[name] = dark;
}

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum ratio]: 4.5 for text, 3 for control borders and focus rings.
const PAIRS = [
  ['ink', 'ground', 4.5], ['ink', 'field', 4.5], ['ink', 'stage', 4.5], ['ink', 'line', 4.5],
  ['muted', 'ground', 4.5], ['muted', 'field', 4.5], ['muted', 'gutter-fill', 4.5],
  ['accent', 'ground', 3], ['accent', 'field', 3], ['accent', 'stage', 3],
  ['on-btn', 'btn', 4.5], ['on-btn', 'btn-hover', 4.5],
  ['bad', 'ground', 4.5], ['warn', 'ground', 4.5],
  ['edge', 'ground', 3], ['edge', 'field', 3],
  ['ground', 'ink', 4.5],
  ['code-tag', 'field', 4.5], ['code-name', 'field', 4.5], ['code-string', 'field', 4.5],
];

for (const mode of ['light', 'dark']) {
  test(`${mode} theme meets WCAG AA contrast`, () => {
    for (const [fg, bg, min] of PAIRS) {
      const a = theme[mode][fg] ?? theme.light[fg], b = theme[mode][bg] ?? theme.light[bg];
      assert.ok(a && b, `missing --${fg} or --${bg}`);
      const ratio = contrast(a, b);
      assert.ok(ratio >= min, `${mode}: --${fg} ${a} on --${bg} ${b} is ${ratio.toFixed(2)}, needs ${min}`);
    }
  });
}

test('the dark theme uses the requested palette', () => {
  const dark = Object.values(theme.dark);
  for (const color of ['#0a0c09', '#1b1f1a', '#2d3f0e', '#8cb31d']) assert.ok(dark.includes(color) || css.toLowerCase().includes(color), color);
});

test('the line number column is a grey just apart from the code panel', () => {
  for (const mode of ['light', 'dark']) {
    const { 'gutter-fill': gutter, field } = theme[mode];
    const ratio = contrast(gutter, field);
    assert.ok(ratio > 1.08 && ratio < 1.35, `${mode} ${ratio}`);
    const rgb = [1, 3, 5].map((i) => parseInt(gutter.slice(i, i + 2), 16));
    assert.ok(Math.max(...rgb) - Math.min(...rgb) <= 4, gutter);
  }
});
