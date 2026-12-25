import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RATIOS, STYLES, conceptPrompt, readPalette } from '../../js/prompt.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('colors are read from a Color Hunt link or from hex codes', () => {
  const colors = ['#0a0c09', '#1b1f1a', '#2d3f0e', '#8cb31d'];
  for (const text of [
    'https://colorhunt.co/palette/0a0c091b1f1a2d3f0e8cb31d',
    ' colorhunt.co/palette/0A0C091B1F1A2D3F0E8CB31D/ ',
    'https://colorhunt.co/palette/0a0c091b1f1a2d3f0e8cb31d?ref=x',
    '#0a0c09 #1b1f1a, 2d3f0e;#8CB31D',
  ]) assert.deepEqual(readPalette(text), colors, text);
  for (const text of ['', 'https://colorhunt.co/', 'https://colorhunt.co/palettes/popular', 'https://colorhunt.co/palette/0a0c091b1', 'red', '#fff']) {
    assert.deepEqual(readPalette(text), [], text);
  }
});

test('the prompt carries the settings and ends where the theme is typed', () => {
  const prompt = conceptPrompt({ ratio: '16:9', style: 'Filled outline', colors: ['#0a0c09', '#8cb31d'] });
  assert.match(prompt, /16:9, viewBox="0 0 128 72"/);
  assert.match(prompt, /Style: Filled outline\n/);
  assert.match(prompt, /palette: #0a0c09 #8cb31d\n/);
  assert.match(prompt, /80 path points/);
  assert.ok(prompt.endsWith('Theme: '));
  assert.doesNotMatch(prompt, /undefined|\[/);
  assert.match(conceptPrompt({ ratio: '1:1', style: 'Line', colors: [] }), /choose 4 hex colors/);
});

test('page, prompt and skill agree on ratios and styles', () => {
  const page = read('index.html'), skill = read('skill/SKILL.md');
  const values = (name) => [...page.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].map((m) => m[1]);
  assert.deepEqual(values('ratio'), Object.keys(RATIOS));
  assert.deepEqual(values('style'), STYLES);
  for (const [ratio, box] of Object.entries(RATIOS)) assert.ok(skill.includes(`| ${ratio} | \`${box}\` |`), ratio);
  for (const style of STYLES) assert.ok(skill.includes(`\n| ${style} | `), style);
  assert.match(skill, /name: vectorium-icon/);
  assert.match(skill, /If all four are there, go straight to step 2/);
});
