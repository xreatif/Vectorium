import { colord, extend } from '../vendor/colord.mjs';
import names from '../vendor/colord-names.mjs';
import { IDENTITY, multiply, parseTransform } from './matrix.js';

extend([names]);

const MAX_LENGTH = 1_000_000;
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const SILENT = new Set(['title', 'desc', 'metadata']);
const INHERITED = {
  fill: '#000000',
  stroke: 'none',
  color: '#000000',
  'fill-rule': 'nonzero',
  'stroke-width': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-miterlimit': '4',
  'stroke-dasharray': 'none',
  'fill-opacity': '1',
  'stroke-opacity': '1',
  'paint-order': 'normal',
  visibility: 'visible',
};
const OWN = ['opacity', 'display', 'filter', 'mask', 'clip-path', 'mix-blend-mode', 'vector-effect',
  'marker', 'marker-start', 'marker-mid', 'marker-end', 'transform', 'transform-origin'];

const ERRORS = {
  'no-svg': 'There is no SVG code in this text. It should run from <svg ...> to </svg>.',
  'too-long': 'This code is too long (over 1 million characters).',
  multiple: 'There is more than one <svg>. Paste one at a time.',
  syntax: 'The SVG code is incomplete or has an unclosed tag.',
  viewbox: 'The viewBox is missing or invalid. A correct example: viewBox="0 0 64 64".',
  empty: 'This code has no shapes to draw.',
  text: 'Text is not supported. Draw the letters as <path>.',
  image: 'Bitmap images are not supported. Use vector shapes.',
  gradient: 'Gradients and patterns are not supported. Use solid colors.',
  transparency: 'Transparency is not supported. Use the blended solid color instead.',
  dash: 'Dashed lines are not supported. Draw each dash as its own line.',
  effect: 'Filters, masks, clip-path, markers and other effects are not supported.',
  style: 'The <style> tag is not supported. Put colors and strokes in the element attributes.',
  use: '<use> and <symbol> are not supported. Write the shape out in full.',
  color: 'Unknown color. Use a hex value such as #1f6f5c.',
  number: 'A size is invalid. Use plain numbers without percent.',
  path: 'Invalid path data.',
  transform: 'Invalid transform. Use translate, scale, rotate, skewX, skewY or matrix.',
  element: 'This element is not supported.',
};

/**
 * Turn pasted chat text into plain shape data. Nothing from the source markup
 * is ever inserted into the page, so scripts in it cannot run.
 */
