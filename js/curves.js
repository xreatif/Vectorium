// A contour is closed: { start: [x, y], segments: [[x, y] | [x1, y1, x2, y2, x, y], ...] }.
const MOVE = 0, LINE = 1, QUAD = 2, CONIC = 3, CUBIC = 4;
const SMOOTH = Math.cos((3 * Math.PI) / 180);
const MAX_TURN = (92 * Math.PI) / 180;
const MIN_LENGTH = 0.3;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (v) => {
  const n = Math.hypot(v[0], v[1]);
  return n ? [v[0] / n, v[1] / n] : [0, 0];
};
const end = (seg) => seg.slice(-2);
const isCurve = (seg) => seg.length === 6;

export function cmdsToContours(cmds) {
  const contours = [];
  let current = null;
  let from = [0, 0];
  const finish = () => {
    if (!current) return;
    if (dist(from, current.start) > 1e-3) current.segments.push([...current.start]);
    if (current.segments.length) contours.push(current);
    current = null;
  };
  for (const [verb, ...a] of cmds) {
    if (verb === MOVE) {
      finish();
      from = a;
      current = { start: a, segments: [] };
    } else if (verb >= LINE && verb <= CUBIC) {
      current ??= { start: from, segments: [] };
      const to = verb === CONIC ? [a[2], a[3]] : a.slice(-2);
      if (verb === LINE) current.segments.push(to);
      else if (verb === CUBIC) current.segments.push(a);
      else {
        const w = verb === CONIC ? a[4] : 0.5;
        const k = verb === CONIC ? (4 * w) / (3 * (1 + w)) : 2 / 3;
        const c = [a[0], a[1]];
        current.segments.push([
          from[0] + (c[0] - from[0]) * k, from[1] + (c[1] - from[1]) * k,
          to[0] + (c[0] - to[0]) * k, to[1] + (c[1] - to[1]) * k, ...to,
        ]);
      }
      from = to;
    } else {
      const start = current?.start ?? from;
      finish();
      from = start;
    }
  }
  finish();
  return contours;
}

const evaluate = (p, t) => {
  const u = 1 - t;
  return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]);
};
const controls = (from, seg) => [from, [seg[0], seg[1]], [seg[2], seg[3]], [seg[4], seg[5]]];
const startOf = (contour, i) => (i ? end(contour.segments[i - 1]) : contour.start);

export function pointAt(contour, i, t) {
  const from = startOf(contour, i), seg = contour.segments[i];
  if (isCurve(seg)) return evaluate(controls(from, seg), t);
  return [from[0] + (seg[0] - from[0]) * t, from[1] + (seg[1] - from[1]) * t];
}

function tangents(from, seg) {
  if (!isCurve(seg)) {
    const d = unit(sub(seg, from));
    return [d, d];
  }
  const p = controls(from, seg);
  const first = [p[1], p[2], p[3]].find((q) => dist(q, p[0]) > 1e-3) ?? p[3];
  const last = [p[2], p[1], p[0]].find((q) => dist(q, p[3]) > 1e-3) ?? p[0];
  return [unit(sub(first, p[0])), unit(sub(p[3], last))];
}

/** Rebuilds a contour with fewer points while staying within `tolerance` of it. */
export function tidyContour(contour, tolerance) {
  let edges = [];
  let from = contour.start;
  for (const seg of contour.segments) {
    const to = end(seg);
    if (dist(from, to) < MIN_LENGTH && !(isCurve(seg) && dist(from, [seg[0], seg[1]]) > MIN_LENGTH * 4)) continue;
    const [t0, t1] = tangents(from, seg);
    edges.push({ from, seg, to, t0, t1 });
    from = to;
  }
  if (edges.length < 2) return contour;
  // Skipped slivers can leave a small gap where the contour closes.
  const last = edges[edges.length - 1];
  if (dist(last.to, contour.start) > 0) {
    last.to = [...contour.start];
    last.seg = [...last.seg.slice(0, -2), ...contour.start];
  }

  const offset = startIndex(edges);
  edges = [...edges.slice(offset), ...edges.slice(0, offset)];
  const start = edges[0].from;
  const segments = [];
  for (let i = 0; i < edges.length;) {
    const run = isCurve(edges[i].seg) ? curveRun(edges, i, tolerance) : lineRun(edges, i);
    segments.push(run.seg);
    i = run.next;
  }
  return { start: [...start], segments };
}

function startIndex(edges) {
  const joint = (i) => dot(edges[(i + edges.length - 1) % edges.length].t1, edges[i].t0);
  const corner = edges.findIndex((_, i) => joint(i) < SMOOTH);
  if (corner >= 0) return corner;
  const change = edges.findIndex((e, i) => isCurve(e.seg) !== isCurve(edges[(i + edges.length - 1) % edges.length].seg));
  if (change >= 0) return change;
  // Fully smooth: begin where the tangent is horizontal or vertical, as a designer would.
  const axis = edges.findIndex((e) => Math.min(Math.abs(e.t0[0]), Math.abs(e.t0[1])) < 0.01);
  return Math.max(axis, 0);
}

