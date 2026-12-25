// Scanline coverage, used to verify PathKit results against the shapes they came from.
const ROWS = 160;
const STEPS = 32;

/** Covered x-spans for evenly spaced rows between y0 and y1. */
export function rowsOf(cmds, rule, [y0, y1]) {
  const height = (y1 - y0) / ROWS;
  const crossings = Array.from({ length: ROWS }, () => []);
  const edge = (ax, ay, bx, by) => {
    if (ay === by) return;
    const direction = ay < by ? 1 : -1;
    const lo = Math.min(ay, by), hi = Math.max(ay, by);
    for (let r = Math.max(0, Math.ceil((lo - y0) / height - 0.5)); r < ROWS; r++) {
      const y = y0 + (r + 0.5) * height;
      if (y >= hi) break;
      if (y >= lo) crossings[r].push([ax + ((bx - ax) * (y - ay)) / (by - ay), direction]);
    }
  };
  let start = [0, 0], at = [0, 0];
  const line = (to) => {
    edge(...at, ...to);
    at = to;
  };
  for (const [verb, ...a] of cmds) {
    if (verb === 0) {
      line(start);
      start = at = a;
    } else if (verb === 1) line(a);
    else if (verb === 5) line(start);
    else {
      const p = at;
      for (let i = 1; i <= STEPS; i++) line(curvePoint(verb, p, a, i / STEPS));
    }
  }
  line(start);

  const spans = crossings.map((row) => {
    row.sort((p, q) => p[0] - q[0]);
    const out = [];
    let winding = 0;
    for (let i = 0; i < row.length - 1; i++) {
      winding += rule === 'evenodd' ? 1 : row[i][1];
      if (rule === 'evenodd' ? winding % 2 : winding) out.push([row[i][0], row[i + 1][0]]);
    }
    return out;
  });
  return spans;
}

function curvePoint(verb, p, a, t) {
  const u = 1 - t;
  return [0, 1].map((i) => {
    if (verb === 4) return u * u * u * p[i] + 3 * u * u * t * a[i] + 3 * u * t * t * a[i + 2] + t * t * t * a[i + 4];
    const w = verb === 3 ? a[4] : 1;
    return (u * u * p[i] + 2 * u * t * w * a[i] + t * t * a[i + 2]) / (u * u + 2 * u * t * w + t * t);
  });
}

/** Share of the expected area (the union of `parts`) that `result` gets wrong. */
export function mismatch(parts, result) {
  let expected = 0, wrong = 0;
  result.forEach((row, r) => {
    const events = [];
    for (const part of parts) for (const [a, b] of part[r]) events.push([a, 1, 0], [b, -1, 0]);
    for (const [a, b] of row) events.push([a, 0, 1], [b, 0, -1]);
    events.sort((p, q) => p[0] - q[0]);
    let want = 0, got = 0;
    for (let i = 0; i < events.length - 1; i++) {
      want += events[i][1];
      got += events[i][2];
      const width = events[i + 1][0] - events[i][0];
      if (want > 0) expected += width;
      if (want > 0 !== got > 0) wrong += width;
    }
  });
  return expected ? wrong / expected : Number(wrong > 0);
}