export function parseIcon(text, DOMParser) {
  const result = { name: 'icon', viewBox: null, shapes: [], backdrop: null, issues: [] };
  const report = (level, code, message, detail) => {
    if (!result.issues.some((i) => i.code === code && i.detail === detail)) {
      result.issues.push({ level, code, message, detail });
    }
  };
  const error = (code, detail) => report('error', code, ERRORS[code], detail);

  if (text.length > MAX_LENGTH) return error('too-long'), result;
  const source = extractSvg(text);
  if (!source) return error('no-svg'), result;
  if (source.match(/<svg[\s>]/gi).length > 1) return error('multiple'), result;

  const root = parseXml(source, DOMParser);
  if (!root) return error('syntax'), result;

  result.name = iconName(root);
  result.viewBox = readViewBox(root);
  if (!result.viewBox) return error('viewbox'), result;

  walk(root, INHERITED, IDENTITY);

  if (!result.shapes.length && !result.issues.some((i) => i.level === 'error')) error('empty');
  if (result.shapes.some((s) => isWhite(s.fill) || isWhite(s.stroke?.color))) {
    report('warn', 'white', 'There is a white shape. If it is meant to be a hole, ask the AI to cut it out of the path, because white will cover whatever is behind the drawing.');
  }
  return result;

  function walk(el, inherited, parentMatrix) {
    const tag = el.localName;
    const style = readStyle(el, inherited);
    if (style.display === 'none') return;
    checkEffects(style, tag);

    const transform = parseTransform(style.transform);
    if (!transform || style['transform-origin']) error('transform', tag);
    const matrix = multiply(parentMatrix, transform ?? IDENTITY);

    if (SHAPES.has(tag)) return addShape(el, tag, style, matrix);
    for (const child of el.children) visit(child, style, matrix);
  }

  function visit(el, style, matrix) {
    const tag = el.localName;
    if (SHAPES.has(tag) || tag === 'g') return walk(el, style, matrix);
    if (SILENT.has(tag)) return;
    if (tag === 'script' || tag === 'foreignObject') {
      return report('warn', 'script', 'Scripts or HTML inside the SVG were removed.');
    }
    if (tag === 'defs') {
      for (const child of el.children) visit(child, style, matrix);
      return;
    }
    if (/^(animate|set$)/.test(tag)) return report('fixed', 'animation', 'Animations were removed.');
    if (tag === 'text' || tag === 'tspan' || tag === 'textPath') return error('text');
    if (tag === 'image') return error('image');
    if (tag === 'style') return error('style');
    if (tag === 'use' || tag === 'symbol') return error('use');
    if (/Gradient$|^pattern$/.test(tag)) return error('gradient');
    if (/^(filter|mask|clipPath|marker)$/.test(tag)) return error('effect');
    error('element', `<${tag}>`);
  }

  function checkEffects(style, tag) {
    for (const key of ['filter', 'mask', 'clip-path', 'marker', 'marker-start', 'marker-mid', 'marker-end']) {
      if (style[key] && style[key] !== 'none') error('effect', key);
    }
    if (style['mix-blend-mode'] && style['mix-blend-mode'] !== 'normal') error('effect', 'mix-blend-mode');
    if (style['vector-effect'] && style['vector-effect'] !== 'none') error('effect', 'vector-effect');
    if (style.opacity !== undefined && readOpacity(style.opacity) !== 1) error('transparency', tag);
  }

  function addShape(el, tag, style, matrix) {
    if (style.visibility !== 'visible') return;
    const num = (name, fallback = 0) => {
      const raw = el.getAttribute(name);
      if (raw === null || raw === 'auto') return fallback;
      const value = readNumber(raw);
      if (value === null) error('number', `${tag} ${name}="${raw}"`);
      return value ?? fallback;
    };
    const d = shapeToPath(el, tag, num);
    if (d === null) return error('path', describe(el));
    if (!d) return;

    const fill = tag === 'line' ? null : paint(style, 'fill', tag);
    const strokeColor = paint(style, 'stroke', tag);
    const width = readNumber(style['stroke-width']);
    const miter = readNumber(style['stroke-miterlimit']);
    if (strokeColor && (width === null || width < 0 || miter === null)) error('number', `${tag} stroke-width`);
    if (strokeColor && !/^(none|0)$/.test(style['stroke-dasharray'])) error('dash');
    const stroke = strokeColor && width > 0
      ? {
        color: strokeColor, width, miter,
        cap: oneOf(style['stroke-linecap'], ['butt', 'round', 'square']),
        join: oneOf(style['stroke-linejoin'], ['miter', 'round', 'bevel']),
      }
      : null;
    if (!fill && !stroke) return;

    const shape = {
      d, matrix, fill, stroke,
      fillRule: oneOf(style['fill-rule'], ['nonzero', 'evenodd']),
      strokeFirst: style['paint-order'].trim().startsWith('stroke'),
    };
    // Kept apart: buildIcon drops it behind an icon and keeps it in a scene.
    if (!result.shapes.length && !result.backdrop && tag === 'rect' && fill && !stroke && coversCanvas(num, matrix)) {
      result.backdrop = shape;
    } else result.shapes.push(shape);
  }

  function paint(style, prop, tag) {
    let value = style[prop].trim();
    if (/^currentcolor$/i.test(value)) value = style.color.trim();
    if (value === 'none' || value === 'transparent') return null;
    if (value.startsWith('url(')) return error('gradient'), null;
    const color = colord(value);
    if (!color.isValid()) return error('color', value), null;
    if (color.alpha() !== 1 || readOpacity(style[`${prop}-opacity`]) !== 1) error('transparency', tag);
    return color.alpha(1).toHex();
  }

  function coversCanvas(num, m) {
    if (m[1] || m[2] || num('rx') || num('ry')) return false;
    const [vx, vy, vw, vh] = result.viewBox;
    const x = num('x') * m[0] + m[4], y = num('y') * m[3] + m[5];
    const slack = Math.max(vw, vh) * 0.001;
    return x <= vx + slack && y <= vy + slack
      && x + num('width') * m[0] >= vx + vw - slack && y + num('height') * m[3] >= vy + vh - slack;
  }
}

function extractSvg(text) {
  const start = text.search(/<svg[\s>]/i);
  const end = text.toLowerCase().lastIndexOf('</svg>');
  if (start < 0) return null;
  // Without a closing tag the XML parser reports the problem.
  return text.slice(start, end < 0 ? undefined : end + 6);
}

