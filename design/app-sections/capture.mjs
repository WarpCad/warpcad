// SPDX-License-Identifier: AGPL-3.0-or-later
// Re-capture: start `npx vite --port 5391 --strictPort --host 127.0.0.1`, then
// `node design/app-sections/capture.mjs "$PWD" design/app-sections`. Not part of the build or the test suite.
// Labeled screenshots of the WarpCad app's regions, one letter per app state and one number per region.
// Usage: node app-shoot.mjs <app repo> <out dir> [base url]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const [repo, out, base = 'http://127.0.0.1:5391/'] = process.argv.slice(2);
const { chromium } = createRequire(path.join(repo, 'package.json'))('playwright');
const FIXTURE = path.join(repo, 'e2e/docs/fixtures/pi-tray.ndjson');
const COLORS = ['#e6194b', '#2f9e44', '#4363d8', '#f58231', '#911eb4', '#0b7285', '#9a6324', '#d6336c', '#5f3dc4', '#e67700', '#1864ab', '#c2255c'];
const t = (id) => `[data-testid="${id}"]`;

/** One region: a CSS selector (first visible match), its label, and where its tag sits. */
const R = (sel, label, tag = 'tr') => ({ sel, label, tag });
const HEADER = [
  R('.app__title-group', 'Title and version', 'below'),
  R(t('app-hint'), 'Hint line', 'below'),
  R(t('save-status'), 'Save status', 'below'),
  R(t('history-controls'), 'Undo / Redo', 'below2'),
  R(t('timeline-toggle'), 'History button', 'below'),
  R(t('share-open'), 'Share button', 'below2'),
  R(t('file-menu-button'), 'File menu button', 'below'),
  R(t('help-open'), 'Help (?) button', 'below2'),
  R(`${t('assistant-button')}, ${t('ai-menu-button')}`, 'Assistant button', 'below'),
];
const STAGE = [
  R(t('library-panel'), 'Library', 'tr'),
  R(t('viewport'), '3D view', 'bc'),
  R(t('operations-toolbar'), 'Operations toolbar', 'br'),
  R(t('orientation-gizmo'), 'View cube, Home, Views', 'bl'),
  R(t('section-toggle'), 'Section', 'bl'),
  R(t('navigation-chrome'), 'Navigation controls', 'tr'),
  R(t('grid-scale-readout'), 'Grid scale', 'tl'),
];
const INSPECTOR = [
  R(t('inspector'), 'Inspector', 'bl'),
  R(t('inspector-breadcrumb'), 'Breadcrumb', 'tr'),
  R(t('inspector-name'), 'Name', 'tr'),
  R(t('inspector-op'), 'Operation', 'tr'),
  R(t('inspector-params'), 'Parameters', 'tr'),
  R(t('inspector-transform'), 'Transform (position / rotation / size)', 'tr'),
  R(t('inspector-color'), 'Colour', 'tr'),
  R(t('inspector-parts'), 'Parts', 'tr'),
  R(t('inspector-objects'), 'Objects list', 'tr'),
  R(t('inspector-variables'), 'Variables', 'tr'),
  R(t('bom'), 'Bill of materials', 'tr'),
];

async function openApp(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true });
  });
  await page.goto(base);
  await page.waitForSelector(`${t('viewport')}[data-webgl="ready"]`, { timeout: 60000 });
  await page.getByTestId('file-menu-button').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('file-open').click();
  await (await chooser).setFiles(FIXTURE);
  await page.waitForTimeout(2500);
  await settle(page);
}
async function settle(page) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
}
const clearLabels = (page) => page.evaluate(() => document.querySelectorAll('.zz-label').forEach((e) => e.remove()));

