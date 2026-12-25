import test from 'node:test';
import assert from 'node:assert/strict';
import { cmdsToContours, tidyContour, pointAt } from '../../js/curves.js';
import { loadPathKit } from '../helpers.js';

const count = (cs) => cs.reduce((n, c) => n + c.segments.length, 0);

test('a stroked circle becomes two rings of at most 6 curves that stay on the circle', async () => {
  const PK = await loadPathKit();
  const p = PK.FromSVGString('M400 2000A1600 1600 0 1 1 3600 2000A1600 1600 0 1 1 400 2000Z');
  p.stroke({ width: 160, join: PK.StrokeJoin.ROUND, cap: PK.StrokeCap.ROUND, miter_limit: 4 });
  p.simplify();
  const rings = cmdsToContours(p.toCmds()).map((c) => tidyContour(c, 1));
  assert.equal(rings.length, 2);
  for (const ring of rings) {
    assert.ok(ring.segments.length <= 6, `got ${ring.segments.length}`);
    for (let i = 0; i < ring.segments.length; i++) {
      for (const t of [0, 0.25, 0.5, 0.75]) {
        const [x, y] = pointAt(ring, i, t);
        const r = Math.hypot(x - 2000, y - 2000);
        assert.ok(Math.min(Math.abs(r - 1520), Math.abs(r - 1680)) < 2.5, `r=${r}`);
      }
    }
  }
});

test('corners survive and collinear points are removed', () => {
  const cmds = [[0, 0, 0], [1, 500, 0], [1, 1000, 0], [1, 1000, 1000], [1, 0, 1000], [5]];
  const [c] = cmdsToContours(cmds).map((x) => tidyContour(x, 1));
  assert.equal(c.segments.length, 4);
  const xs = c.segments.map((s) => s.slice(-2).join());
  assert.deepEqual(xs.sort(), ['0,0', '0,1000', '1000,0', '1000,1000']);
});

test('conics convert to cubics that follow the arc', () => {
  const w = Math.SQRT1_2;
  const [c] = cmdsToContours([[0, 1000, 0], [3, 1000, 1000, 0, 1000, w], [1, 0, 0], [5]]);
  const [x, y] = pointAt(c, 0, 0.5);
  assert.ok(Math.abs(Math.hypot(x, y) - 1000) < 1);
  assert.equal(count([c]), 3);
});