function parseXml(source, DOMParser) {
  if (source.includes('xlink:') && !source.includes('xmlns:xlink')) {
    source = source.replace(/<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  }
  // Chat models often leave a bare "&" in titles, which XML forbids.
  source = source.replace(/&(?!#\d+;|#x[\da-f]+;|(?:amp|lt|gt|quot|apos);)/gi, '&amp;');
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  return doc.documentElement?.localName === 'svg' ? doc.documentElement : null;
}

function iconName(root) {
  const title = [...root.children].find((c) => c.localName === 'title')?.textContent;
  return slug(root.getAttribute('id') || title || '') || 'icon';
}

export function slug(text) {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

function readViewBox(root) {
  const box = root.getAttribute('viewBox');
  const values = box !== null
    ? box.trim().split(/[\s,]+/).map(Number)
    : [0, 0, readNumber(root.getAttribute('width')), readNumber(root.getAttribute('height'))];
  return values.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0 ? values : null;
}

function readStyle(el, inherited) {
  const style = {};
  for (const key of Object.keys(INHERITED)) style[key] = inherited[key];
  const set = (key, value) => {
    value = value.replace(/!important/, '').trim();
    if (key in INHERITED ? value && value !== 'inherit' : OWN.includes(key)) style[key] = value;
  };
  for (const key of [...Object.keys(INHERITED), ...OWN]) {
    if (el.hasAttribute(key)) set(key, el.getAttribute(key));
  }
  for (const rule of (el.getAttribute('style') ?? '').split(';')) {
    const colon = rule.indexOf(':');
    if (colon > 0) set(rule.slice(0, colon).trim().toLowerCase(), rule.slice(colon + 1));
  }
  return style;
}

function readNumber(raw) {
  const match = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:px)?\s*$/i.exec(raw ?? '');
  return match ? Number(match[1]) : null;
}

function readOpacity(raw) {
  const value = raw.trim().endsWith('%') ? parseFloat(raw) / 100 : Number(raw);
  return value >= 1 ? 1 : value;
}

const oneOf = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

function isWhite(hex) {
  return Boolean(hex) && [1, 3, 5].every((i) => parseInt(hex.slice(i, i + 2), 16) >= 250);
}

function describe(el) {
  const d = el.getAttribute('d') ?? el.getAttribute('points') ?? '';
  return d.length > 40 ? `${d.slice(0, 40)}...` : d;
}

/** Returns path data, '' when the shape draws nothing, or null when invalid. */
function shapeToPath(el, tag, num) {
  if (tag === 'path') return normalizePath(el.getAttribute('d') ?? '');
  if (tag === 'line') return `M${num('x1')} ${num('y1')}L${num('x2')} ${num('y2')}`;
  if (tag === 'polyline' || tag === 'polygon') {
    const raw = (el.getAttribute('points') ?? '').trim();
    if (!raw) return '';
    const path = normalizePath(`M${raw}`);
    return path && tag === 'polygon' ? `${path}Z` : path;
  }
  if (tag === 'rect') {
    const x = num('x'), y = num('y'), w = num('width'), h = num('height');
    if (w <= 0 || h <= 0) return '';
    const rx = Math.min(num('rx', num('ry')), w / 2), ry = Math.min(num('ry', num('rx')), h / 2);
    if (rx <= 0 || ry <= 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    const arc = (ex, ey) => `A${rx} ${ry} 0 0 1 ${ex} ${ey}`;
    return `M${x + rx} ${y}H${x + w - rx}${arc(x + w, y + ry)}V${y + h - ry}${arc(x + w - rx, y + h)}`
      + `H${x + rx}${arc(x, y + h - ry)}V${y + ry}${arc(x + rx, y)}Z`;
  }
  const cx = num('cx'), cy = num('cy');
  const rx = tag === 'circle' ? num('r') : num('rx', num('ry'));
  const ry = tag === 'circle' ? rx : num('ry', num('rx'));
  if (rx <= 0 || ry <= 0) return '';
  const arc = (ex, ey) => `A${rx} ${ry} 0 0 1 ${ex} ${ey}`;
  return `M${cx + rx} ${cy}${arc(cx, cy + ry)}${arc(cx - rx, cy)}${arc(cx, cy - ry)}${arc(cx + rx, cy)}Z`;
}

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Validates path data and spaces out arguments, including packed arc flags such as "a1 1 0 011 1". */
export function normalizePath(d) {
  const number = /[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy;
  const flag = /[\s,]*([01])/y;
  const command = /[\s,]*([mlhvcsqtaz])/iy;
  let at = 0;
  let out = '';
  const read = (re) => {
    re.lastIndex = at;
    const match = re.exec(d);
    if (match) at = re.lastIndex;
    return match?.[1] ?? null;
  };
  while (/[^\s,]/.test(d.slice(at))) {
    const letter = read(command);
    if (!letter || (!out && letter.toLowerCase() !== 'm')) return null;
    const kind = letter.toLowerCase();
    let sets = 0;
    while (true) {
      const args = [];
      for (let i = 0; i < ARGS[kind]; i++) {
        const value = read(kind === 'a' && (i === 3 || i === 4) ? flag : number);
        if (value === null) break;
        args.push(value);
      }
      if (args.length === 0 && (sets > 0 || kind === 'z')) break;
      if (args.length !== ARGS[kind]) return null;
      // Extra coordinate pairs after a moveto are linetos.
      const repeated = kind === 'm' && sets > 0 ? (letter === 'm' ? 'l' : 'L') : letter;
      out += `${repeated}${args.join(' ')}`;
      sets++;
    }
    if (kind === 'z') out += letter;
  }
  return out;
}