function lineRun(edges, i) {
  let next = i + 1;
  while (next < edges.length && !isCurve(edges[next].seg) && collinear(edges, i, next)) next++;
  return { seg: [...edges[next - 1].to], next };
}

function collinear(edges, first, last) {
  const from = edges[first].from, dir = unit(sub(edges[last].to, from));
  for (let k = first; k <= last; k++) {
    if (dot(edges[k].t0, dir) <= 0 || Math.abs(cross(dir, sub(edges[k].to, from))) > 0.05) return false;
  }
  return true;
}

function curveRun(edges, i, tolerance) {
  let best = { seg: edges[i].seg, next: i + 1 };
  let turn = turnOf(edges[i]);
  const samples = sampleEdge(edges[i]);
  for (let j = i + 1; j < edges.length && isCurve(edges[j].seg); j++) {
    if (dot(edges[j - 1].t1, edges[j].t0) < SMOOTH) break;
    const step = turnOf(edges[j]);
    if (turn * step < 0 && Math.min(Math.abs(turn), Math.abs(step)) > 0.02) break;
    turn += step;
    if (Math.abs(turn) > MAX_TURN) break;
    samples.push(...sampleEdge(edges[j]));
    const fitted = fitCubic([edges[i].from, ...samples], edges[i].t0, edges[j].t1, tolerance);
    if (fitted) best = { seg: fitted, next: j + 1 };
    else if (j - best.next >= 2) break;
  }
  return best;
}

const turnOf = (e) => Math.atan2(cross(e.t0, e.t1), dot(e.t0, e.t1));

function sampleEdge(edge) {
  const p = controls(edge.from, edge.seg);
  return [0.2, 0.4, 0.6, 0.8, 1].map((t) => evaluate(p, t));
}

/** Least-squares cubic with fixed end tangents (Schneider), or null when it misses the tolerance. */
function fitCubic(points, t0, t1, tolerance) {
  const first = points[0], last = points[points.length - 1];
  const chord = dist(first, last);
  let params = [0];
  for (let i = 1; i < points.length; i++) params.push(params[i - 1] + dist(points[i], points[i - 1]));
  const total = params[params.length - 1];
  if (!total || !chord) return null;
  params = params.map((v) => v / total);

  for (let round = 0; round < 6; round++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    points.forEach((q, i) => {
      const t = params[i], u = 1 - t;
      const b1 = 3 * u * u * t, b2 = 3 * u * t * t;
      const b0 = u * u * u + b1, b3 = t * t * t + b2;
      const a0 = [t0[0] * b1, t0[1] * b1], a1 = [-t1[0] * b2, -t1[1] * b2];
      const rest = [q[0] - first[0] * b0 - last[0] * b3, q[1] - first[1] * b0 - last[1] * b3];
      c00 += dot(a0, a0); c01 += dot(a0, a1); c11 += dot(a1, a1);
      x0 += dot(a0, rest); x1 += dot(a1, rest);
    });
    const det = c00 * c11 - c01 * c01;
    if (Math.abs(det) < 1e-9) return null;
    const h0 = (x0 * c11 - x1 * c01) / det, h1 = (c00 * x1 - c01 * x0) / det;
    if (h0 < chord * 0.01 || h1 < chord * 0.01) return null;
    const p = [first, [first[0] + t0[0] * h0, first[1] + t0[1] * h0], [last[0] - t1[0] * h1, last[1] - t1[1] * h1], last];

    let worst = 0;
    params = params.map((t, i) => {
      const near = refine(p, points[i], t);
      worst = Math.max(worst, dist(evaluate(p, near), points[i]));
      return near;
    });
    if (worst <= tolerance) return [...p[1], ...p[2], ...p[3]];
    if (worst > tolerance * 40) return null;
  }
  return null;
}

/** One Newton step towards the parameter of the closest point. */
function refine(p, q, t) {
  if (t <= 0 || t >= 1) return t;
  const u = 1 - t;
  const at = evaluate(p, t);
  const d1 = [0, 1].map((i) => 3 * (u * u * (p[1][i] - p[0][i]) + 2 * u * t * (p[2][i] - p[1][i]) + t * t * (p[3][i] - p[2][i])));
  const d2 = [0, 1].map((i) => 6 * (u * (p[2][i] - 2 * p[1][i] + p[0][i]) + t * (p[3][i] - 2 * p[2][i] + p[1][i])));
  const diff = sub(at, q);
  const slope = dot(d1, d1) + dot(diff, d2);
  return slope ? Math.min(1, Math.max(0, t - dot(diff, d1) / slope)) : t;
}
