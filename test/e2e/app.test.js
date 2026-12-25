import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { serve } from '../serve.js';

const executablePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const out = new URL('../../test-output/', import.meta.url).pathname;
const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" id="icon-microscope" viewBox="0 0 64 64" fill="none" stroke="#1d3b53" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
  <rect x="26" y="8" width="12" height="24" rx="3" fill="#f2a541" transform="rotate(-25 32 20)"/>
  <path d="M40 18A19 19 0 0 1 42 52"/>
  <path d="M24 42H40"/>
  <path d="M12 54H52"/>
  <path d="M32 42V54"/>
</svg>`;
let server, browser, base;

before(async () => {
  mkdirSync(out, { recursive: true });
  server = await serve();
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const page = await context.newPage();
  page.problems = [];
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('request', (r) => { if (!/^(blob:|data:)/.test(r.url()) && !r.url().startsWith(base)) page.problems.push(r.url()); });
  await page.goto(base);
  await page.waitForSelector('#editor.live');
  return page;
}

// The coloured code is redrawn on the next frame.
const drawn = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

for (const [label, options] of Object.entries({
  desktop: {},
  'desktop-dark': { colorScheme: 'dark' },
  phone: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  tablet: { viewport: { width: 820, height: 1100 } },
})) {
  test(`${label}: sample loads, fits the screen and downloads`, async () => {
    const page = await open(options);
    await page.screenshot({ path: `${out}${label}-empty.png`, fullPage: true });
    assert.ok(await page.isVisible('#stage'));
    for (const id of ['name', 'save-svg', 'save-eps', 'swatches']) assert.ok(await page.isHidden(`#${id}`), `${id} shows before there is an icon`);
    await page.fill('#code', SAMPLE);
    await page.waitForSelector('#preview:visible');
    await page.check('#nodes');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `overflow ${overflow}`);
    // Swatches are smaller with a mouse, but never under the 24px that WCAG 2.2 asks for.
    const small = await page.$$eval('button, input[type=color], #name', (all) => all.filter((b) => {
      const least = b.type === 'color' && !matchMedia('(pointer: coarse)').matches ? 24 : 44;
      return b.offsetHeight && b.offsetHeight < least;
    }).map((b) => b.id || b.type));
    assert.deepEqual(small, []);
    await page.screenshot({ path: `${out}${label}-result.png`, fullPage: true });

    await page.fill('#name', 'Mikroskop Oranye');
    for (const [button, file, start] of [['#save-svg', 'mikroskop-oranye.svg', '<?xml'], ['#save-eps', 'mikroskop-oranye.eps', '%!PS-Adobe-3.0 EPSF-3.0']]) {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      assert.equal(download.suggestedFilename(), file);
      const body = readFileSync(await download.path(), 'utf8');
      assert.ok(body.startsWith(start));
      assert.match(body, /mikroskop-oranye/);
    }
    assert.deepEqual(page.problems, []);
    await page.context().close();
  });
}

test('errors are explained, block downloads and can be copied for the AI', async () => {
  const page = await open();
  await page.fill('#code', '<svg viewBox="0 0 64 64"><text x="4" y="9">Hi</text></svg>');
  await page.waitForSelector('.issues .error');
  assert.ok(await page.isHidden('#save-eps'));
  assert.ok(await page.isHidden('#name'));
  await page.screenshot({ path: `${out}error.png` });
  await page.click('#copy-fix');
  await page.waitForSelector('#toast:visible');
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Text is not supported/);
  await page.fill('#code', '');
  await page.waitForFunction(() => !document.querySelector('.issues li'));
  assert.equal(await page.locator('.issues li').count(), 0);
});

test('the page starts clean, with no example or hint in either panel', async () => {
  const page = await open();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.inputValue('#code'), '');
  assert.equal(await page.getAttribute('#code', 'placeholder'), null);
  assert.equal((await page.innerText('#stage')).trim(), '');
  assert.deepEqual((await page.innerText('main')).split(/\s*\n\s*/).filter(Boolean), ['SVG code', 'Preview']);
  assert.deepEqual(await page.$$eval('button', (all) => all.filter((b) => b.offsetHeight).map((b) => b.id)), ['open-prompt', 'theme']);
});

