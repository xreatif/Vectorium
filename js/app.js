import { parseIcon, slug } from './svg-parse.js';
import { buildIcon } from './geometry.js';
import { toEps, toSvg } from './export.js';
import { difference } from './compare.js';
import { highlight } from './highlight.js';
import { conceptPrompt, readPalette } from './prompt.js';

const $ = (id) => document.getElementById(id);
const code = $('code');
const LABELS = { error: 'Fix', warn: 'Check' };
const MAX_DIFFERENCE = 0.01;

let PK = null;
let icon = null;
let issues = [];
let palette = [];
let run = 0;
let previewUrl = null;

const countPoints = (i) => i.groups.reduce((n, g) => n + g.contours.reduce((m, c) => m + c.segments.length, 0), 0);

function drawCode() {
  const lines = highlight(code.value);
  $('editor').style.setProperty('--digits', Math.max(2, String(lines.length).length));
  $('lines').replaceChildren(...lines.map((tokens) => {
    const line = document.createElement('div');
    line.append(...tokens.map(([kind, text]) => {
      if (kind === 'plain' || kind === 'space') return text;
      const span = document.createElement('span');
      span.className = kind;
      span.textContent = text;
      return span;
    }));
    return line;
  }));
  followScroll();
}

function followScroll() {
  $('lines').scrollTop = code.scrollTop;
}

function setCode(text) {
  code.value = text;
  drawCode();
  code.scrollTop = 0;
  update();
}

async function update() {
  const current = ++run;
  const text = code.value;
  if (!PK) return;
  if (!text.trim()) return show(null, []);

  let next, found;
  try {
    const parsed = parseIcon(text, DOMParser);
    next = buildIcon(PK, parsed);
    found = next.issues;
    if (next.groups.length && (await difference(next.shapes, next)) > MAX_DIFFERENCE) {
      found.push({ level: 'warn', code: 'differs', message: 'The result differs slightly from the original code. Compare the preview before you download.' });
    }
  } catch (cause) {
    console.error(cause);
    next = null;
    found = [{ level: 'error', code: 'internal', message: 'This code could not be processed. Ask the AI to rewrite it with simpler shapes.' }];
  }
  // A newer edit may have finished while this one was being compared.
  if (current === run) show(next?.groups.length ? next : null, found);
}

function show(next, found) {
  const renamed = next && next.name !== icon?.name;
  icon = next;
  issues = found;
  const ready = Boolean(icon);
  for (const id of ['artboard', 'details', 'download']) $(id).hidden = !ready;

  if (ready) {
    palette = [...new Set(icon.groups.map((g) => g.color))].map((color) => ({ base: color, current: color }));
    for (const group of icon.groups) group.slot = palette.findIndex((p) => p.base === group.color);
    $('artboard').style.setProperty('--ratio', icon.width / icon.height);
    $('node-layer').setAttribute('viewBox', `0 0 ${icon.width} ${icon.height}`);
    $('points').textContent = `(${countPoints(icon)})`;
    renderPalette();
    refreshPreview();
    if (renamed || !$('name').value) $('name').value = icon.name;
  } else {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    $('preview').removeAttribute('src');
    $('name').value = '';
  }
  drawNodes();
  renderIssues();
}

function refreshPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(new Blob([toSvg(icon)], { type: 'image/svg+xml' }));
  $('preview').src = previewUrl;
  $('preview').alt = `Preview ${icon.name}`;
}

function renderPalette() {
  $('swatches').replaceChildren(...palette.map((entry, i) => {
    const item = document.createElement('li');
    const input = document.createElement('input');
    input.type = 'color';
    input.value = entry.current;
    input.setAttribute('aria-label', `Color ${i + 1}, ${entry.base}`);
    input.addEventListener('input', () => {
      entry.current = input.value;
      for (const group of icon.groups) group.color = palette[group.slot].current;
      $('reset-colors').hidden = palette.every((p) => p.current === p.base);
      refreshPreview();
    });
    item.append(input);
    return item;
  }));
  $('reset-colors').hidden = true;
}

function renderIssues() {
  const shown = issues.filter((i) => i.level !== 'fixed');
  $('issues').replaceChildren(...shown.map(({ level, message, detail }) => {
    const item = document.createElement('li');
    item.className = level;
    const label = document.createElement('b');
    label.textContent = LABELS[level];
    const body = document.createElement('span');
    body.textContent = message;
    if (detail) {
      const extra = document.createElement('code');
      extra.textContent = detail;
      body.append(' ', extra);
    }
    item.append(label, ' ', body);
    return item;
  }));
  const fixable = shown.some((i) => i.code !== 'no-svg');
  $('copy-fix').hidden = !fixable;
  $('copy-fix').onclick = () => copy(fixRequest(shown), 'Fix request copied. Paste it into the AI chat.');
}

function fixRequest(list) {
  const lines = list.map((i) => `- ${i.message}${i.detail ? ` (${i.detail})` : ''}`);
  return `That SVG code needs fixing:\n${lines.join('\n')}\n\nRewrite the full SVG code in one code block, with the same style and size.`;
}

