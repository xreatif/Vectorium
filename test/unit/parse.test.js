import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIcon } from '../../js/svg-parse.js';
import { DOMParser, svg } from '../helpers.js';

const parse = (text) => parseIcon(text, DOMParser);
const codes = (result, level) => result.issues.filter((i) => i.level === level).map((i) => i.code);

test('reads code surrounded by chat text and code fences', () => {
  const r = parse('Berikut ikonnya:\n```svg\n' + svg('<circle cx="32" cy="32" r="10" fill="#f00"/>', 'id="icon-globe" viewBox="0 0 64 64"') + '\n```\nSemoga cocok <3');
  assert.deepEqual(codes(r, 'error'), []);
  assert.equal(r.name, 'icon-globe');
  assert.equal(r.shapes.length, 1);
  assert.equal(r.shapes[0].fill, '#ff0000');
});

test('inherits presentation from svg and g, with style winning over attributes', () => {
  const r = parse(svg('<g stroke-width="3"><path d="M4 4L60 60" stroke="red" style="stroke:#00f"/></g>', 'viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"'));
  assert.deepEqual(r.shapes[0].stroke, { color: '#0000ff', width: 3, cap: 'round', join: 'round', miter: 4 });
  assert.equal(r.shapes[0].fill, null);
});

test('fill defaults to black and currentColor resolves through color', () => {
  const r = parse(svg('<path d="M4 4h8v8z"/><path d="M4 4h8v8z" fill="currentColor" color="#0a0"/>'));
  assert.deepEqual(r.shapes.map((s) => s.fill), ['#000000', '#00aa00']);
});

test('nested transforms multiply in document order', () => {
  const r = parse(svg('<g transform="translate(10 20)"><rect width="4" height="4" transform="scale(2) rotate(90)"/></g>'));
  const m = r.shapes[0].matrix.map((n) => Math.round(n * 1e6) / 1e6 + 0);
  assert.deepEqual(m, [0, 2, -2, 0, 10, 20]);
});

test('rejects unsupported features with a message for each', () => {
  const cases = {
    text: '<text x="1" y="9">A</text>',
    image: '<image href="x.png"/>',
    gradient: '<rect width="9" height="9" fill="url(#g)"/>',
    transparency: '<rect width="9" height="9" opacity=".5"/>',
    dash: '<path d="M0 0h9" stroke="#000" stroke-dasharray="2 2"/>',
    effect: '<g filter="url(#f)"><rect width="9" height="9"/></g>',
    style: '<style>.a{fill:red}</style><rect class="a" width="9" height="9"/>',
    use: '<use href="#a"/>',
    path: '<path d="M0 0 L nonsense"/>',
  };
  for (const [code, body] of Object.entries(cases)) {
    const r = parse(svg(body));
    assert.ok(codes(r, 'error').includes(code), `${code}: got ${codes(r, 'error')}`);
  }
  assert.ok(codes(parse(svg('<rect width="9" height="9" fill="rgba(0,0,0,.4)"/>')), 'error').includes('transparency'));
});

test('rejects more than one icon, broken XML and missing svg', () => {
  const one = svg('<rect width="9" height="9"/>');
  assert.ok(codes(parse(one + one), 'error').includes('multiple'));
  assert.ok(codes(parse('<svg viewBox="0 0 9 9"><rect></svg>'), 'error').includes('syntax'));
  assert.ok(codes(parse('halo'), 'error').includes('no-svg'));
  assert.ok(codes(parse(svg('')), 'error').includes('empty'));
  assert.ok(codes(parse(svg('<rect width="9" height="9"/>', '')), 'error').includes('viewbox'));
});

test('drops scripts with a warning and keeps a full-canvas rectangle apart', () => {
  const r = parse(svg('<script>alert(1)</script><rect width="64" height="64" fill="#fff"/><circle cx="32" cy="32" r="9" onclick="x()"/>'));
  assert.equal(r.shapes.length, 1);
  assert.equal(r.backdrop.fill, '#ffffff');
  assert.deepEqual(codes(r, 'warn'), ['script']);
});

test('hidden elements are skipped and white fills are flagged', () => {
  const r = parse(svg('<rect width="9" height="9" display="none"/><circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="9" fill="white"/>'));
  assert.equal(r.shapes.length, 2);
  assert.deepEqual(codes(r, 'warn'), ['white']);
});