test('a wide background passes through whole, with its shortest side at 4000', async () => {
  const page = await open();
  await page.fill('#code', '<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#8ecae6"/><circle cx="1500" cy="260" r="120" fill="#ffffff"/><path d="M-100 800C500 500 1200 1000 2100 700V1200H-100Z" fill="#2a9d8f"/><path d="M0 950H1920" stroke="#264653" stroke-width="40"/></svg>');
  await page.waitForSelector('#artboard:visible');
  assert.equal(await page.locator('.issues li').count(), 0);
  await page.waitForFunction(() => document.getElementById('preview').complete);
  await page.screenshot({ path: `${out}background.png` });
  for (const [button, size] of [['#save-svg', /width="7111" height="4000"/], ['#save-eps', /%%BoundingBox: 0 0 7111 4000/]]) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
    await download.saveAs(`${out}background.${button.slice(-3)}`);
    assert.match(readFileSync(`${out}background.${button.slice(-3)}`, 'utf8'), size);
  }
});

test('removed controls and notices are gone', async () => {
  const page = await open();
  await page.fill('#code', SAMPLE);
  await page.waitForSelector('#preview:visible');
  for (const id of ['paste', 'clear', 'copy-skill', 'backdrop', 'transparent']) assert.equal(await page.locator(`#${id}`).count(), 0, id);
  const text = await page.innerText('body');
  for (const gone of ['turned into shapes', 'Background', 'Adobe Stock', 'Dark mode']) {
    assert.ok(!text.includes(gone), gone);
  }
  assert.equal(await page.locator('.issues li').count(), 0);
});

test('the artboard takes the ratio of the code, not a fixed square', async () => {
  const page = await open();
  const ratio = async () => page.$eval('#artboard', (el) => el.getBoundingClientRect().width / el.getBoundingClientRect().height);
  await page.fill('#code', '<svg viewBox="0 0 128 64"><circle cx="64" cy="32" r="20" fill="#c03"/></svg>');
  await page.waitForSelector('#artboard:visible');
  assert.ok(Math.abs((await ratio()) - 2) < 0.03, `wide ${await ratio()}`);
  await page.fill('#code', '<svg viewBox="0 0 32 64"><circle cx="16" cy="32" r="12" fill="#c03"/></svg>');
  await page.waitForFunction(() => Math.abs(document.getElementById('artboard').offsetWidth / document.getElementById('artboard').offsetHeight - 0.5) < 0.03);
  const [fits] = await page.$$eval('#artboard', ([a]) => { const s = document.getElementById('stage').getBoundingClientRect(), r = a.getBoundingClientRect(); return [r.top >= s.top && r.bottom <= s.bottom && r.left >= s.left && r.right <= s.right]; });
  assert.ok(fits);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save-svg')]);
  assert.match(readFileSync(await download.path(), 'utf8'), /width="4000" height="8000" viewBox="0 0 4000 8000"/);
});

test('the page is in English, in every state', async () => {
  const page = await open();
  const indonesian = /\b(yang|tidak|dan|di|kode|ikon|unduh|nama|warna|gelap|titik|belum|muat|salin|tempel|gambar|perbaiki|periksa)\b/i;
  const words = async () => `${await page.innerText('body')} ${await page.title()} ${await page.$$eval('[aria-label], [title]', (all) => all.map((e) => `${e.ariaLabel} ${e.title}`).join(' '))}`;
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  assert.doesNotMatch(await words(), indonesian);
  await page.fill('#code', SAMPLE);
  await page.waitForSelector('#preview:visible');
  assert.doesNotMatch(await words(), indonesian);
  await page.fill('#code', '<svg viewBox="0 0 64 64"><text x="4" y="9">Hi</text></svg>');
  await page.waitForSelector('.issues .error');
  assert.doesNotMatch(await words(), indonesian);
});

