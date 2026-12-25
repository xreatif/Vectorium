import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIcon } from '../../js/svg-parse.js';
import { buildIcon, bounds } from '../../js/geometry.js';
import { DOMParser, loadPathKit, svg } from '../helpers.js';

const PK = await loadPathKit();
const build = (body, attrs) => buildIcon(PK, parseIcon(svg(body, attrs), DOMParser));
const near = (a, b, tol = 2) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= tol, `${a} vs ${b}`));

test('scale is fixed by the viewBox so stroke weight matches across a set', () => {
  const icon = build('<path d="M12 32H52" stroke="#111" stroke-width="4" fill="none"/>');
  const [x0, y0, x1, y1] = bounds(icon.groups);
  near([x1 - x0, y1 - y0], [2500, 250]);
});

test('off-centre art is centred without rescaling', () => {
  const icon = build('<rect x="8" y="8" width="16" height="16"/>');
  near(bounds(icon.groups), [1500, 1500, 2500, 2500]);
  assert.ok(icon.issues.some((i) => i.code === 'centred'));
});

test('art too close to the edge is scaled into the safe area', () => {
  const icon = build('<circle cx="32" cy="32" r="32"/>');
  near(bounds(icon.groups), [200, 200, 3800, 3800]);
  assert.ok(icon.issues.some((i) => i.code === 'scaled' && i.level === 'warn'));
});

test('overlapping same-colour shapes merge into one contour', () => {
  const icon = build('<rect x="10" y="10" width="30" height="30"/><rect x="24" y="24" width="30" height="30"/>');
  assert.equal(icon.groups.length, 1);
  assert.equal(icon.groups[0].contours.length, 1);
  assert.equal(icon.groups[0].contours[0].segments.length, 8);
});

test('a same-colour shape above another colour is not merged beneath it', () => {
  const icon = build('<rect x="10" y="10" width="40" height="40" fill="red"/><rect x="15" y="15" width="30" height="30" fill="blue"/><rect x="20" y="20" width="10" height="10" fill="red"/>');
  assert.deepEqual(icon.groups.map((g) => g.color), ['#ff0000', '#0000ff', '#ff0000']);
});

test('separate same-colour details with nothing between them share one group', () => {
  const icon = build('<rect x="10" y="10" width="9" height="9" fill="red"/><rect x="40" y="40" width="9" height="9" fill="blue"/><rect x="10" y="40" width="9" height="9" fill="red"/>');
  assert.equal(icon.groups.length, 2);
});

test('holes stay open for evenodd and nonzero winding', () => {
  const outer = 'M10 10H54V54H10Z';
  for (const [d, rule] of [[outer + 'M20 20H44V44H20Z', 'evenodd'], [outer + 'M20 20V44H44V20Z', 'nonzero']]) {
    assert.equal(build(`<path d="${d}" fill-rule="${rule}"/>`).groups[0].contours.length, 2);
  }
  assert.equal(build(`<path d="${outer}M20 20H44V44H20Z"/>`).groups[0].contours.length, 1);
});

test('non-uniform scale distorts the stroke the way browsers draw it', () => {
  const icon = build('<path d="M8 32H24" stroke="#000" stroke-width="4" transform="scale(2 3)" fill="none"/>', 'viewBox="0 0 64 128"');
  const [x0, y0, x1, y1] = bounds(icon.groups);
  near([x1 - x0, y1 - y0], [2000, 750]);
});

test('open filled shapes are closed and reported', () => {
  const icon = build('<path d="M10 10H50V50"/>');
  assert.equal(icon.groups[0].contours[0].segments.length, 3);
  assert.ok(icon.issues.some((i) => i.code === 'closed'));
});

test('fill and stroke on one element keep paint order', () => {
  const icon = build('<circle cx="32" cy="32" r="20" fill="#fc0" stroke="#222" stroke-width="4"/>');
  assert.deepEqual(icon.groups.map((g) => g.color), ['#ffcc00', '#222222']);
});

test('parse errors yield no geometry', () => {
  assert.equal(build('<text>A</text>').groups.length, 0);
});