/** Find each region's box, then: the whole window with every region outlined (short IDs on small ones), and one crop per region with only that region outlined and its full name. */
async function capture(page, prefix, letter, title, regions, log) {
  await settle(page);
  await clearLabels(page);
  const found = await page.evaluate(({ regions, letter }) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
    const W = innerWidth, H = innerHeight, res = [];
    for (const reg of regions) {
      const el = [...document.querySelectorAll(reg.sel)].find(vis);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const L = Math.max(1, r.left - 3), T = Math.max(1, r.top - 3), R = Math.min(W - 1, r.right + 3), B = Math.min(H - 1, r.bottom + 3);
      res.push({ id: `${letter}${res.length + 1}`, label: reg.label, tag: reg.tag, n: res.length, x: L, y: T, w: R - L, h: B - T });
    }
    return res;
  }, { regions, letter });
  const draw = (items, full) => page.evaluate(({ items, colors, full }) => {
    for (const f of items) {
      const c = colors[f.n % colors.length];
      const small = f.w < 220 || f.h < 64;
      const box = document.createElement('div');
      box.className = 'zz-label';
      Object.assign(box.style, { position: 'fixed', left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px', border: `3px solid ${c}`, borderRadius: '6px', pointerEvents: 'none', zIndex: 2147483000 - f.n, boxSizing: 'border-box' });
      const tag = document.createElement('div');
      let pos;
      if (full) { tag.textContent = `${f.id} ${f.label}`; pos = small ? { left: '-3px', top: 'calc(100% + 3px)' } : { right: '-3px', top: '-3px' }; }
      else if (small) { tag.textContent = f.id; pos = f.y < 24 ? { left: '-3px', top: 'calc(100% - 4px)' } : { left: '-3px', top: '-3px', transform: 'translateY(-55%)' }; }
      else { tag.textContent = `${f.id} ${f.label}`; pos = { tr: { right: '-3px', top: '-3px' }, tl: { left: '-3px', top: '-3px' }, br: { right: '-3px', bottom: '-3px' }, bl: { left: '-3px', bottom: '-3px' }, bc: { left: '50%', bottom: '-3px', transform: 'translateX(-50%)' } }[f.tag] ?? { right: '-3px', top: '-3px' }; }
      Object.assign(tag.style, { position: 'absolute', whiteSpace: 'nowrap', background: c, color: '#fff', font: '700 12px/1.2 system-ui, sans-serif', padding: '3px 6px', borderRadius: '5px', boxShadow: '0 1px 3px rgba(0,0,0,.4)', ...pos });
      box.appendChild(tag);
      document.body.appendChild(box);
    }
  }, { items, colors: COLORS, full });
  await draw(found, false);
  const overview = `${prefix}-${letter}00-overview.png`;
  await page.screenshot({ path: path.join(out, overview) });
  const vp = page.viewportSize();
  const files = [];
  for (const f of found) {
    await clearLabels(page);
    await draw([f], true);
    const pad = 14;
    const small = f.w < 220 || f.h < 64;
    const x = Math.max(0, f.x - pad), y = Math.max(0, f.y - pad);
    const want = { w: Math.max(f.w + pad * 2, small ? 300 : 0), h: f.h + pad * 2 + (small ? 30 : 0) };
    const clip = { x: Math.min(x, Math.max(0, vp.width - want.w)), y, width: 0, height: 0 };
    clip.width = Math.min(vp.width - clip.x, want.w);
    clip.height = Math.min(vp.height - y, want.h);
    const slug = f.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const name = `${prefix}-${f.id}-${slug}.png`;
    await page.screenshot({ path: path.join(out, name), clip });
    files.push({ id: f.id, label: f.label, file: name });
  }
  await clearLabels(page);
  log.push({ prefix, letter, title, overview, regions: files });
  console.log(prefix, letter, title, found.map((f) => `${f.id} ${f.label}`).join(' | '));
}

async function press(page, testId) { await page.getByTestId(testId).first().click(); await settle(page); }
async function escape(page) { await page.keyboard.press('Escape'); await settle(page); }

fs.mkdirSync(out, { recursive: true });
const log = [];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// ---- Laptop, 1440 x 900 ----
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' });
  await openApp(page);
  await capture(page, 'laptop', 'A', 'Main window, nothing selected', [...HEADER, ...STAGE, ...INSPECTOR], log);

  await page.getByTestId('objects-line-pi').click();
  await settle(page);
  await capture(page, 'laptop', 'B', 'One shape selected (Raspberry Pi 5)', [R(t('operations-toolbar'), 'Operations toolbar (enabled)', 'br'), ...INSPECTOR], log);
  // The Inspector scrolls; a tall window shows all of it at once.
  await page.setViewportSize({ width: 1440, height: 2600 });
  await capture(page, 'laptop', 'C', 'Full length: Library and Inspector unscrolled (shape selected, window 2600 px tall)', [R(t('library-panel'), 'Library (full length)', 'tr'), ...INSPECTOR], log);
  await page.setViewportSize({ width: 1440, height: 900 });
  await escape(page);

  await press(page, 'timeline-toggle');
  await capture(page, 'laptop', 'D', 'History panel open', [R(t('timeline-panel'), 'History panel', 'tr'), R(t('timeline-rows'), 'History steps', 'tr'), R(t('timeline-toggle'), 'History button (on)', 'below')], log);
  await press(page, 'timeline-toggle');

  await press(page, 'file-menu-button');
  await capture(page, 'laptop', 'E', 'File menu open', [R(t('file-menu'), 'File menu', 'bl')], log);
  await escape(page);

  await press(page, 'share-open');
  await capture(page, 'laptop', 'F', 'Share sheet', [R('[role="dialog"]', 'Share sheet', 'tr')], log);
  await escape(page);

  await press(page, 'help-open');
  await capture(page, 'laptop', 'G', 'Help', [R(t('help-sheet'), 'Help', 'tr')], log);
  await escape(page);

  await page.locator(`${t('assistant-button')}, ${t('ai-menu-button')}`).first().click();
  await settle(page);
  await capture(page, 'laptop', 'H', 'Assistant (no API key yet)', [R(t('assistant-panel'), 'Assistant panel', 'tr'), R('[role="dialog"]', 'Assistant key sheet', 'tr')], log);
  await page.close();
}

// ---- Phone, 390 x 844 ----
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' });
  await openApp(page);
  await capture(page, 'phone', 'P', 'Phone: main window', [...HEADER, ...STAGE, ...INSPECTOR], log);
  try {
    await page.locator(t('library-panel')).getByText('Library', { exact: true }).first().click({ timeout: 5000 });
    await page.waitForTimeout(800);
    await capture(page, 'phone', 'Q', 'Phone: Library sheet open', [R(t('library-panel'), 'Library sheet', 'tr')], log);
    await page.locator(t('library-panel')).getByText('Library', { exact: true }).first().click({ timeout: 5000 });
    await page.waitForTimeout(800);
  } catch (e) { console.log('phone library sheet skipped:', e.message.split('\n')[0]); }
  try {
    await page.getByTestId('inspector-tab').first().click({ timeout: 5000 });
    await page.waitForTimeout(800);
    await capture(page, 'phone', 'R', 'Phone: Inspector sheet open', INSPECTOR, log);
  } catch (e) { console.log('phone inspector sheet skipped:', e.message.split('\n')[0]); }
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(out, 'regions.json'), JSON.stringify(log, null, 2));