test('the fix request can be copied from an address the browser calls not secure', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.goto(base.replace('127.0.0.1', '0.0.0.0'));
  await page.waitForSelector('#editor.live');
  assert.equal(await page.evaluate(() => isSecureContext), false);
  await page.fill('#code', '<svg viewBox="0 0 64 64"><text x="4" y="9">Hi</text></svg>');
  await page.click('#copy-fix');
  await page.waitForSelector('#toast:visible');
  assert.match(await page.textContent('#toast'), /Fix request copied/);
  await page.fill('#code', '');
  await page.focus('#code');
  await page.keyboard.press('Control+V');
  assert.match(await page.inputValue('#code'), /needs fixing[\s\S]*Text is not supported/);
});

test('palette colours can be changed and reach both downloads', async () => {
  const page = await open();
  await page.fill('#code', SAMPLE);
  await page.waitForSelector('#swatches input');
  assert.equal(await page.locator('#swatches input').count(), 2);
  assert.ok(await page.isHidden('#reset-colors'));
  const first = await page.inputValue('#swatches li:first-child input');
  await page.$eval('#swatches li:first-child input', (el) => { el.value = '#ff0000'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForSelector('#reset-colors:visible');
  assert.equal((await page.innerText('#reset-colors')).trim(), '');
  assert.ok(await page.getByRole('button', { name: 'Reset colors' }).isVisible());
  const heights = await page.$$eval('#swatches input, #reset-colors', (all) => all.map((e) => e.offsetHeight));
  assert.equal(new Set(heights).size, 1, String(heights));
  const get = async (button) => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
    return readFileSync(await download.path(), 'utf8');
  };
  const svg = await get('#save-svg');
  assert.ok(svg.includes('fill="#ff0000"') && !svg.includes(first), `${first}`);
  assert.ok((await get('#save-eps')).includes('1 0 0 setrgbcolor'));
  await page.screenshot({ path: `${out}palette.png` });
  await page.click('#reset-colors');
  assert.equal(await page.inputValue('#swatches li:first-child input'), first);
  assert.ok((await get('#save-svg')).includes(first));
  await page.fill('#code', '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#336699"/></svg>');
  await page.waitForFunction(() => document.querySelector('#swatches input')?.value === '#336699');
  assert.equal(await page.locator('#swatches input').count(), 1);
});

test('the transparent preview shows a checkerboard and the theme follows the system', async () => {
  const light = await open({ colorScheme: 'light' });
  const dark = await open({ colorScheme: 'dark' });
  const bg = (page) => page.$eval('body', (el) => getComputedStyle(el).backgroundColor);
  assert.equal(await bg(light), 'rgb(247, 249, 242)');
  assert.equal(await bg(dark), 'rgb(10, 12, 9)');
  await dark.fill('#code', SAMPLE);
  await dark.waitForSelector('#preview:visible');
  assert.match(await dark.$eval('#artboard', (el) => getComputedStyle(el).backgroundImage), /conic-gradient/);
  assert.equal(await dark.$eval('.primary', (el) => getComputedStyle(el).backgroundColor), 'rgb(140, 179, 29)');
});

test('only the box itself switches the path points, not its text', async () => {
  const page = await open();
  await page.fill('#code', SAMPLE);
  await page.waitForSelector('#preview:visible');
  const box = page.getByRole('checkbox', { name: 'Path points (48)' });
  await page.click('#nodes-label');
  assert.equal(await box.isChecked(), false);
  const look = await page.$eval('#nodes-label', (el) => [getComputedStyle(el).cursor, getComputedStyle(el.parentElement).textDecorationLine]);
  assert.deepEqual(look, ['auto', 'none']);
  await box.click();
  assert.equal(await box.isChecked(), true);
  assert.ok(await page.isVisible('#node-layer'));
  await page.keyboard.press('Space');
  assert.equal(await box.isChecked(), false);
});

for (const [label, host, options] of [['desktop', '127.0.0.1', {}], ['a phone', '127.0.0.1', { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }], ['an address that is not secure', '0.0.0.0', {}]]) {
  test(`the prompt settings are copied and remembered on ${label}`, async () => {
    const page = await open(options);
    await page.goto(base.replace('127.0.0.1', host));
    await page.waitForSelector('#editor.live');
    await page.click('#open-prompt');
    await page.getByRole('radio', { name: '4:3' }).check();
    await page.getByRole('radio', { name: 'Duotone' }).check();
    await page.fill('#palette-link', 'https://colorhunt.co/palettes/popular');
    await page.click('#prompt .primary');
    assert.match(await page.textContent('#palette-message'), /No colors found/);
    assert.ok(await page.isVisible('#prompt'));
    await page.fill('#palette-link', 'https://colorhunt.co/palette/0a0c091b1f1a2d3f0e8cb31d');
    assert.equal(await page.locator('#palette-colors li').count(), 4);
    assert.equal(await page.textContent('#palette-message'), '');
    const box = await page.$eval('#prompt', (el) => [el.scrollWidth <= el.clientWidth, el.getBoundingClientRect().right <= innerWidth]);
    assert.deepEqual(box, [true, true]);
    await page.screenshot({ path: `${out}prompt-${label.replaceAll(' ', '-')}.png` });
    await page.click('#prompt .primary');
    await page.waitForSelector('#toast:visible');
    assert.ok(await page.isHidden('#prompt'));
    await page.focus('#code');
    await page.keyboard.press('Control+V');
    const pasted = await page.inputValue('#code');
    assert.match(pasted, /4:3, viewBox="0 0 96 72"\n- Style: Duotone\n- Color palette: #0a0c09 #1b1f1a #2d3f0e #8cb31d\n/);
    assert.ok(pasted.endsWith('Theme: '));
    await page.reload();
    await page.waitForSelector('#editor.live');
    await page.click('#open-prompt');
    assert.ok(await page.getByRole('radio', { name: 'Duotone' }).isChecked());
    assert.equal(await page.locator('#palette-colors li').count(), 4);
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#prompt'));
    await page.context().close();
  });
}

test('scripts in pasted code never run', async () => {
  const page = await open();
  await page.fill('#code', '<svg viewBox="0 0 64 64" onload="window.hit=1"><script>window.hit=1</script><circle cx="32" cy="32" r="20" stroke-linecap="&quot; onload=&quot;window.hit=1" onclick="window.hit=1"/></svg>');
  await page.waitForSelector('#preview:visible');
  assert.equal(await page.evaluate(() => window.hit), undefined);
  assert.match(await page.textContent('#issues'), /Script/);
});

test('a missing engine shows an error instead of loading forever', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('**/pathkit.wasm', (r) => r.abort());
  await page.goto(base);
  await page.waitForFunction(() => /failed to load/.test(document.getElementById('message').textContent), null, { timeout: 8000 });
});

for (const [width, height] of [[1280, 800], [1920, 1000], [820, 1100], [360, 740]]) {
  test(`the code box takes clicks all over at ${width}x${height}`, async () => {
    const page = await open({ viewport: { width, height } });
    const covered = async () => page.$eval('#editor', (el) => {
      const r = el.getBoundingClientRect();
      const at = [0.02, 0.5, 0.98];
      return at.flatMap((x) => at.map((y) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.id)).filter((id) => id !== 'code');
    });
    assert.deepEqual(await covered(), []);
    const box = await page.locator('#editor').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.type('halo');
    assert.equal(await page.inputValue('#code'), 'halo');
    await page.fill('#code', '');
    await page.fill('#code', SAMPLE);
    await page.waitForSelector('#preview:visible');
    assert.deepEqual(await covered(), []);
    await page.context().close();
  });
}

test('pasting works without clicking the code box, but not over a text field', async () => {
  const page = await open();
  await page.evaluate(() => navigator.clipboard.writeText('<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#336699"/></svg>'));
  await page.keyboard.press('Control+V');
  await page.waitForSelector('#preview:visible');
  assert.match(await page.inputValue('#code'), /#336699/);
  await page.evaluate(() => navigator.clipboard.writeText('nama-baru'));
  await page.click('#name', { clickCount: 3 });
  await page.keyboard.press('Control+V');
  assert.equal(await page.inputValue('#name'), 'nama-baru');
  assert.match(await page.inputValue('#code'), /#336699/);
});

test('both panels stay while the code is broken or emptied', async () => {
  const page = await open();
  await page.fill('#code', SAMPLE);
  await page.waitForSelector('#preview:visible');
  await page.fill('#code', '<svg viewBox="0 0 64 64"><circle');
  await page.waitForSelector('.issues .error');
  assert.ok(await page.isVisible('#stage') && await page.isHidden('#artboard'));
  assert.ok(await page.isHidden('#save-svg') && await page.isHidden('#name'));
  await page.screenshot({ path: `${out}broken.png` });
  await page.fill('#code', '');
  await page.waitForFunction(() => !document.querySelector('.issues li'));
  assert.ok(await page.isVisible('#stage'));
});

test('the dark mode switch changes the theme, works by keyboard and is remembered', async () => {
  const page = await open({ colorScheme: 'light' });
  const state = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.getElementById('theme').getAttribute('aria-checked')]);
  assert.deepEqual(await state(), ['rgb(247, 249, 242)', 'false']);
  await page.click('#theme');
  assert.deepEqual(await state(), ['rgb(10, 12, 9)', 'true']);
  await page.reload();
  assert.deepEqual(await state(), ['rgb(10, 12, 9)', 'true']);
  await page.focus('#theme');
  await page.keyboard.press('Space');
  assert.deepEqual(await state(), ['rgb(247, 249, 242)', 'false']);
});

test('opening the file directly explains how to start the server', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.goto(new URL('../../index.html', import.meta.url).href);
  assert.match(await page.textContent('#message'), /python3 -m http.server 8080/);
});