test('the artboard follows the viewBox ratio and art is centred on it', () => {
  const icon = build('<rect x="10" y="20" width="20" height="10"/>', 'viewBox="0 0 128 64"');
  assert.deepEqual([icon.width, icon.height], [8000, 4000]);
  near(bounds(icon.groups), [3375, 1687.5, 4625, 2312.5]);
  const tall = build('<rect x="4" y="4" width="8" height="8"/>', 'viewBox="0 0 32 64"');
  assert.deepEqual([tall.width, tall.height], [4000, 8000]);
});

test('no side of the artboard is ever under 4000', () => {
  for (const [box, size] of [['0 0 16 9', [7111, 4000]], ['0 0 1080 1350', [4000, 5000]], ['0 0 24 24', [4000, 4000]], ['0 0 1920 1080', [7111, 4000]]]) {
    const icon = build('<circle cx="8" cy="5" r="2"/>', `viewBox="${box}"`);
    assert.deepEqual([icon.width, icon.height], size);
  }
});

const colors = (icon) => icon.groups.map((g) => g.color);
const SKY = '<rect width="160" height="90" fill="#8ecae6"/>';

test('a background keeps its backdrop and its place, and is cropped at the edges', () => {
  const icon = build(`${SKY}<circle cx="130" cy="20" r="10" fill="#ffffff"/><path d="M-20 70C40 40 100 90 180 60V120H-20Z" fill="#2a9d8f"/>`, 'viewBox="0 0 160 90"');
  assert.deepEqual(colors(icon), ['#8ecae6', '#ffffff', '#2a9d8f']);
  assert.deepEqual(icon.issues, []);
  near(bounds([icon.groups[0]]), [0, 0, 7111, 4000]);
  const k = 4000 / 90;
  near(bounds([icon.groups[1]]), [120 * k, 10 * k, 140 * k, 30 * k]);
  const [x0, , x1, y1] = bounds([icon.groups[2]]);
  near([x0, x1, y1], [0, 7111, 4000]);
});

test('a wide backdrop stays even when the rest floats inside it', () => {
  const icon = build(`${SKY}<circle cx="30" cy="20" r="8" fill="#ffb703"/>`, 'viewBox="0 0 160 90"');
  assert.deepEqual(colors(icon), ['#8ecae6', '#ffb703']);
  near(bounds([icon.groups[1]]), [22, 12, 38, 28].map((v) => v * 4000 / 90));
});

test('on a square canvas a backdrop is dropped behind an icon and kept in a scene', () => {
  const backdrop = '<rect width="64" height="64" fill="#ffeedd"/>';
  const icon = build(`${backdrop}<circle cx="32" cy="32" r="20" fill="#cc0033"/>`);
  assert.deepEqual(colors(icon), ['#cc0033']);
  assert.ok(icon.issues.some((i) => i.code === 'background'));
  const scene = build(`${backdrop}<path d="M0 44L30 30L64 48V64H0Z" fill="#cc0033"/>`);
  assert.deepEqual(colors(scene), ['#ffeedd', '#cc0033']);
  near(bounds([scene.groups[1]]), [0, 1875, 4000, 4000]);
});

test('transparent art that runs off a wide canvas is cropped, not shrunk', () => {
  const icon = build('<circle cx="0" cy="45" r="20" fill="#cc0033"/><circle cx="80" cy="45" r="10" fill="#003366"/><circle cx="300" cy="45" r="10" fill="#00aa00"/>', 'viewBox="0 0 160 90"');
  const k = 4000 / 90;
  assert.deepEqual(colors(icon), ['#cc0033', '#003366']);
  near(bounds([icon.groups[0]]), [0, 25 * k, 20 * k, 65 * k]);
  near(bounds([icon.groups[1]]), [70 * k, 35 * k, 90 * k, 55 * k]);
});

test('a straight line without fill="none" leaves no invisible shape behind', () => {
  for (const d of ['M10 32H54', 'M32 10V54', 'M10 10L54 54']) {
    assert.deepEqual(colors(build(`<path d="${d}" stroke="#cc0033" stroke-width="4"/>`)), ['#cc0033'], d);
  }
});
