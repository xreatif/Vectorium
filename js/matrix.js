// Affine matrices use the SVG order [a, b, c, d, e, f].
export const IDENTITY = [1, 0, 0, 1, 0, 0];

export function multiply(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export const scaling = (x, y = x) => [x, 0, 0, y, 0, 0];

const BUILDERS = {
  matrix: (a) => (a.length === 6 ? a : null),
  translate: ([x, y = 0], n) => (n <= 2 ? [1, 0, 0, 1, x, y] : null),
  scale: ([x, y = x], n) => (n <= 2 ? scaling(x, y) : null),
  rotate: ([deg, cx = 0, cy = 0], n) => {
    if (n !== 1 && n !== 3) return null;
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
  },
  skewX: ([deg], n) => (n === 1 ? [1, 0, Math.tan((deg * Math.PI) / 180), 1, 0, 0] : null),
  skewY: ([deg], n) => (n === 1 ? [1, Math.tan((deg * Math.PI) / 180), 0, 1, 0, 0] : null),
};

/** Returns a matrix, or null when the transform cannot be read. */
export function parseTransform(text) {
  if (!text || text.trim() === 'none') return IDENTITY;
  let matrix = IDENTITY;
  const rest = text.replace(/([a-zA-Z]+)\s*\(([^)]*)\)/g, (_, name, list) => {
    const args = list.trim().split(/[\s,]+/).map((v) => Number(v.replace(/(px|deg)$/, '')));
    const next = args.every(Number.isFinite) ? BUILDERS[name]?.(args, args.length) : null;
    matrix = matrix && next ? multiply(matrix, next) : null;
    return '';
  });
  return /[^\s,]/.test(rest) ? null : matrix;
}