for (const [width, height] of [[1280, 800], [1366, 650], [800, 1100], [768, 900]]) {
  test(`the panels line up at ${width}x${height}, before and after there is an icon`, async () => {
    const page = await open({ viewport: { width, height } });
    const box = (id) => page.locator(id).boundingBox();
    const same = (a, b, what) => assert.ok(Math.abs(a - b) < 1, `${what}: ${a} and ${b}`);
    const start = [await box('#editor'), await box('#stage')];
    same(start[0].y, start[1].y, 'tops at the start');
    same(start[0].y + start[0].height, start[1].y + start[1].height, 'bottoms at the start');
    assert.ok(start[0].x + start[0].width <= start[1].x && start[0].width < start[1].width / 1.8, JSON.stringify(start));
    await page.fill('#code', SAMPLE);
    await page.waitForSelector('#preview:visible');
    const [code, stage, swatches, nodes, name, svg, eps] = await Promise.all(['#editor', '#stage', '#swatches', '.check', '#name', '#save-svg', '#save-eps'].map(box));
    same(code.y, stage.y, 'tops with an icon');
    same(code.y + code.height, svg.y + svg.height, 'bottoms with an icon');
    same(swatches.x, stage.x, 'colours start at the left edge of the preview');
    same(nodes.x + nodes.width, stage.x + stage.width, 'the checkbox ends at the right edge of the preview');
    same(eps.x + eps.width, stage.x + stage.width, 'the downloads end at the right edge of the preview');
    assert.ok(swatches.x + swatches.width < nodes.x);
    assert.equal((await page.innerText('.check')).trim(), 'Path points (48)');
    assert.doesNotMatch(await page.innerText('body'), /4000/);
    assert.ok(stage.y + stage.height <= swatches.y && swatches.y + swatches.height <= name.y);
    assert.ok(name.x < svg.x && svg.x < eps.x && svg.y + svg.height <= height);
    assert.deepEqual([code.x, code.y, code.width, code.height], [start[0].x, start[0].y, start[0].width, start[0].height]);
  });
}


