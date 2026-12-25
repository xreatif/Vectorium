import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight } from '../../js/highlight.js';

const text = (lines) => lines.map((line) => line.map(([, t]) => t).join('')).join('\n');

test('tags, attribute names, values and comments get their own kind', () => {
  const [line] = highlight('<path d="M0 0" fill=\'#f00\'/><!-- hi -->');
  assert.deepEqual(line.filter(([k]) => k !== 'space'), [
    ['tag', '<path'], ['name', 'd'], ['mark', '='], ['string', '"M0 0"'],
    ['name', 'fill'], ['mark', '='], ['string', "'#f00'"], ['tag', '/>'], ['comment', '<!-- hi -->'],
  ]);
});

test('no character is lost or added, also in broken code', () => {
  for (const code of ['', '\n', 'halo', 'a < b\n\n<svg', '<svg viewBox="0 0\n<g>', '<!-- open\n<g/>', '</svg>\n', '<a b=\'c"d\' / x>1 > 2', '\t<g\r\n  id = "a"\n>\n</g>\n\n']) {
    assert.equal(text(highlight(code)), code, JSON.stringify(code));
  }
  assert.equal(highlight('a\nb\n').length, 3);
});

test('a large paste is split quickly and a huge one stays plain', () => {
  const long = '<path d="M0 0L9 9" fill="#abc"/>\n'.repeat(6000);
  const start = performance.now();
  assert.equal(text(highlight(long)), long);
  assert.ok(performance.now() - start < 500);
  assert.deepEqual(new Set(highlight(long.repeat(2)).flat().map(([k]) => k)), new Set(['plain']));
});
