const fmt = (n) => String(Math.round(n * 100) / 100 + 0);

const rgb = (hex) => [1, 3, 5].map((i) => String(Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 1e4) / 1e4)).join(' ');

export function contourToPath({ start, segments }) {
  // The closing line is implied by Z.
  const last = segments[segments.length - 1];
  const implied = last.length === 2 && last[0] === start[0] && last[1] === start[1];
  const body = (implied ? segments.slice(0, -1) : segments)
    .map((s) => (s.length === 2 ? 'L' : 'C') + s.map(fmt).join(' '));
  return `M${start.map(fmt).join(' ')}${body.join('')}Z`;
}

export const groupToPath = (group) => group.contours.map(contourToPath).join('');

export function toSvg(icon) {
  const { width, height, name } = icon;
  const paths = icon.groups.map((g) => `    <path fill="${g.color}" fill-rule="evenodd" d="${groupToPath(g)}"/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <g id="${name}">
${paths.join('\n')}
  </g>
</svg>
`;
}

export function toEps(icon, date = new Date()) {
  const { width, height, name } = icon;
  // PostScript's origin is bottom-left.
  const point = (s) => s.map((v, i) => fmt(i % 2 ? height - v : v)).join(' ');
  const body = icon.groups.map((g) => {
    const contours = g.contours.map(({ start, segments }) =>
      [`${point(start)} m`, ...segments.map((s) => `${point(s)} ${s.length === 2 ? 'l' : 'c'}`), 'h'].join('\n'));
    return `${rgb(g.color)} setrgbcolor\nnewpath\n${contours.join('\n')}\neofill`;
  });
  return `%!PS-Adobe-3.0 EPSF-3.0
%%Creator: Vectorium
%%Title: ${name}
%%CreationDate: ${date.toISOString()}
%%BoundingBox: 0 0 ${width} ${height}
%%HiResBoundingBox: 0 0 ${width} ${height}
%%LanguageLevel: 2
%%DocumentData: Clean7Bit
%%Pages: 1
%%EndComments
%%BeginProlog
/m {moveto} bind def
/l {lineto} bind def
/c {curveto} bind def
/h {closepath} bind def
%%EndProlog
%%Page: 1 1
gsave
${body.join('\n')}
grestore
showpage
%%Trailer
%%EOF
`;
}