function drawNodes() {
  const layer = $('node-layer');
  const visible = Boolean(icon) && $('nodes').checked;
  layer.toggleAttribute('hidden', !visible);
  if (!visible) return layer.replaceChildren();
  const half = 24;
  const d = icon.groups.flatMap((g) => g.contours.flatMap((c) => c.segments.map((s) => {
    const [x, y] = s.slice(-2);
    return `M${x - half} ${y - half}h${2 * half}v${2 * half}h${-2 * half}z`;
  }))).join('');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  layer.replaceChildren(path);
}

function save(extension, content, type) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url;
  link.download = `${icon.name}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari on iOS reads the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}

async function copy(text, done) {
  toast((await writeClipboard(text)) ? done : 'The browser blocked clipboard access. Allow it for this site, then try again.');
}

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browsers offer navigator.clipboard only on https and localhost, not on addresses such as 0.0.0.0.
    const from = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    // An open dialog makes the rest of the page unselectable.
    (document.querySelector('dialog[open]') ?? document.body).append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    from?.focus();
    return copied;
  }
}

let timer;
code.addEventListener('scroll', followScroll);
// Some keyboards insert a paste line by line, so the colours are redrawn once per frame, not per event.
let frame = 0;
code.addEventListener('input', () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(drawCode);
  clearTimeout(timer);
  timer = setTimeout(update, 200);
});
// Pasting works anywhere on the page, so nobody has to aim for the code box first.
document.addEventListener('paste', (event) => {
  if (event.target.closest?.('input, textarea') || $('prompt').open) return;
  const text = event.clipboardData?.getData('text/plain');
  if (!text?.trim()) return;
  event.preventDefault();
  setCode(text);
});
$('nodes').addEventListener('change', drawNodes);
$('reset-colors').addEventListener('click', () => {
  for (const entry of palette) entry.current = entry.base;
  for (const group of icon.groups) group.color = palette[group.slot].base;
  renderPalette();
  refreshPreview();
});
$('name').addEventListener('change', () => {
  icon.name = slug($('name').value) || 'icon';
  $('name').value = icon.name;
});
$('download').addEventListener('submit', (event) => event.preventDefault());
$('save-svg').addEventListener('click', () => save('svg', toSvg(icon), 'image/svg+xml'));
$('save-eps').addEventListener('click', () => save('eps', toEps(icon), 'application/postscript'));

const dialog = $('prompt');
const form = $('prompt-form');
const SETTINGS = 'vectorium-prompt';

function renderPromptColors() {
  const text = $('palette-link').value;
  const colors = readPalette(text);
  $('palette-colors').replaceChildren(...colors.map((color) => {
    const item = document.createElement('li');
    item.style.background = color;
    item.title = color;
    item.setAttribute('aria-label', color);
    return item;
  }));
  const wrong = Boolean(text.trim()) && !colors.length;
  $('palette-message').textContent = wrong ? 'No colors found. Open one palette on Color Hunt and copy its link.' : '';
  $('palette-link').setAttribute('aria-invalid', String(wrong));
  return { colors, wrong };
}

try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS) ?? '{}');
  for (const name of ['ratio', 'style']) {
    const option = [...form.elements[name]].find((o) => o.value === saved[name]);
    if (option) option.checked = true;
  }
  $('palette-link').value = saved.palette ?? '';
} catch { /* Blocked or damaged storage leaves the defaults. */ }

$('open-prompt').addEventListener('click', () => {
  renderPromptColors();
  dialog.showModal();
});
$('close-prompt').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
$('palette-link').addEventListener('input', renderPromptColors);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { colors, wrong } = renderPromptColors();
  if (wrong) return $('palette-link').focus();
  const ratio = form.elements.ratio.value, style = form.elements.style.value;
  try { localStorage.setItem(SETTINGS, JSON.stringify({ ratio, style, palette: $('palette-link').value.trim() })); } catch { /* The choices still last for this visit. */ }
  if (await writeClipboard(conceptPrompt({ ratio, style, colors }))) {
    dialog.close();
    toast('Prompt copied. Paste it into the AI chat, then type your theme.');
  } else {
    $('palette-message').textContent = 'The browser blocked clipboard access. Allow it for this site, then try again.';
  }
});

const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme ?? (systemDark.matches ? 'dark' : 'light')) === 'dark';
const renderTheme = () => $('theme').setAttribute('aria-checked', String(isDark()));
$('theme').addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('vectorium-theme', theme); } catch { /* The choice still lasts for this visit. */ }
  renderTheme();
});
systemDark.addEventListener('change', renderTheme);
renderTheme();

drawCode();
$('editor').classList.add('live');

// The page starts empty; only a slow connection gets to see this.
const slow = setTimeout(() => { $('message').textContent = 'Loading the vector engine...'; }, 1500);

try {
  PK = await globalThis.PathKitInit({ locateFile: (file) => `vendor/${file}` });
  clearTimeout(slow);
  $('message').textContent = '';
  await update();
} catch (cause) {
  console.error(cause);
  clearTimeout(slow);
  $('message').textContent = 'The vector engine failed to load. Check your connection, then reload the page.';
}