test('the coloured copy wraps exactly like the code box, so the caret sits on the right character', async () => {
  const path = 'M12.5 3.25C4 4 9 9 1.125 6.75'.repeat(40);
  const cases = {
    sample: null,
    oneLongLine: `<svg viewBox="0 0 64 64"><path d="${path}"/></svg>`,
    noSpaces: `<svg viewBox="0 0 64 64"><path d="${'M1,1L2,2'.repeat(90)}"/></svg>`,
    blanksAndTabs: '<svg viewBox="0 0 64 64">\n\n\t<g>\n\t\t<circle r="9"/>   \n\n</g></svg>\n\n',
    manyLines: `<svg viewBox="0 0 64 64">\n${'  <circle cx="32" cy="32" r="20" fill="#336699" stroke="#123456"/>\n'.repeat(120)}</svg>`,
  };
  for (const options of [{}, { viewport: { width: 800, height: 900 } }, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }]) {
    const page = await open(options);
    for (const [name, text] of Object.entries(cases)) {
      if (text === null) await page.fill('#code', SAMPLE);
      else await page.fill('#code', text);
      await drawn(page);
      const [copy, area] = await page.evaluate(() => ['lines', 'code'].map((id) => {
        const el = document.getElementById(id);
        return { width: el.clientWidth, height: el.scrollHeight, sideways: el.scrollWidth - el.clientWidth };
      }));
      assert.deepEqual(copy, area, name);
      assert.equal(copy.sideways, 0, name);
      assert.equal(await page.locator('#lines div').count(), (await page.inputValue('#code')).split('\n').length, name);
    }
    await page.context().close();
  }
});

