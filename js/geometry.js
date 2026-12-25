import { cmdsToContours, tidyContour } from './curves.js';
import { mismatch, rowsOf } from './coverage.js';
import { multiply, scaling } from './matrix.js';

// Shortest side of the artboard in px, so every ratio passes the 15 MP that Adobe Stock asks for.
// The other side follows the viewBox ratio.
export const SIZE = 4000;
export const MARGIN = 200;
const TOLERANCE = 1;
const SHIFT_NOTICE = 20;
const MAX_MISMATCH = 0.004;
// PathKit's boolean operations fail for rare coordinate coincidences.
// Nudging the scale and angle avoids them, and the nudge is undone afterwards.
const NUDGES = [[1, 0], [0.9371, 0.31], [1.0719, -0.47], [0.8123, 1.13], [0.5077, 0.77], [0.2311, -1.9], [0.1013, 2.3]];

/**
 * Outlines strokes, merges same-colour shapes and places the art on the artboard.
 * Art that fills the canvas, such as a background, stays where it is and is cropped at the edges.
 * Anything else is treated as an icon: centred, with a margin and without its backdrop.
 * Returns { name, width, height, groups: [{ color, contours }], shapes, placement, issues }.
 */
export function buildIcon(PK, parsed) {
  const icon = { name: parsed.name, width: SIZE, height: SIZE, groups: [], shapes: parsed.shapes, placement: null, issues: [...parsed.issues] };
  if (icon.issues.some((i) => i.level === 'error')) return icon;
  const [vx, vy, vw, vh] = parsed.viewBox;
  const k = SIZE / Math.min(vw, vh);
  icon.width = Math.round(vw * k);
  icon.height = Math.round(vh * k);
  const place = [k, 0, 0, k, -vx * k, -vy * k];

  let layers = [];
  let closed = false;
  let stroked = false;
  for (const shape of parsed.shapes) {
    const m = multiply(place, shape.matrix);
    // Outline at artboard scale so curve precision does not depend on the viewBox size.
    const zoom = Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
    if (!(zoom > 0) || Math.abs(m[0] * m[3] - m[1] * m[2]) < 1e-9) continue;
    const base = PK.FromSVGString(shape.d);
    if (!base) {
      icon.issues.push({ level: 'error', code: 'path', message: 'Invalid path data.', detail: shape.d.slice(0, 40) });
      return icon;
    }
    apply(base, scaling(zoom));
    const finish = multiply(m, scaling(1 / zoom));
    const parts = [];
    if (shape.fill) {
      const path = simplify(PK, base, shape.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
      if (!path) return failed(icon);
      if (hasArea(path)) {
        closed ||= !shape.stroke && hasOpenContour(base.toCmds());
        parts.push({ color: shape.fill, path: apply(path, finish) });
      }
    }
    if (shape.stroke) {
      const { color, width, cap, join, miter } = shape.stroke;
      const outline = dotsToDashes(PK, base);
      outline.stroke({
        width: width * zoom,
        miter_limit: miter,
        cap: { round: PK.StrokeCap.ROUND, square: PK.StrokeCap.SQUARE }[cap] ?? PK.StrokeCap.BUTT,
        join: { round: PK.StrokeJoin.ROUND, bevel: PK.StrokeJoin.BEVEL }[join] ?? PK.StrokeJoin.MITER,
      });
      const path = simplify(PK, outline, 'nonzero');
      if (!path) return failed(icon);
      if (path.toCmds().length) {
        stroked = true;
        parts.push({ color, path: apply(path, finish) });
      }
    }
    if (shape.strokeFirst) parts.reverse();
    for (const part of parts) stack(PK, layers, part);
  }
  if (!layers.length) {
    icon.issues.push({ level: 'error', code: 'empty', message: 'This code has no shapes to draw.' });
    return icon;
  }

  const { width, height } = icon;
  const fills = fillsCanvas(layers, width, height);
  if (parsed.backdrop && (fills || width !== height)) {
    // This is a scene, so its backdrop belongs to the art.
    return buildIcon(PK, { ...parsed, shapes: [parsed.backdrop, ...parsed.shapes], backdrop: null });
  }
  if (fills) {
    layers = layers.map(({ color, path }) => ({ color, path: crop(PK, path, width, height) }));
    if (layers.some((l) => !l.path)) return failed(icon);
    layers = layers.filter((l) => l.path.toCmds().length);
    // White in a scene is a colour, not a fake hole.
    icon.issues = icon.issues.filter((i) => i.code !== 'white');
  }
  const fit = fills
    ? { matrix: scaling(1), scaled: false, shifted: false }
    : fitToArtboard(layers.map((l) => l.path.computeTightBounds()), width, height);
  icon.placement = multiply(fit.matrix, place);
  for (const { color, path } of layers) {
    const contours = cmdsToContours(apply(path, fit.matrix).toCmds()).map((c) => tidyContour(c, TOLERANCE));
    icon.groups.push({ color, contours });
  }

  const fixed = (code, message) => icon.issues.push({ level: 'fixed', code, message });
  if (parsed.backdrop) fixed('background', 'The background rectangle was removed to keep the icon transparent.');
  if (stroked) fixed('outlined', 'All strokes were turned into shapes.');
  if (closed) fixed('closed', 'Open filled shapes were closed.');
  if (fit.scaled) icon.issues.push({ level: 'warn', code: 'scaled', message: 'The drawing sat too close to the edge, so it was scaled down. Its line weight may differ from the rest of your set.' });
  else if (fit.shifted) fixed('centred', 'The drawing was moved to the center of the artboard.');
  return icon;
}

function failed(icon) {
  icon.issues.push({ level: 'error', code: 'geometry', message: 'A shape could not be processed correctly. Ask the AI to redraw it with simpler shapes.' });
  icon.groups = [];
  return icon;
}

/** A straight line has a fill too, black unless the code says otherwise, but nothing to paint. */
function hasArea(path) {
  const range = verticalRange(path);
  return range[1] - range[0] > 0.01 && rowsOf(path.toCmds(), 'evenodd', range).some((row) => row.some(([x0, x1]) => x1 - x0 > 0.01));
}

const verticalRange = (...paths) => {
  const boxes = paths.map((p) => p.computeTightBounds());
  return [Math.min(...boxes.map((b) => b.fTop)), Math.max(...boxes.map((b) => b.fBottom))];
};

/** Runs `operate` on nudged copies until its result covers the `expected` area. */
function verified(inputs, range, expected, operate) {
  if (!(range[1] > range[0])) return operate(inputs.map((p) => p.copy()));
  for (const [scale, degrees] of NUDGES) {
    const r = (degrees * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const result = operate(inputs.map((p) => apply(p.copy(), [scale * c, scale * s, -scale * s, scale * c, 0, 0])));
    if (!result) continue;
    apply(result, [c / scale, -s / scale, s / scale, c / scale, 0, 0]);
    if (mismatch(expected, rowsOf(result.toCmds(), 'evenodd', range)) <= MAX_MISMATCH) return result;
  }
  return null;
}

function simplify(PK, path, rule) {
  const range = verticalRange(path);
  return verified([path], range, [rowsOf(path.toCmds(), rule, range)], ([copy]) => {
    copy.setFillType(rule === 'evenodd' ? PK.FillType.EVENODD : PK.FillType.WINDING);
    return copy.simplify();
  });
}

function union(PK, a, b) {
  const range = verticalRange(a, b);
  return verified([a, b], range, [a, b].map((p) => rowsOf(p.toCmds(), 'evenodd', range)), combine(PK, PK.PathOp.UNION));
}

const combine = (PK, op) => ([x, y]) => {
  x.setFillType(PK.FillType.EVENODD);
  y.setFillType(PK.FillType.EVENODD);
  return PK.MakeFromOp(x, y, op);
};

/** Cuts off what lies outside the artboard, the way a browser does. */
function crop(PK, path, width, height) {
  const { fLeft, fTop, fRight, fBottom } = path.computeTightBounds();
  if (fLeft >= -0.5 && fTop >= -0.5 && fRight <= width + 0.5 && fBottom <= height + 0.5) return path;
  if (fLeft >= width || fTop >= height || fRight <= 0 || fBottom <= 0) return PK.NewPath();
  const range = [Math.max(0, fTop), Math.min(height, fBottom)];
  const inside = rowsOf(path.toCmds(), 'evenodd', range)
    .map((row) => row.map(([a, b]) => [Math.max(0, a), Math.min(width, b)]).filter(([a, b]) => a < b));
  const frame = PK.FromSVGString(`M0 0H${width}V${height}H0Z`);
  return verified([path, frame], range, [inside], combine(PK, PK.PathOp.INTERSECT));
}

/**
 * A scene covers at least one corner of the canvas; an icon, even one that touches every edge, does not.
 * On a canvas that is not square, reaching any edge is enough.
 */
function fillsCanvas(layers, width, height) {
  if (width !== height && layers.some(({ path }) => {
    const b = path.computeTightBounds();
    return b.fLeft < 1 || b.fTop < 1 || b.fRight > width - 1 || b.fBottom > height - 1;
  })) return true;
  const inset = 0.004 * width;
  return layers.some(({ path }) => {
    const rows = rowsOf(path.toCmds(), 'evenodd', [0, height]);
    return [rows[0], rows.at(-1)].some((row) => row.some(([a, b]) => [inset, width - inset].some((x) => a <= x && x <= b)));
  });
}

/** PathKit ignores zero-length lines, but browsers draw them as dots when caps are round or square. */
function dotsToDashes(PK, path) {
  const cmds = path.toCmds();
  const out = cmds.map((cmd, i) => {
    const [verb, x, y] = cmd;
    const alone = verb === 1 && cmds[i - 1][0] === 0 && (i + 1 === cmds.length || cmds[i + 1][0] === 0 || cmds[i + 1][0] === 5);
    return alone && x === cmds[i - 1][1] && y === cmds[i - 1][2] ? [1, x + 0.05, y] : cmd;
  });
  return PK.FromCmds(out);
}

function apply(path, m) {
  return path.transform(m[0], m[2], m[4], m[1], m[3], m[5], 0, 0, 1);
}

/** Adds a part on top, merging it down into its own colour when no other layer is in between. */
function stack(PK, layers, part) {
  const box = part.path.computeTightBounds();
  for (let i = layers.length - 1; i >= 0; i--) {
    if (layers[i].color === part.color) {
      const merged = union(PK, layers[i].path, part.path);
      if (!merged) break;
      layers[i].path = merged;
      return;
    }
    if (overlaps(layers[i].path.computeTightBounds(), box)) break;
  }
  layers.push(part);
}

const overlaps = (a, b) => a.fLeft < b.fRight && b.fLeft < a.fRight && a.fTop < b.fBottom && b.fTop < a.fBottom;

function fitToArtboard(boxes, width, height) {
  const x0 = Math.min(...boxes.map((b) => b.fLeft)), y0 = Math.min(...boxes.map((b) => b.fTop));
  const x1 = Math.max(...boxes.map((b) => b.fRight)), y1 = Math.max(...boxes.map((b) => b.fBottom));
  const roomX = width - 2 * MARGIN, roomY = height - 2 * MARGIN;
  // One unit of slack keeps art that exactly fills the safe area at its original scale.
  const scaled = x1 - x0 > roomX + 1 || y1 - y0 > roomY + 1;
  const s = scaled ? Math.min(roomX / (x1 - x0), roomY / (y1 - y0)) : 1;
  const dx = width / 2 - (s * (x0 + x1)) / 2, dy = height / 2 - (s * (y0 + y1)) / 2;
  return { matrix: [s, 0, 0, s, dx, dy], scaled, shifted: Math.hypot(dx, dy) > SHIFT_NOTICE };
}

function hasOpenContour(cmds) {
  let start = null, at = null, drawn = false;
  const open = () => drawn && Math.hypot(at[0] - start[0], at[1] - start[1]) > 0.5;
  for (const [verb, ...a] of cmds) {
    if (verb === 0) {
      if (open()) return true;
      start = at = a;
      drawn = false;
    } else if (verb === 5) {
      at = start;
      drawn = false;
    } else {
      at = verb === 3 ? [a[2], a[3]] : a.slice(-2);
      drawn = true;
    }
  }
  return open();
}

/** Bounds of the finished contours as [x0, y0, x1, y1], from on-curve and sampled points. */
export function bounds(groups) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x, y) => {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  };
  for (const { contours } of groups) {
    for (const { start, segments } of contours) {
      let from = start;
      for (const s of segments) {
        if (s.length === 6) {
          for (let t = 0.1; t < 1; t += 0.1) {
            const u = 1 - t;
            const at = (i) => u * u * u * from[i] + 3 * u * u * t * s[i] + 3 * u * t * t * s[i + 2] + t * t * t * s[i + 4];
            add(at(0), at(1));
          }
        }
        from = s.slice(-2);
        add(...from);
      }
    }
  }
  return box;
}