test('typing at the end of long code keeps the caret in view', async () => {
  const page = await open();
  await page.fill('#code', `<svg viewBox="0 0 64 64">\n${'  <circle cx="32" cy="32" r="20" fill="#336699"/>\n'.repeat(120)}</svg>`);
  await page.focus('#code');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ');
  await drawn(page);
  const scroll = () => page.evaluate(() => {
    const [area, copy] = ['code', 'lines'].map((id) => document.getElementById(id));
    return { left: area.scrollHeight - area.clientHeight - area.scrollTop, top: area.scrollTop, apart: Math.abs(area.scrollTop - copy.scrollTop) };
  });
  const end = await scroll();
  assert.ok(end.left < 30 && end.top > 1000 && end.apart < 1, JSON.stringify(end));
  await page.keyboard.press('Control+Home');
  await page.keyboard.type(' ');
  await drawn(page);
  const start = await scroll();
  assert.ok(start.top < 30 && start.apart < 1, JSON.stringify(start));
  await page.hover('#editor');
  await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => document.getElementById('code').scrollTop > 300);
  await page.waitForTimeout(100);
  assert.ok((await scroll()).apart < 1);
});

test('the interface uses Google Sans Flex and the code keeps a monospace font', async () => {
  const page = await open();
  assert.ok(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some((f) => f.family.includes('Google Sans Flex') && f.status === 'loaded'))));
  const font = (id) => page.$eval(id, (el) => getComputedStyle(el).fontFamily);
  for (const id of ['h1', '#theme', 'h2']) assert.match(await font(id), /^"Google Sans Flex"/);
  for (const id of ['#code', '#lines']) assert.match(await font(id), /monospace/);
});

test('line numbers sit centred in their own column, clear of the code', async () => {
  const page = await open();
  for (const [lines, digits] of [[12, 2], [1200, 4]]) {
    await page.fill('#code', Array(lines).fill('<g/>').join('\n'));
    await drawn(page);
    const m = await page.evaluate(() => {
      const editor = document.getElementById('editor');
      const line = document.querySelector('#lines div');
      const number = getComputedStyle(line, '::before');
      const [column] = getComputedStyle(editor).backgroundSize.split(' ');
      const text = document.createRange();
      text.selectNodeContents(line);
      return { align: number.textAlign, number: parseFloat(number.width), left: number.left, column, textAt: text.getBoundingClientRect().left - editor.getBoundingClientRect().left, digit: parseFloat(number.fontSize) * 0.6 };
    });
    assert.equal(m.align, 'center');
    assert.equal(m.left, '0px');
    assert.ok(m.number > digits * m.digit + 10, JSON.stringify(m));
    assert.ok(m.textAt > m.number + 8, JSON.stringify(m));
  }
});
